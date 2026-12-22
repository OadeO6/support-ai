import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Refused } from '../shared/change.ts';
import type { Db, ModuleSchema } from '../shared/db.ts';
import type { Account, Person, Project, ProjectPeople, Projects, User, Users } from './api.ts';

export type * from './api.ts';

export const projectsSchema: ModuleSchema = {
  module: 'projects',
  steps: [`
    CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, about TEXT NOT NULL, password TEXT NOT NULL, createdAt TEXT NOT NULL);
    CREATE TABLE sessions (token TEXT PRIMARY KEY, userId INTEGER NOT NULL REFERENCES users (id), expiresAt TEXT NOT NULL);
    CREATE TABLE projects (id INTEGER PRIMARY KEY, name TEXT NOT NULL, botName TEXT NOT NULL, state TEXT NOT NULL, alertsTo TEXT, createdAt TEXT NOT NULL);
    CREATE TABLE people (
      id INTEGER PRIMARY KEY, project INTEGER NOT NULL REFERENCES projects (id), name TEXT NOT NULL, about TEXT NOT NULL,
      team INTEGER NOT NULL, admin INTEGER NOT NULL, userId INTEGER REFERENCES users (id), UNIQUE (project, userId)
    );
    CREATE UNIQUE INDEX people_one_admin ON people (project) WHERE admin = 1;
    CREATE TABLE accounts (
      project INTEGER NOT NULL REFERENCES projects (id), platform TEXT NOT NULL, address TEXT NOT NULL,
      person INTEGER NOT NULL REFERENCES people (id), PRIMARY KEY (project, platform, address)
    );
  `],
};

const SESSION_DAYS = 30;
const hash = promisify(scrypt) as (password: string, salt: string, length: number) => Promise<Buffer>;
const now = () => new Date().toISOString();
/** 'p12' to 12. Anything else to -1, which matches nothing. */
const idOf = (prefix: string, id: string) => (new RegExp(`^${prefix}[1-9]\\d*$`).test(id) ? Number(id.slice(prefix.length)) : -1);
const unique = (error: unknown) => (error as { code?: string }).code?.startsWith('SQLITE_CONSTRAINT') === true;

/** Phone numbers are compared by their digits, so '+234 801 234 5678' and '2348012345678' are the same. */
export function sameAddress(account: Account): Account {
  const digits = account.address.replace(/[\s()+-]/g, '');
  return { platform: account.platform, address: /^\d{6,}$/.test(digits) ? digits : account.address.trim() };
}

export function openUsers(db: Db): Users {
  const toUser = (row: any): User => ({ id: `u${row.id}`, name: row.name, email: row.email, about: row.about });
  // Stored as a hash, so a leaked database can't be used to sign in.
  const tokenKey = (token: string) => createHash('sha256').update(token).digest('hex');
  // Checked when the email is unknown, so both failures take the same time.
  const nobody = `${'0'.repeat(32)}:${'0'.repeat(128)}`;

  return {
    async signUp({ name, email, password, about = '' }) {
      const address = email.trim().toLowerCase();
      if (!name.trim()) throw new Refused('Enter your name.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) throw new Refused("That email address doesn't look right.");
      if (password.length < 10) throw new Refused('Use a password with at least 10 characters.');
      const salt = randomBytes(16).toString('hex');
      const stored = `${salt}:${(await hash(password, salt, 64)).toString('hex')}`;
      try {
        const { lastInsertRowid } = db.prepare('INSERT INTO users (name, email, about, password, createdAt) VALUES (?, ?, ?, ?, ?)').run(name.trim(), address, about.trim(), stored, now());
        return { id: `u${lastInsertRowid}`, name: name.trim(), email: address, about: about.trim() };
      } catch (error) {
        if (unique(error)) throw new Refused('There is already an account with that email. Sign in instead.');
        throw error;
      }
    },

    async signIn(email, password) {
      const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email.trim().toLowerCase()) as any;
      const [salt, expected] = (row?.password ?? nobody).split(':') as [string, string];
      const matches = timingSafeEqual(await hash(password, salt, 64), Buffer.from(expected, 'hex'));
      if (!row || !matches) return undefined;
      const token = randomBytes(32).toString('base64url');
      db.prepare('DELETE FROM sessions WHERE expiresAt < ?').run(now());
      db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(tokenKey(token), row.id, new Date(Date.now() + SESSION_DAYS * 86_400_000).toISOString());
      return { user: toUser(row), token };
    },

    bySession(token) {
      const row = db.prepare('SELECT users.* FROM sessions JOIN users ON users.id = sessions.userId WHERE token = ? AND expiresAt > ?').get(tokenKey(token), now());
      return row ? toUser(row) : undefined;
    },
    signOut: (token) => { db.prepare('DELETE FROM sessions WHERE token = ?').run(tokenKey(token)); },
    get(id) {
      const row = db.prepare('SELECT * FROM users WHERE id = ?').get(idOf('u', id));
      return row ? toUser(row) : undefined;
    },
  };
}

