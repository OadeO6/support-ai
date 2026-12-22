import type { Adapter, Group, Incoming, Outgoing } from '../src/interfaces/index.ts';
import { interfacesSchema, openInterfaces, type Interfaces } from '../src/interfaces/index.ts';
import { openProjects, openUsers, projectsSchema, type Projects } from '../src/projects/index.ts';
import { openDb, type ModuleSchema } from '../src/shared/db.ts';
import { memoryStore } from '../src/shared/files.ts';

/** A chat app that lives in memory. Tests speak through `say` and read what the bot did in `sent`. */
export function fakeChat(supports: Partial<Adapter['supports']> = {}) {
  let receive: (event: Incoming) => Promise<void> = async () => {};
  let next = 1;
  const sent: { chat: string; message: Outgoing; id: string }[] = [];
  const reactions: { chat: string; to: string; emoji: string | null }[] = [];
  const groups: Group[] = [{ id: 'g-support', name: 'Camp Support', members: [] }, { id: 'g-team', name: 'Team', members: [] }];
  const adapter: Adapter = {
    id: 'fake', platform: 'whatsapp', address: '100', supports: { replies: true, tags: true, reactions: true, files: true, ...supports },
    start: async (handler) => { receive = handler; }, stop: async () => {}, groups: async () => groups,
    send: async (chat, message) => { const id = `x${next++}`; sent.push({ chat, message, id }); return { id }; },
    react: async (chat, to, emoji) => { reactions.push({ chat, to, emoji }); },
  };
  const at = () => new Date().toISOString();
  return {
    adapter, sent, reactions,
    emit: (event: Incoming) => receive(event),
    async say(chat: string, from: { address: string; name: string }, text: string, extra: Partial<Extract<Incoming, { type: 'message' }>> = {}) {
      const id = `x${next++}`;
      await receive({ type: 'message', chat, from, id, text, at: at(), ...extra });
      return id;
    },
  };
}

export const lead = { address: '2348010000001', name: 'Lead' };
export const tunde = { address: '2348010000002', name: 'Tunde' };
export const ada = { address: '2348010000017', name: 'Ada' };
export const bola = { address: '2348010000018', name: 'Bola' };

/** A published project with a support group and a team group. */
export async function campProject(extra: ModuleSchema[] = [], supports?: Partial<Adapter['supports']>) {
  const db = openDb(':memory:', [projectsSchema, interfacesSchema, ...extra]);
  const users = openUsers(db);
  let interfaces: Interfaces;
  const projects: Projects = openProjects(db, { hasInterface: (id) => interfaces.list(id).length > 0 });
  interfaces = openInterfaces(db, { projects, files: memoryStore() });
  const chat = fakeChat(supports);
  await interfaces.addAdapter(chat.adapter);
  const owner = await users.signUp({ name: 'Admin', email: 'admin@example.com', password: 'a long password' });
  const project = projects.create({ name: 'Camp', botName: 'Camp Helper' }, owner);
  const people = projects.people(project.id);
  const leadPerson = people.add({ name: 'Lead', team: true, about: 'Group lead', accounts: [{ platform: 'whatsapp', address: lead.address }] });
  const tundePerson = people.add({ name: 'Tunde', team: true, about: 'Engineer', accounts: [{ platform: 'whatsapp', address: tunde.address }] });
  const support = interfaces.register({ project: project.id, adapter: 'fake', kind: 'group', chat: 'g-support', name: 'Support group' });
  const team = interfaces.register({ project: project.id, adapter: 'fake', kind: 'group', chat: 'g-team', name: 'Team group' });
  projects.setState(project.id, 'published');
  return { db, users, projects, people, interfaces, chat, owner, project: project.id, support, team, leadPerson, tundePerson };
}
