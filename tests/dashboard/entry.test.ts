import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withPages } from './setup.ts';

test('nothing is shown without signing in, and a wrong password never says which part was wrong', async () => {
  const t = await withPages();
  const stranger = t.browser();
  for (const path of ['/me', t.base, `${t.base}/board`, `${t.base}/issues/1`, `${t.base}/changes`]) assert.equal((await stranger.get(path)).status, 401, path);
  const [wrong, unknown] = [await stranger.post('/sign-in', { email: 'admin@example.com', password: 'x' }), await stranger.post('/sign-in', { email: 'nobody@example.com', password: 'x' })];
  assert.deepEqual([wrong.status, wrong.body], [unknown.status, unknown.body]);
  await t.app.close();
});

test('passwords cannot be guessed by trying many', async () => {
  const t = await withPages();
  const stranger = t.browser();
  for (let i = 0; i < 10; i++) await stranger.post('/sign-in', { email: 'Admin@example.com', password: `guess ${i}` });
  assert.equal((await stranger.post('/sign-in', { email: 'admin@example.com', password: 'a long password' })).status, 429);
  await t.app.close();
});

test('someone joins with a link, sees only their projects, and nobody else can tell which exist', async () => {
  const t = await withPages();
  const token = t.app.users.invite(t.p.tunde);
  const tunde = t.browser();
  assert.deepEqual((await tunde.get(`/links/${token}`)).body, { kind: 'join', name: 'Tunde', email: null, project: 'Camp', invitedBy: 'Admin', signedInAs: null });
  assert.equal((await tunde.post(`/links/${token}`, { name: 'Tunde Alli', email: 'tunde@example.com', password: 'short' })).body.error, 'Use a password with at least 10 characters.');
  assert.equal((await tunde.post(`/links/${token}`, { name: 'Tunde Alli', email: 'tunde@example.com', password: 'a long enough one' })).status, 200);
  const me = (await tunde.get('/me')).body;
  assert.deepEqual([me.user.email, me.mayCreate, me.projects.map((p: any) => [p.name, p.admin])], ['tunde@example.com', false, [['Camp', false]]]);
  const other = t.app.projects.create({ name: 'Secret', botName: 'Bot' }, { name: 'Boss', about: '' });
  assert.deepEqual([(await tunde.get(`/projects/${other.id}`)).body, (await tunde.get('/projects/pr99')).body], [{ error: 'There is no such project.' }, { error: 'There is no such project.' }]);
  assert.equal((await tunde.post('/projects', { name: 'Mine' })).status, 403, "projects use the owner's AI accounts");
  assert.equal((await tunde.get(`/links/${token}`)).status, 404);
  // Off the team, they are out at once.
  t.people.update(t.p.tunde, { team: false });
  assert.equal((await tunde.get(t.base)).status, 404);
  await t.app.close();
});

test('only the admin invites, and the link puts the new person on the team', async () => {
  const t = await withPages();
  const { body } = await t.admin.post(`${t.base}/invite`, { name: 'Sam Adeleke' });
  assert.match(body.path, /^\/join\/[\w-]{40,}$/);
  const sam = t.browser();
  await sam.post(`/links/${body.path.slice(6)}`, { name: 'Sam', email: 'sam@example.com', password: 'a long password' });
  assert.deepEqual([(await sam.get(t.base)).body.me, t.people.get(body.person.id)!.team], [{ id: body.person.id, name: 'Sam Adeleke', admin: false }, true]);
  assert.equal((await sam.post(`${t.base}/invite`, { name: 'Friend' })).status, 403);
  await t.app.close();
});

test('the owner makes a project, from nothing or with the instructions of another', async () => {
  const t = await withPages();
  const { id } = (await t.admin.post('/projects', { name: 'Fair', like: t.project })).body;
  assert.equal(t.app.knowledge(id).read('instructions.md'), t.knowledge.read('instructions.md'));
  assert.deepEqual([t.app.projects.people(id).list().length, t.app.board(id).list().length], [1, 0]);
  assert.equal((await t.admin.post('/projects', { name: ' ' })).body.error, 'Give the project a name.');
  assert.deepEqual((await t.admin.get('/me')).body.projects.map((p: any) => [p.name, p.state, p.ready]), [['Camp', 'published', true], ['Fair', 'draft', false]]);
  await t.app.close();
});

test('another site cannot act for someone who is signed in, and pages cannot be framed or run foreign scripts', async () => {
  const t = await withPages();
  const cookie = t.admin.cookie();
  assert.match(cookie, /^support_session=/);
  const forged = (headers: Record<string, string>) => t.server.request(`http://pages.test/api${t.base}/issues`, { method: 'POST', headers: { host: 'pages.test', cookie, 'content-type': 'application/json', ...headers }, body: JSON.stringify({ title: 'Forged' }) });
  for (const headers of [{ 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'same-site' }, { origin: 'http://evil.test' }, { origin: 'null' }, {}] as Record<string, string>[]) assert.equal((await forged(headers)).status, 403, JSON.stringify(headers));
  assert.equal(t.board.list().length, 0);
  assert.equal((await forged({ origin: 'http://pages.test' })).status, 200, 'older browsers send only the origin');
  const policy = (await t.admin.send('GET', '/me')).headers;
  assert.match(policy.get('content-security-policy')!, /script-src 'self';.*frame-ancestors 'none'/);
  assert.equal(policy.get('cache-control'), 'no-store');
  await t.app.close();
});

test('signing out ends the session on the server too', async () => {
  const t = await withPages();
  const cookie = t.admin.cookie();
  await t.admin.post('/sign-out');
  assert.equal((await t.browser(cookie).get('/me')).status, 401);
  await t.app.close();
});
