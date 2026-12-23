import { createModels, fauxAssistantMessage, fauxProvider, fauxText, fauxToolCall, type FauxResponseStep, type TranscriptContext } from '@earendil-works/pi-ai';
import { readdirSync, readFileSync } from 'node:fs';
import type { EngineOptions } from '../../src/agent/engine.ts';
import { openApp } from '../../src/app.ts';
import type { Change } from '../../src/shared/change.ts';
import { fakeChat, lead, tunde } from '../helpers.ts';

export const camp = Object.fromEntries((readdirSync('templates/camp', { recursive: true }) as string[]).filter((f) => f.endsWith('.md')).map((f) => [f, readFileSync(`templates/camp/${f}`, 'utf8')]));
export const use = (name: string, args: Parameters<typeof fauxToolCall>[1]) => fauxAssistantMessage(fauxToolCall(name, args), { stopReason: 'toolUse' });
export const done = (note = 'Nothing to do.') => fauxAssistantMessage(fauxText(note));
export const fail = (message: string) => fauxAssistantMessage('', { stopReason: 'error', errorMessage: message });
export const everything = (context: TranscriptContext) => JSON.stringify(context.messages);
export const newest = (context: TranscriptContext) => JSON.stringify(context.messages.filter((m) => m.role === 'user').at(-1));
export const lastResult = (context: TranscriptContext) => JSON.stringify(context.messages.filter((m) => m.role === 'toolResult').at(-1));

/** The camp project, its real instructions, a pretend chat app and a pretend AI that follows a script. */
export async function setup(options: EngineOptions = {}, dataFolder?: string) {
  const main = fauxProvider({ provider: 'main', api: 'main' });
  const spare = fauxProvider({ provider: 'spare', api: 'spare' });
  const models = createModels();
  models.setProvider(main.provider); models.setProvider(spare.provider);
  let time = Date.parse('2026-12-22T09:00:00Z');
  const clock = { now: () => new Date(time) };
  const app = openApp({ ...(dataFolder && { dataFolder }), models, modelOrder: [`main/${main.getModel().id}`, `spare/${spare.getModel().id}`], clock, engine: { settleMs: 5, maxWaitMs: 20, lookBackAfterMs: 60_000, undoMs: 0, ...options } });
  const chat = fakeChat();
  await app.interfaces.addAdapter(chat.adapter);
  const owner = await app.users.signUp({ name: 'Admin', email: 'admin@example.com', password: 'a long password' });
  const { id: project } = app.projects.create({ name: 'Camp', botName: 'Camp Helper' }, owner);
  const people = app.projects.people(project);
  const admin: Change = { actor: { kind: 'person', personId: people.list()[0]!.id }, source: 'dashboard' };
  const p = {
    lead: people.add({ name: 'Lead', team: true, about: 'Group lead of the support group', accounts: [{ platform: 'whatsapp', address: lead.address }] }).id,
    tunde: people.add({ name: 'Tunde', team: true, about: 'Engineer', accounts: [{ platform: 'whatsapp', address: tunde.address }] }).id,
  };
  const support = app.interfaces.register({ project, adapter: 'fake', kind: 'group', chat: 'g-support', name: 'Support group' });
  const team = app.interfaces.register({ project, adapter: 'fake', kind: 'group', chat: 'g-team', name: 'Team group' });
  const leadChat = app.interfaces.register({ project, adapter: 'fake', kind: 'direct', chat: lead.address, name: 'Lead chat' });
  app.projects.update(project, { alertsTo: team.id });
  app.projects.setState(project, 'published');
  app.knowledge(project).load(camp, admin);
  app.engine.start();
  const settle = async () => { for (let i = 0; i < 400; i++) { await new Promise((r) => setTimeout(r, 5)); if (!app.engine.busy()) return; } throw new Error('the engine never settled'); };
  const terminal: string[] = [];
  app.terminal.watch(project, (text) => { terminal.push(text); });
  return {
    app, chat, main, spare, project, p: { ...p, admin: people.list()[0]!.id }, people, admin, support, team, leadChat, board: app.board(project), knowledge: app.knowledge(project), settle,
    script: (...steps: FauxResponseStep[]) => main.setResponses(steps),
    pass: async (ms: number) => { time += ms; app.engine.tick(); await settle(); },
    /** Lets time pass, then gives a due look-back its turn once the chats are quiet. */
    lookBack: async (ms: number) => { time += ms; for (let i = 0; i < 3; i++) { app.engine.tick(); await settle(); } },
    inSupport: () => chat.sent.filter((s) => s.chat === 'g-support').map((s) => s.message.text),
    inLeadChat: () => chat.sent.filter((s) => s.chat === lead.address).map((s) => s.message.text),
    inTerminal: () => terminal,
    inTeam: () => chat.sent.filter((s) => s.chat === 'g-team').map((s) => s.message.text),
  };
}
