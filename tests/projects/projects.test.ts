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
  assert.throws(() => none.projects.setState(none.project.id, 'published'), /at least one interface/);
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
