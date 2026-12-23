import type { Models } from '@earendil-works/pi-ai';
import { readdirSync, readFileSync } from 'node:fs';
import { openApp } from '../../src/app.ts';
import type { Change } from '../../src/shared/change.ts';
import { fakeChat } from '../helpers.ts';

export const cast = {
  lead: { address: '2348010000001', name: 'Kemi' },
  tunde: { address: '2348010000002', name: 'Tunde' },
  ada: { address: '2348010000017', name: 'Ada' },
  bola: { address: '2348010000018', name: 'Bola' },
  chief: { address: '2348010000019', name: 'Mr Balogun' },
  grace: { address: '2348010000020', name: 'Grace' },
  /** The project's admin. */
  sam: { address: '2348010000003', name: 'Sam' },
};
export type Actor = keyof typeof cast;

/** The camp's real instructions, with the placeholders filled in. */
function instructions(): Record<string, string> {
  const files = (readdirSync('templates/camp', { recursive: true }) as string[]).filter((f) => f.endsWith('.md'));
  return Object.fromEntries(files.map((f) => [f, readFileSync(`templates/camp/${f}`, 'utf8').replaceAll('*Lead*', cast.lead.name)]));
}

/** A published camp project on a pretend WhatsApp, run by a real AI. Time can be skipped. */
export async function openWorld(models: Models, modelOrder: string[], aiTurn?: () => Promise<void>, start: 'camp' | 'empty' = 'camp') {
  let time = Date.parse('2026-12-22T09:00:00Z');
  const app = openApp({ models, modelOrder, ...(aiTurn && { aiTurn }), clock: { now: () => new Date(time) }, engine: { settleMs: 30, maxWaitMs: 200, retryMs: [3_600_000] } });
  const chat = fakeChat();
  await app.interfaces.addAdapter(chat.adapter);
  const owner = await app.users.signUp({ name: 'Sam', email: 'sam@example.com', password: 'only for this test' });
  const { id: project } = app.projects.create({ name: 'Camp', botName: 'Camp Helper' }, owner);
  const people = app.projects.people(project);
  const link = (who: Actor) => [{ platform: 'whatsapp', address: cast[who].address }];
  const ids = {
    lead: people.add({ name: cast.lead.name, team: true, about: 'Group lead of the support group. Decides who works on each issue.', accounts: link('lead') }).id,
    tunde: people.add({ name: 'Tunde', team: true, about: 'Engineer. Handles tickets and camp IDs.', accounts: link('tunde') }).id,
  };
  const admin = people.list()[0]!;
  people.link(admin.id, link('sam')[0]!);
  app.interfaces.register({ project, adapter: 'fake', kind: 'group', chat: 'support', name: 'Support group' });
  app.interfaces.register({ project, adapter: 'fake', kind: 'direct', chat: cast.lead.address, name: 'Lead chat' });
  const team = app.interfaces.register({ project, adapter: 'fake', kind: 'group', chat: 'team', name: 'Team group' });
  app.projects.update(project, { alertsTo: team.id });
  app.projects.setState(project, 'published');
  const byAdmin: Change = { actor: { kind: 'person', personId: admin.id }, source: 'dashboard' };
  if (start === 'camp') app.knowledge(project).load(instructions(), byAdmin);
  app.engine.start();

  const story: string[] = [];
  let shownSent = 0; let shownReactions = 0;
  const names = (text: string) => Object.values(cast).reduce((t, c) => t.replaceAll(`@${c.address}`, `@${c.name}`), text);
  const place = (id: string) => (id === cast.lead.address ? 'lead-dm' : id);
  const showBot = () => {
    for (const s of chat.sent.slice(shownSent)) story.push(`  ${place(s.chat).padEnd(7)} BOT: ${names(s.message.text)}`);
    for (const r of chat.reactions.slice(shownReactions)) story.push(`  ${r.chat.padEnd(7)} BOT reacted ${r.emoji}`);
    shownSent = chat.sent.length; shownReactions = chat.reactions.length;
  };
  const settle = async () => {
    const limit = Date.now() + 240_000;
    do {
      await new Promise((r) => setTimeout(r, 40));
      const failed = app.engine.runs(project, undefined, 1)[0]?.error;
      if (failed) throw new Error(`The AI call failed: ${failed.slice(0, 200)}`);
      if (Date.now() > limit) throw new Error('The bot took more than 4 minutes.');
    } while (app.engine.busy());
    showBot();
  };
  const messages: string[] = [];
  const answers: string[] = [];
  app.terminal.watch(project, (text) => { answers.push(text); story.push(`  owner   BOT: ${text}`); });

  return {
    /** The owner asks from the terminal, as with ./support chat. Returns what they were answered. */
    async ask(text: string) {
      story.push(`  owner   Sam: ${text}`);
      const before = answers.length;
      await app.terminal.say(project, 'Sam', text);
      await settle();
      return answers.slice(before).join('\n');
    },
    /** What another AI, playing a person, says next in a private conversation with the bot. */
    async playedBy(who: string, talk: { bot: boolean; text: string }[]) {
      await aiTurn?.();
      const lines = talk.map((t) => `${t.bot ? 'ASSISTANT' : 'YOU'}: ${t.text}`).join('\n\n');
      for (const model of app.accounts.candidates({ images: false })) {
        const answer = await models.completeSimple(model, { systemPrompt: who, messages: [{ role: 'user', content: `The conversation so far:\n\n${lines || '(nothing yet)'}\n\nWrite only your next message.`, timestamp: Date.now() }] });
        const text = answer.content.flatMap((c) => (c.type === 'text' ? [c.text] : [])).join('\n').replace(/^YOU:\s*/, '').trim();
        if (answer.stopReason === 'stop' && text) return text;
      }
      throw new Error('The person could not be played.');
    },
    app, project, ids, story, chat, board: app.board(project), knowledge: app.knowledge(project),
    /** Says something and waits for the bot to finish. Returns the message ID, to reply or react to. */
    async say(who: Actor, text: string, options: { chat?: 'support' | 'team' | 'lead-dm'; replyTo?: string; tag?: Actor[] } = {}) {
      const where = options.chat ?? 'support';
      const typed = (options.tag ?? []).reduce((t, a) => t.replaceAll(`@${cast[a].name}`, `@${cast[a].address}`), text);
      story.push(`  ${where.padEnd(7)} ${cast[who].name}: ${text}`);
      const id = await chat.say(where === 'lead-dm' ? cast.lead.address : where, cast[who], typed, { at: new Date(time).toISOString(), ...(options.replyTo && { replyTo: options.replyTo }), ...(options.tag && { tags: options.tag.map((a) => cast[a].address) }) });
      messages.push(id);
      await settle();
      return id;
    },
    async react(who: Actor, to: string, emoji: string) {
      story.push(`  support ${cast[who].name} reacted ${emoji}`);
      await chat.emit({ type: 'reaction', chat: 'support', from: cast[who], to, emoji, at: new Date(time).toISOString() });
      await settle();
    },
    async wait(minutes: number) {
      story.push(`  … ${minutes >= 60 ? `${minutes / 60} hours` : `${minutes} min`} pass …`);
      time += minutes * 60_000 + 1_000;
      // The second and third look give a look-back its turn, once the chats are quiet.
      for (let i = 0; i < 3; i++) { app.engine.tick(); await settle(); }
    },
    byAdmin,
    /** All its memory, for reading after a story. */
    memory: () => {
      const k = app.knowledge(project);
      const show = (title: string, items: ReturnType<typeof k.items>) => (items.length ? [`  ~ ${title}`, ...items.map((i) => `      ${i.kind}${i.key ? ` ${i.key}` : ''}: ${i.text}${i.until ? ` (until ${i.until})` : ''}`)] : []);
      return [
        ...show('project', k.items('project')), ...k.playbooks().flatMap((b) => show(`playbook ${b.name}`, k.items(`playbook:${b.name}`))),
        ...app.interfaces.list(project).flatMap((c) => show(c.name, k.items(`chat:${c.id}`))), ...people.list().flatMap((p) => show(p.name, k.items(`person:${p.id}`))),
        ...show('waiting for a yes', k.waiting()),
      ];
    },
    /** Everything it has learned outside single issues. */
    learned: () => [...app.knowledge(project).items('project'), ...app.knowledge(project).playbooks().flatMap((b) => app.knowledge(project).items(`playbook:${b.name}`))],
    said: (where: 'support' | 'team' | 'lead-dm' = 'support') => chat.sent.filter((s) => place(s.chat) === where).map((s) => names(s.message.text)),
    timesTagged: (who: Actor) => chat.sent.filter((s) => s.chat === 'support' && s.message.tags.some((t) => t.address === cast[who].address)).length,
    issues: () => app.board(project).list().reverse(),
    runs: () => app.engine.runs(project).reverse(),
  };
}
export type World = Awaited<ReturnType<typeof openWorld>>;
