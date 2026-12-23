import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Refused } from '../shared/change.ts';
import type { Db } from '../shared/db.ts';
import type { LinkFor, User, Users } from './api.ts';
import { idOf, unique } from './ids.ts';

const SESSION_DAYS = 30;
const LINK_DAYS = 7;
const scrypted = promisify(scrypt) as (password: string, salt: string, length: number) => Promise<Buffer>;
const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const now = () => new Date().toISOString();
const secret = () => randomBytes(32).toString('base64url');
/** Sessions and links are stored like this, so a leaked database can't be used to sign in. */
const keyOf = (token: string) => createHash('sha256').update(token).digest('hex');
/** Checked when the email is unknown, so both failures take the same time. */
const NOBODY = `${'0'.repeat(32)}:${'0'.repeat(128)}`;
const LINK_GONE = 'This link has been used or is too old. Ask for a new one.';

async function hashed(password: string): Promise<string> {
  if (password.length < 10) throw new Refused('Use a password with at least 10 characters.');
  if (password.length > 200) throw new Refused('Use a password with at most 200 characters.');
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${(await scrypted(password, salt, 64)).toString('hex')}`;
}

export function openUsers(db: Db): Users {
  const toUser = (row: any): User => ({ id: `u${row.id}`, name: row.name, email: row.email, about: row.about });
  const byId = (id: number | null) => { const row = id !== null && db.prepare('SELECT * FROM users WHERE id = ?').get(id); return row ? toUser(row) : undefined; };
  const owner = () => { const row = db.prepare('SELECT * FROM users ORDER BY id LIMIT 1').get(); return row ? toUser(row) : undefined; };

  const add = ({ name, email, about = '' }: { name: string; email: string; about?: string }, password: string): User => {
    const address = email.trim().toLowerCase();
    if (!name.trim()) throw new Refused('Enter your name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) throw new Refused("That email address doesn't look right.");
    try {
      const { lastInsertRowid } = db.prepare('INSERT INTO users (name, email, about, password, createdAt) VALUES (?, ?, ?, ?, ?)').run(name.trim(), address, about.trim(), password, now());
      return byId(Number(lastInsertRowid))!;
    } catch (error) {
      if (unique(error)) throw new Refused('There is already an account with that email. Sign in instead.');
      throw error;
    }
  };
  const startSession = (user: User) => {
    const token = secret();
    db.prepare('DELETE FROM sessions WHERE expiresAt < ?').run(now());
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(keyOf(token), idOf('u', user.id), inDays(SESSION_DAYS));
    return { user, token };
  };

  const linkRow = (token: string) => db.prepare(`SELECT links.person, people.name, people.userId, people.project FROM links LEFT JOIN people ON people.id = links.person
    WHERE secret = ? AND expiresAt > ?`).get(keyOf(token), now()) as { person: number | null; name: string | null; userId: number | null; project: number | null } | undefined;
  const link = (token: string): LinkFor | undefined => {
    const row = linkRow(token);
    if (!row) return undefined;
    if (row.person === null) return { person: null, project: null, name: owner()?.name ?? '', user: owner() ?? null };
    return { person: `p${row.person}`, project: `pr${row.project}`, name: row.name!, user: byId(row.userId) ?? null };
  };
  /** Ends the link and gives the account its place. The owner is the admin of every project made without an account, in the terminal. */
  const spend = (token: string, person: string | null, user: User) => {
    if (db.prepare('DELETE FROM links WHERE secret = ?').run(keyOf(token)).changes === 0) throw new Refused(LINK_GONE);
    const id = idOf('u', user.id);
    if (person === null) { db.prepare('UPDATE people SET userId = ? WHERE admin = 1 AND userId IS NULL').run(id); return; }
    try { db.prepare('UPDATE people SET userId = ? WHERE id = ?').run(id, idOf('p', person)); } catch (error) {
      if (unique(error)) throw new Refused("You are already in this project with that account.");
      throw error;
    }
  };

  return {
    owner,
    async signUp(user) { return add(user, await hashed(user.password)); },

    async signIn(email, password) {
      const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email.trim().toLowerCase()) as any;
      const [salt, expected] = (row?.password ?? NOBODY).split(':') as [string, string];
      const matches = timingSafeEqual(await scrypted(password.slice(0, 200), salt, 64), Buffer.from(expected, 'hex'));
      return row && matches ? startSession(toUser(row)) : undefined;
    },
    bySession(token) {
      const row = db.prepare('SELECT users.* FROM sessions JOIN users ON users.id = sessions.userId WHERE token = ? AND expiresAt > ?').get(keyOf(token), now());
      return row ? toUser(row) : undefined;
    },
    signOut: (token) => { db.prepare('DELETE FROM sessions WHERE token = ?').run(keyOf(token)); },
    get: (id) => byId(idOf('u', id)),

    invite(person) {
      const id = person === undefined ? null : idOf('p', person);
      if (id !== null && !db.prepare('SELECT 1 FROM people WHERE id = ?').get(id)) throw new Refused('There is no such person.');
      const token = secret();
      db.transaction(() => {
        db.prepare('DELETE FROM links WHERE person IS ? OR expiresAt < ?').run(id, now());
        db.prepare('INSERT INTO links VALUES (?, ?, ?)').run(keyOf(token), id, inDays(LINK_DAYS));
      }).immediate();
      return token;
    },
    link,
    async useLink(token, account) {
      if (!link(token)) throw new Refused(LINK_GONE);
      const password = await hashed(account.password);
      return db.transaction(() => {
        // Looked up again, because someone else may have used it while the password was being prepared.
        const found = link(token);
        if (!found) throw new Refused(LINK_GONE);
        if (found.user) {
          db.prepare('UPDATE users SET password = ? WHERE id = ?').run(password, idOf('u', found.user.id));
          db.prepare('DELETE FROM sessions WHERE userId = ?').run(idOf('u', found.user.id));
        }
        const user = found.user ?? add(account, password);
        spend(token, found.person, user);
        return startSession(user);
      }).immediate();
    },
    joinWith(token, userId) {
      db.transaction(() => {
        const found = link(token);
        const user = byId(idOf('u', userId));
        if (!found || !user) throw new Refused(LINK_GONE);
        if (found.user && found.user.id !== user.id) throw new Refused('This link is for someone else. Sign out first.');
        spend(token, found.person, user);
      }).immediate();
    },
  };
}
