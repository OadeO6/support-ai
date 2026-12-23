import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openProjects, openUsers, projectsSchema } from '../../src/projects/index.ts';
import { openDb } from '../../src/shared/db.ts';

async function setup(hasInterface = false) {
  const db = openDb(':memory:', [projectsSchema]);
  const users = openUsers(db);
  const projects = openProjects(db, { hasInterface: () => hasInterface });
  const user = await users.signUp({ name: 'Sam', email: 'Sam@Example.com ', password: 'a long password' });
  return { db, users, projects, user, project: projects.create({ name: 'Camp', botName: 'Helper' }, user) };
}

test('signing in works only with the right password, and signing out ends it', async () => {
  const { users, db } = await setup();
  assert.equal(await users.signIn('sam@example.com', 'wrong password'), undefined);
  assert.equal(await users.signIn('nobody@example.com', 'a long password'), undefined);
  const session = (await users.signIn('SAM@example.com', 'a long password'))!;
  assert.equal(users.bySession(session.token)?.name, 'Sam');
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM sessions').all()).includes(session.token));
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM users').all()).includes('a long password'));
  users.signOut(session.token);
  assert.equal(users.bySession(session.token), undefined);
});

test('an email can be used once', async () => {
  const { users } = await setup();
  await assert.rejects(users.signUp({ name: 'Other', email: 'sam@example.com', password: 'another password' }), /already an account/);
});

test('whoever creates a project is its admin and first person', async () => {
  const { projects, project, user } = await setup();
  const [me] = projects.people(project.id).list();
  assert.deepEqual([me!.name, me!.admin, me!.team, me!.userId], ['Sam', true, true, user.id]);
  assert.equal(projects.listFor(user.id)[0]!.me.id, me!.id);
  assert.throws(() => projects.people(project.id).update(me!.id, { team: false }), /always part/);
});

test('a project cannot be published without an interface', async () => {
  const none = await setup(false);
  assert.throws(() => none.projects.setState(none.project.id, 'published'), /at least one chat/);
  const some = await setup(true);
  assert.equal(some.projects.setState(some.project.id, 'published').state, 'published');
});

test('a number identifies one person, however it is written', async () => {
  const { projects, project } = await setup();
  const people = projects.people(project.id);
  const tunde = people.add({ name: 'Tunde', team: true, accounts: [{ platform: 'whatsapp', address: '+234 801 000 0002' }] });
  assert.equal(people.byAccount({ platform: 'whatsapp', address: '2348010000002' })?.id, tunde.id);
  assert.equal(people.byAccount({ platform: 'telegram', address: '2348010000002' }), undefined);
  assert.throws(() => people.add({ name: 'Bola', accounts: [{ platform: 'whatsapp', address: '2348010000002' }] }), /already belongs to Tunde/);
  assert.equal(people.list().some((p) => p.name === 'Bola'), false);
});

test("projects can't see each other's people", async () => {
  const { projects, project, user } = await setup();
  const other = projects.create({ name: 'Other', botName: 'Bot' }, user);
  const tunde = projects.people(project.id).add({ name: 'Tunde', accounts: [{ platform: 'whatsapp', address: '2348010000002' }] });
  assert.equal(projects.people(other.id).get(tunde.id), undefined);
  assert.equal(projects.people(other.id).byAccount({ platform: 'whatsapp', address: '2348010000002' }), undefined);
  assert.throws(() => projects.people(other.id).update(tunde.id, { team: true }), /no such person/);
});

test('a link is the way in: it works once, and gives the account its place in the project', async () => {
  const { users, projects, project } = await setup();
  const people = projects.people(project.id);
  const tunde = people.add({ name: 'Tunde', team: true });
  const old = users.invite(tunde.id);
  const token = users.invite(tunde.id);
  assert.equal(users.link(old), undefined, 'a newer link ends the older one');
  assert.deepEqual(users.link(token), { person: tunde.id, project: project.id, name: 'Tunde', user: null });
  await assert.rejects(users.useLink(token, { name: 'Tunde Alli', email: 'tunde@example.com', password: 'short' }), /at least 10/);
  const tries = await Promise.allSettled([1, 2].map((n) => users.useLink(token, { name: 'Tunde Alli', email: `tunde${n}@example.com`, password: 'a long password' })));
  assert.deepEqual(tries.map((t) => t.status).sort(), ['fulfilled', 'rejected'], 'two at once make one account');
  const { user, token: session } = (tries.find((t) => t.status === 'fulfilled') as PromiseFulfilledResult<{ user: { id: string }; token: string }>).value;
  assert.equal(users.bySession(session)?.id, user.id);
  assert.equal(people.byUser(user.id)?.id, tunde.id);
  assert.equal(users.link(token), undefined);
});

test('a link for someone with an account sets a new password and signs them out elsewhere', async () => {
  const { users, projects, project, user } = await setup();
  const before = (await users.signIn('sam@example.com', 'a long password'))!;
  const token = users.invite(projects.people(project.id).byUser(user.id)!.id);
  assert.equal(users.link(token)?.user?.id, user.id);
  await users.useLink(token, { name: 'Ignored', email: 'ignored@example.com', password: 'another password' });
  assert.equal(users.bySession(before.token), undefined);
  assert.equal(await users.signIn('sam@example.com', 'a long password'), undefined);
  assert.equal((await users.signIn('sam@example.com', 'another password'))?.user.name, 'Sam');
});

test("the owner's link gives them the projects they made in the terminal", async () => {
  const db = openDb(':memory:', [projectsSchema]);
  const users = openUsers(db);
  const projects = openProjects(db, { hasInterface: () => false });
  const { id } = projects.create({ name: 'Camp', botName: 'Helper' }, { name: 'Sam', about: '' });
  assert.equal(users.owner(), undefined);
  const { user } = await users.useLink(users.invite(), { name: 'Sam', email: 'sam@example.com', password: 'a long password' });
  assert.deepEqual([users.owner()?.id, projects.listFor(user.id).map((p) => p.id)], [user.id, [id]]);
  assert.equal(users.link(users.invite())?.user?.id, user.id, 'later it is for a forgotten password');
});

test('someone who already has an account joins another project with it', async () => {
  const { users, projects, user } = await setup();
  const other = projects.create({ name: 'Fair', botName: 'Bot' }, { name: 'Bola', about: '' });
  const people = projects.people(other.id);
  users.joinWith(users.invite(people.add({ name: 'Sam', team: true }).id), user.id);
  assert.equal(people.byUser(user.id)?.name, 'Sam');
  const again = users.invite(people.add({ name: 'Sam again', team: true }).id);
  assert.throws(() => users.joinWith(again, user.id), /already in this project/);
  assert.ok(users.link(again), 'a refused link still works');
});
