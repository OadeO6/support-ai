// Getting in: signing in, one-time links, and the list of projects.
import { obj, opt, str } from '@earendil-works/pi-schema';
import type { HttpBindings } from '@hono/node-server';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { App } from '../app.ts';
import type { Project, User } from '../projects/index.ts';
import { body, Problem, type SignedIn } from './http.ts';

const COOKIE = 'support_session';
const TRIES = 10;
const WITHIN = 15 * 60_000;

/**
 * Counts passwords tried for one email from one place, so they can't be guessed by trying many, and a stranger can't keep
 * the owner out. A try counts before it is checked, because many can be sent at once. A restart forgives everyone.
 */
function guesses(now: () => number) {
  const tried = new Map<string, number[]>();
  return {
    start(key: string) {
      const recent = (tried.get(key) ?? []).filter((at) => at > now() - WITHIN);
      if (recent.length >= TRIES) throw new Problem(429, 'Too many wrong passwords. Wait 15 minutes, or ask for a new link.');
      for (const [old, times] of tried) if (times.every((at) => at <= now() - WITHIN)) tried.delete(old);
      tried.set(key, [...recent, now()]);
    },
    passed: (key: string) => { tried.delete(key); },
  };
}
/** Where a request comes from. A proxy on this computer adds the address it heard from at the end; from anywhere else that could be made up. */
function addressOf(c: Context): string {
  const own = (c.env as Partial<HttpBindings> | undefined)?.incoming?.socket.remoteAddress ?? '';
  return (/^(::1|(::ffff:)?127\.)/.test(own) && c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim()) || own;
}

export function session(app: App) {
  const read = (c: Context): User | undefined => { const token = getCookie(c, COOKIE); return token ? app.users.bySession(token) : undefined; };
  return {
    read,
    start(c: Context, token: string) {
      const secure = new URL(c.req.url).protocol === 'https:' || c.req.header('x-forwarded-proto') === 'https';
      setCookie(c, COOKIE, token, { httpOnly: true, sameSite: 'Lax', path: '/', secure, maxAge: 30 * 86_400 });
    },
    end(c: Context) { const token = getCookie(c, COOKIE); if (token) app.users.signOut(token); deleteCookie(c, COOKIE, { path: '/' }); },
    required: (async (c, next) => {
      const user = read(c);
      if (!user) throw new Problem(401, 'Sign in first.');
      c.set('user', user);
      await next();
    }) as MiddlewareHandler<SignedIn>,
  };
}
export type Session = ReturnType<typeof session>;

export function entryRoutes(app: App, sessions: Session) {
  const tries = guesses(() => Date.now());
  /** Whoever runs the installation, because every project uses their AI accounts. */
  const mayCreate = (user: User) => app.users.owner()?.id === user.id;
  const summary = ({ id, name, state }: Project, userId: string) => {
    const me = app.projects.people(id).byUser(userId)!;
    const open = app.board(id).list({ status: ['new', 'in_progress'] });
    return { id, name, state, admin: me.admin === true, open: open.length, waitingForYou: open.filter((i) => i.waiting.some((w) => w.who === me.id)).length, ready: app.interfaces.list(id).some((c) => !c.builtIn) };
  };
  const mine = (user: User) => app.projects.listFor(user.id).filter((p) => p.me.team && p.state !== 'archived');

  return new Hono<SignedIn>()
    .post('/sign-in', body(obj({ email: str({ maxLength: 200 }), password: str({ maxLength: 1000 }) })), async (c) => {
      const { email, password } = c.req.valid('json');
      const key = `${email.trim().toLowerCase()} ${addressOf(c)}`;
      tries.start(key);
      const found = await app.users.signIn(email, password);
      if (!found) throw new Problem(400, "That email and password don't go together.");
      tries.passed(key);
      sessions.start(c, found.token);
      return c.json({ ok: true });
    })
    .post('/sign-out', (c) => { sessions.end(c); return c.json({ ok: true }); })

    .get('/links/:token', (c) => {
      const link = app.users.link(c.req.param('token'));
      if (!link) throw new Problem(404, 'This link has been used or is too old.');
      const project = link.project ? app.projects.get(link.project) : undefined;
      const admin = project && app.projects.people(project.id).list().find((p) => p.admin);
      const signedIn = sessions.read(c);
      return c.json({
        /** What it is for: joining a project, the very first account, or a new password. */
        kind: link.user ? 'password' as const : link.person ? 'join' as const : 'first' as const,
        name: link.name, email: link.user?.email ?? null, project: project?.name ?? null, invitedBy: admin?.name ?? null,
        signedInAs: signedIn ? { name: signedIn.name, email: signedIn.email } : null,
      });
    })
    .post('/links/:token', body(obj({ name: str({ maxLength: 100 }), email: str({ maxLength: 200 }), password: str({ maxLength: 1000 }) })), async (c) => {
      const { token } = await app.users.useLink(c.req.param('token'), c.req.valid('json'));
      sessions.start(c, token);
      return c.json({ ok: true });
    })
    .post('/links/:token/join', sessions.required, (c) => { app.users.joinWith(c.req.param('token'), c.var.user.id); return c.json({ ok: true }); })

    .get('/me', sessions.required, (c) => {
      const { id, name, email } = c.var.user;
      return c.json({ user: { id, name, email }, mayCreate: mayCreate(c.var.user), projects: mine(c.var.user).map((p) => summary(p, id)) });
    })
    .post('/projects', sessions.required, body(obj({ name: str({ maxLength: 60 }), like: opt(str()) })), (c) => {
      const { user } = c.var;
      if (!mayCreate(user)) throw new Problem(403, 'Only the owner of this installation can make a project.');
      const { name, like } = c.req.valid('json');
      const from = like === undefined ? undefined : mine(user).find((p) => p.id === like && p.me.admin);
      if (like !== undefined && !from) throw new Problem(404, 'There is no such project to start from.');
      const project = app.projects.create({ name, botName: 'Assistant' }, user);
      const me = app.projects.people(project.id).byUser(user.id)!;
      if (from) app.knowledge(project.id).load(app.knowledge(from.id).export(), { actor: { kind: 'person', personId: me.id }, source: 'dashboard' });
      return c.json({ id: project.id });
    });
}
