// The web server: the API the pages use, and the pages themselves. It runs in the same process as the bot, because only one program may use the data at a time.
import { obj, opt, str } from '@earendil-works/pi-schema';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { createMiddleware } from 'hono/factory';
import { secureHeaders } from 'hono/secure-headers';
import { existsSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { App } from '../app.ts';
import { Refused } from '../shared/change.ts';
import { sameName } from '../shared/names.ts';
import { entryRoutes, session } from './entry.ts';
import { body, Problem, sameSite, type InProject } from './http.ts';
import { assistantRoutes } from './assistant.ts';
import { changeRoutes } from './changes.ts';
import { MAX_FORM } from './files.ts';
import { issueRoutes } from './issues.ts';

export type { Activity } from './activity.ts';
export type { Changed, DraftShown, Noted, Said } from './assistant.ts';
export type { Choice } from './filters.ts';
export type { Card, DetailShown, FileShown, FullIssue, IssueLink, Related, WaitShown, Who } from './present.ts';

const PAGES = join(import.meta.dirname, '..', '..', 'web', 'dist');

function api(app: App) {
  const sessions = session(app);
  /** Only the team of a project gets in. Others are told it doesn't exist, so nobody can find out which projects there are. */
  const inProject = createMiddleware<InProject>(async (c, next) => {
    const id = c.req.param('project') ?? '';
    const project = app.projects.get(id);
    const me = project && app.projects.people(id).byUser(c.var.user.id);
    if (!project || !me?.team || project.state === 'archived') throw new Problem(404, 'There is no such project.');
    c.set('project', project); c.set('me', me);
    await next();
  });
  const project = new Hono<InProject>()
    .use(sessions.required)
    .use(inProject)
    .get('/', (c) => {
      const { id, name, botName, state } = c.var.project;
      const { me } = c.var;
      return c.json({ id, name, botName, state, me: { id: me.id, name: me.name, admin: me.admin === true }, timeZone: app.knowledge(id).setting('time_zone') ?? null, /** How many changes the draft holds, for the admin. */ draft: me.admin === true ? app.knowledge(id).draftChanges().length : 0 });
    })
    /** Makes a link for someone new on the team, or for someone known who has no account or forgot their password. */
    .post('/invite', body(obj({ name: opt(str({ maxLength: 100 })), person: opt(str()) })), (c) => {
      if (!c.var.me.admin) throw new Problem(403, 'Only the admin can invite someone.');
      const people = app.projects.people(c.var.project.id);
      const { name, person } = c.req.valid('json');
      const known = person === undefined ? undefined : people.get(person);
      if (person !== undefined && !known) throw new Problem(404, 'There is no such person in this project.');
      // The same name again is the same person, who lost the link or never used it.
      const namesake = known ? undefined : people.list().find((p) => p.team && sameName(p.name, name ?? ''));
      if (namesake?.userId) throw new Problem(400, `${namesake.name} is on the team already. If this is someone else, add something to the name that tells them apart.`);
      const invited = known ?? namesake ?? people.add({ name: name ?? '', team: true });
      return c.json({ person: { id: invited.id, name: invited.name }, path: `/join/${app.users.invite(invited.id)}` });
    })
    .route('/', issueRoutes(app))
    .route('/', assistantRoutes(app))
    .route('/', changeRoutes(app, sessions));
  return new Hono().route('/', entryRoutes(app, sessions)).route('/projects/:project', project);
}
/** What the pages know about the API. They import only this type. */
export type Api = ReturnType<typeof api>;

export function createDashboard(app: App, pages = PAGES) {
  const server = new Hono();
  // Around the rule for pages below, because a file someone sent is held to a stricter one: it may show itself and do nothing else.
  for (const files of ['issues/:number/files/:file', 'assistant/files/:file']) server.use(`/api/projects/:project/${files}`, async (c, next) => { await next(); c.header('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox"); });
  server.use(secureHeaders({
    // Styles are set on elements by the menus to place them, which needs 'unsafe-inline'. Scripts never are.
    contentSecurityPolicy: { defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'blob:', 'data:'], objectSrc: ["'none'"], baseUri: ["'none'"], formAction: ["'self'"], frameAncestors: ["'none'"] },
    xFrameOptions: 'DENY', referrerPolicy: 'same-origin', crossOriginOpenerPolicy: 'same-origin', strictTransportSecurity: false,
  }));
  /** Nothing larger is even read, so nobody can fill the memory. Only files need more. */
  const limited = (maxSize: number) => bodyLimit({ maxSize, onError: () => { throw new Problem(413, 'That is too large to send.'); } });
  const [words, forms] = [limited(1024 * 1024), limited(MAX_FORM)];
  server.use('/api/*', (c, next) => (c.req.header('content-type')?.startsWith('multipart/') ? forms : words)(c, next));
  server.use('/api/*', sameSite, async (c, next) => { c.header('cache-control', 'no-store'); await next(); });
  server.route('/api', api(app));
  server.all('/api/*', () => { throw new Problem(404, 'There is nothing at this address.'); });
  server.onError((error, c) => {
    if (error instanceof Problem) return c.json({ error: error.message }, error.status);
    if (error instanceof Refused) return c.json({ error: error.message }, 409);
    console.error(`${c.req.method} ${c.req.path}`, error);
    return c.json({ error: 'Something went wrong on the server. Try again in a moment.' }, 500);
  });

  // Files with a hash in their name never change. The page itself is asked for each time, so an update is seen at once.
  server.use('/assets/*', serveStatic({ root: relative('.', pages), onFound: (_path, c) => { c.header('cache-control', 'public, max-age=31536000, immutable'); } }));
  server.get('*', (c) => {
    const page = join(pages, 'index.html');
    if (!existsSync(page)) return c.text('The pages have not been built yet. Run: npm run build --workspace web', 503);
    c.header('cache-control', 'no-cache');
    return c.html(readFileSync(page, 'utf8'));
  });
  return server;
}