/** `hasInterface` is asked before publishing, and `created` runs as part of making a project, so this module doesn't need to know how interfaces work. */
export function openProjects(db: Db, { hasInterface, created }: { hasInterface: (projectId: string) => boolean; created?: (projectId: string) => void }): Projects {
  const all = "SELECT 'pr' || id AS id, name, botName, state, alertsTo, createdAt FROM projects";
  const get = (id: string) => db.prepare(`${all} WHERE id = ?`).get(idOf('pr', id)) as Project | undefined;
  const must = (id: string) => {
    const project = get(id);
    if (!project) throw new Refused('There is no such project.');
    return project;
  };

  const people = (projectId: string): ProjectPeople => {
    const project = idOf('pr', must(projectId).id);
    const toPerson = (row: any): Person => ({
      id: `p${row.id}`, name: row.name, about: row.about, team: row.team === 1, admin: row.admin === 1,
      userId: row.userId === null ? null : `u${row.userId}`,
      accounts: db.prepare('SELECT platform, address FROM accounts WHERE project = ? AND person = ? ORDER BY platform, address').all(project, row.id) as Account[],
    });
    const find = (id: string) => {
      const row = db.prepare('SELECT * FROM people WHERE project = ? AND id = ?').get(project, idOf('p', id));
      return row ? toPerson(row) : undefined;
    };
    const known = (id: string) => {
      const person = find(id);
      if (!person) throw new Refused('There is no such person in this project.');
      return person;
    };
    const userRow = (userId: string | null | undefined) => {
      if (!userId) return null;
      if (!db.prepare('SELECT 1 FROM users WHERE id = ?').get(idOf('u', userId))) throw new Refused('There is no such dashboard user.');
      return idOf('u', userId);
    };
    const guard = <T>(work: () => T): T => {
      try { return work(); } catch (error) {
        if (unique(error)) throw new Refused('That dashboard user is already linked to someone else in this project.');
        throw error;
      }
    };

    const self: ProjectPeople = {
      get: find,
      list: () => db.prepare('SELECT * FROM people WHERE project = ? ORDER BY admin DESC, team DESC, name COLLATE NOCASE').all(project).map(toPerson),
      byAccount(account) {
        const { platform, address } = sameAddress(account);
        const row = db.prepare('SELECT person FROM accounts WHERE project = ? AND platform = ? AND address = ?').get(project, platform, address) as { person: number } | undefined;
        return row && find(`p${row.person}`);
      },
      byUser(userId) {
        const row = db.prepare('SELECT * FROM people WHERE project = ? AND userId = ?').get(project, idOf('u', userId));
        return row ? toPerson(row) : undefined;
      },
      add({ name, about = '', team = false, userId, accounts = [] }) {
        if (!name.trim()) throw new Refused('Enter a name.');
        return db.transaction(() => {
          const { lastInsertRowid } = guard(() => db.prepare('INSERT INTO people (project, name, about, team, admin, userId) VALUES (?, ?, ?, ?, 0, ?)')
            .run(project, name.trim(), about.trim(), team ? 1 : 0, userRow(userId)));
          for (const account of accounts) self.link(`p${lastInsertRowid}`, account);
          return known(`p${lastInsertRowid}`);
        }).immediate();
      },
      update(id, patch) {
        const person = known(id);
        if (person.admin && patch.team === false) throw new Refused('The admin is always part of the team.');
        if (patch.name !== undefined && !patch.name.trim()) throw new Refused('Enter a name.');
        guard(() => db.prepare('UPDATE people SET name = ?, about = ?, team = ?, userId = ? WHERE id = ?').run(
          patch.name?.trim() ?? person.name, patch.about?.trim() ?? person.about, (patch.team ?? person.team) ? 1 : 0,
          userRow(patch.userId === undefined ? person.userId : patch.userId), idOf('p', id)));
        return known(id);
      },
      link(id, account) {
        const person = known(id);
        const { platform, address } = sameAddress(account);
        if (!address) throw new Refused('Enter a number.');
        const owner = self.byAccount({ platform, address });
        if (owner && owner.id !== person.id) throw new Refused(`That number already belongs to ${owner.name}. Unlink it there first.`);
        db.prepare('INSERT OR IGNORE INTO accounts VALUES (?, ?, ?, ?)').run(project, platform, address, idOf('p', id));
        return known(id);
      },
      unlink(id, account) {
        known(id);
        const { platform, address } = sameAddress(account);
        db.prepare('DELETE FROM accounts WHERE project = ? AND platform = ? AND address = ? AND person = ?').run(project, platform, address, idOf('p', id));
        return known(id);
      },
    };
    return self;
  };

  return {
    create({ name, botName }, creator) {
      if (!name.trim()) throw new Refused('Give the project a name.');
      if (!botName.trim()) throw new Refused('Give the bot a name.');
      if (!creator.name.trim()) throw new Refused('Enter your name.');
      const id = db.transaction(() => {
        const { lastInsertRowid } = db.prepare("INSERT INTO projects (name, botName, state, createdAt) VALUES (?, ?, 'draft', ?)").run(name.trim(), botName.trim(), now());
        db.prepare('INSERT INTO people (project, name, about, team, admin, userId) VALUES (?, ?, ?, 1, 1, ?)').run(lastInsertRowid, creator.name.trim(), creator.about, creator.id === undefined ? null : idOf('u', creator.id));
        created?.(`pr${lastInsertRowid}`);
        return `pr${lastInsertRowid}`;
      }).immediate();
      return must(id);
    },
    get,
    list: () => db.prepare(`${all} ORDER BY id`).all() as Project[],
    listFor(userId) {
      const rows = db.prepare("SELECT 'pr' || project AS id FROM people WHERE userId = ? ORDER BY project").all(idOf('u', userId)) as { id: string }[];
      return rows.map(({ id }) => ({ ...must(id), me: people(id).byUser(userId)! }));
    },
    update(id, patch) {
      const project = must(id);
      const name = patch.name?.trim() ?? project.name;
      const botName = patch.botName?.trim() ?? project.botName;
      if (!name || !botName) throw new Refused('The project and the bot both need a name.');
      db.prepare('UPDATE projects SET name = ?, botName = ?, alertsTo = ? WHERE id = ?').run(name, botName, patch.alertsTo === undefined ? project.alertsTo : patch.alertsTo, idOf('pr', id));
      return must(id);
    },
    setState(id, state) {
      must(id);
      if (state === 'published' && !hasInterface(id)) throw new Refused('Register at least one chat before publishing. The terminal alone is not enough.');
      db.prepare('UPDATE projects SET state = ? WHERE id = ?').run(state, idOf('pr', id));
      return must(id);
    },
    people,
  };
}
