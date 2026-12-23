// The admin's conversation with the assistant on the web, and the draft of the instructions they work on there.
import { bool, int, obj, str } from '@earendil-works/pi-schema';
import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';
import type { Run } from '../agent/store.ts';
import type { App } from '../app.ts';
import type { Interface, Message } from '../interfaces/index.ts';
import { docTitle, levelOf, type MemoryItem, type TextChange } from '../knowledge/index.ts';
import type { Project } from '../projects/index.ts';
import { activity } from './activity.ts';
import { lookedAt, told, type Names } from './doing.ts';
import { received, sendFile } from './files.ts';
import { body, changeBy, Problem, type InProject } from './http.ts';
import { presenter, type Card } from './present.ts';

/** Something it changed on the board, with the issue as it is now. */
export type Changed = { issue: Card; did: string; /** What to undo, as long as that is possible. */ entry: number | null };
export type Noted = { id: string; text: string; /** Where it holds, as "in Support group". */ where: string; undone: boolean };
export type Said = {
  id: string; at: string; mine: boolean; text: string; files: { id: string; name: string; mime: string }[];
  /** What it looked at before saying this. */
  looked: string[];
  changed: Changed[];
  noted: Noted[];
  /** Something it may only learn with a yes. */
  asks: { id: string } | null;
  /** The admin's own words that it quotes, and where they are. */
  quotes: { text: string; where: string; /** They say something else by now. */ changed: boolean }[];
  /** This message showed the draft. The last one that did holds the draft as it is now, the others what it was. */
  draft: 'now' | 'before' | null;
  /** What the admin did with the draft that was shown here. */
  decided: { accepted: boolean; changes: number } | null;
};
export type DraftShown = { stamp: string; changes: (TextChange & { title: string })[]; assumed: string[]; clashes: { title: string; hand: string[]; draft: string[] }[] };

const PAGE = 40;
const plainly = (text: string) => text.replace(/^>\s?/gm, '').replace(/[*_`"“”]/g, '').replace(/\s+/g, ' ').trim();
const quotesIn = (text: string) => [...text.matchAll(/(?:^>.*(?:\n|$))+/gm)].map(([block]) => plainly(block));

function conversation(app: App, project: Project) {
  const knowledge = app.knowledge(project.id);
  const board = app.board(project.id);
  const show = presenter(app, project);
  const chats = app.interfaces.list(project.id);
  const nameOf = (slug: string) => chats.find((c) => c.slug === slug)?.name;
  const names: Names = {
    chat: (slug) => nameOf(slug), chatOfMessage: (id) => { const from = app.interfaces.message(project.id, id)?.interfaceId; return chats.find((c) => c.id === from)?.name; },
    file: (id) => app.interfaces.file(project.id, id)?.name, playbook: (name) => knowledge.playbooks().some((p) => p.name === name),
  };
  const where = ({ place }: MemoryItem) => {
    const key = place.slice(place.indexOf(':') + 1);
    switch (levelOf(place)) {
      case 'chat': return `in ${chats.find((c) => c.id === key)?.name ?? 'a removed chat'}`;
      case 'person': return `about ${show.who(key).name}`;
      case 'playbook': return `for “${key.replaceAll('_', ' ')}”`;
      default: return 'in every interface';
    }
  };
  /** Its own changes to the board in one run. The log says what they were, so this is what happened and not what it claims. */
  const changed = (run: Run): Changed[] => {
    const numbers = [...new Set(run.steps.flatMap((s) => (s.refused ? [] : s.made?.issue ?? (s.tool === 'update_issue' ? (s.args as { issue: number }).issue : []))))];
    const words = new Set(run.steps.map((s) => (s.args as { source?: string } | null)?.source));
    return numbers.flatMap((number) => {
      const issue = board.get(number);
      if (!issue) return [];
      const [card] = show.cards([issue]);
      const log = board.log(number).filter((e) => e.change.actor.kind === 'bot' && words.has(e.change.source) && e.at >= run.startedAt && e.at <= run.endedAt);
      const done = activity(log, show.who, card!.reporter, issue.status === 'resolved' || issue.status === 'closed').filter((a) => a.main || a.undo);
      return done.map(({ did, undo, id }) => ({ issue: card!, did, entry: undo ? id : null }));
    });
  };
  const noted = (id: string): Noted[] => { const item = knowledge.item(id); return item && item.state !== 'proposed' ? [{ id, text: item.text, where: where(item), undone: item.state === 'closed' }] : []; };

  return {
    names,
    said(chat: Interface, before: string | undefined): { messages: Said[]; older: boolean } {
      const messages = app.interfaces.history(project.id, chat.id, { limit: PAGE + 1, ...(before && { before }) });
      const older = messages.length > PAGE;
      if (older) messages.shift();
      // Also the older versions, or an answer from last week would lose where its words stood as soon as they change.
      const known = knowledge.everWritten().map((w) => ({ text: plainly(w.text), where: docTitle(w.path, nameOf).replace(': ', ', '), changed: !w.still }));
      /** Each message it sent, with the run that sent it. What came before goes above the first, and what came of it below the last. */
      const sent = new Map<string, { run: Run; first: boolean; last: boolean; drafted: boolean }>();
      for (const run of app.engine.runs(project.id, chat.id, 100)) {
        const sends = run.steps.flatMap((s) => { const id = ['send_message', 'show_draft'].includes(s.tool) && !s.refused ? s.result.match(/^Sent as (m\d+)/)?.[1] : undefined; return id ? [{ id, drafted: s.tool === 'show_draft' }] : []; });
        sends.forEach(({ id, drafted }, i) => sent.set(id, { run, drafted, first: i === 0, last: i === sends.length - 1 }));
      }
      const shown = [...sent].filter(([, by]) => by.drafted).map(([id]) => id).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
      const lastShown = Object.keys(knowledge.draft()?.docs ?? {}).length > 0 ? shown.at(-1) : undefined;
      const decisions = knowledge.decisions();
      /** The first decision after it was shown there, unless a newer draft was shown before that. */
      const decided = (m: Message): Said['decided'] => {
        const next = shown[shown.indexOf(m.id) + 1];
        const until = next && app.interfaces.message(project.id, next)?.at;
        const found = m.id === lastShown ? undefined : decisions.find((d) => d.at >= m.at && (!until || d.at < until));
        return found ? { accepted: found.accepted, changes: found.changes } : null;
      };
      return { older, messages: messages.map((m: Message): Said => {
        const by = sent.get(m.id);
        const items = app.engine.learnedIn(project.id, m.id);
        const waiting = items.find((id) => knowledge.item(id)?.state === 'proposed');
        const learned = by?.last ? by.run.steps.flatMap((s) => (s.refused ? [] : s.made?.learned ?? [])) : items;
        return {
          id: m.id, at: m.at, mine: m.from !== null, text: m.text.replace(/@([pc]\d+)/g, (_, id: string) => show.who(id).name), files: m.files.map(({ id, name, mime }) => ({ id, name, mime })),
          looked: by?.first ? lookedAt(by.run.steps.filter((s) => !s.refused), names) : [], changed: by?.last ? changed(by.run) : [], noted: [...new Set(learned)].flatMap(noted),
          asks: waiting ? { id: waiting } : null, quotes: m.from ? [] : quotesIn(m.text).flatMap((text) => known.find((w) => w.text === text || (text.length > 30 && w.text.includes(text))) ?? []),
          draft: by?.drafted ? (m.id === lastShown ? 'now' : 'before') : null, decided: by?.drafted ? decided(m) : null,
        };
      }) };
    },
    draft(): DraftShown | null {
      const draft = knowledge.draft();
      if (!draft || Object.keys(draft.docs).length === 0) return null;
      const title = (path: string) => docTitle(path, nameOf).replace(': ', ', ');
      return { stamp: draft.stamp, assumed: draft.assumed, changes: knowledge.draftChanges().map((change) => ({ ...change, title: title(change.path) })), clashes: draft.clashes.map(({ path, hand, draft: theirs }) => ({ title: title(path), hand, draft: theirs })) };
    },
  };
}

export function assistantRoutes(app: App) {
  const at = (c: { var: InProject['Variables'] }) => {
    const { project, me } = c.var;
    return { project, me, change: changeBy(me), knowledge: app.knowledge(project.id), chat: app.interfaces.list(project.id).find((i) => i.adapter === 'web')! };
  };
  const adminOnly = createMiddleware<InProject>(async (c, next) => {
    if (!c.var.me.admin) throw new Problem(403, 'Only the admin talks with the assistant here.');
    await next();
  });
  const stamp = str({ description: 'Which draft the page showed' });

  return new Hono<InProject>()
    .use('/assistant/*', adminOnly).use('/assistant', adminOnly).use('/draft/*', adminOnly).use('/draft', adminOnly)
    .get('/assistant', (c) => {
      const { project, chat } = at(c);
      const talk = conversation(app, project);
      const { state, step } = app.engine.work(chat);
      return c.json({ ...talk.said(chat, c.req.query('before')), state, doing: step && told(step, talk.names)[0], live: app.interfaces.live(chat) });
    })
    .get('/assistant/search', (c) => {
      const { project, chat } = at(c);
      const found = app.interfaces.search(project.id, (c.req.query('text') ?? '').slice(0, 200), { limit: 20, interfaceId: chat.id });
      return c.json(found.map((m) => ({ id: m.id, at: m.at, mine: m.from !== null, text: plainly(m.text) })));
    })
    .post('/assistant', async (c) => {
      const { project, me } = at(c);
      const { text, files } = await received(c);
      if (!text && files.length === 0) throw new Problem(400, 'Write something first.');
      if (text.length > 20_000) throw new Problem(413, 'That is too long for one message. Send it as a file instead.');
      await app.web.say(project.id, me.name, text, files.map(({ data, ...file }) => ({ ...file, read: async () => data })));
      return c.json({ ok: true });
    })
    .get('/assistant/files/:file', async (c) => {
      const { project, chat } = at(c);
      const id = c.req.param('file');
      return sendFile(c, app.interfaces.sentWith(project.id, id)?.interfaceId === chat.id ? await app.interfaces.readFile(project.id, id) : undefined);
    })
    /** Takes back something it learned. What that had replaced holds again. */
    .post('/assistant/learned/:item/undo', (c) => {
      const { knowledge, change } = at(c);
      const item = knowledge.item(c.req.param('item'));
      if (item?.state !== 'active') throw new Problem(404, 'That has been changed since.');
      const [older] = knowledge.history(item.id);
      if (older) knowledge.restore(older.id, change); else knowledge.remember(item.place, { close: [item.id] }, change);
      return c.json({ ok: true });
    })
    .post('/assistant/learned/:item/answer', body(obj({ yes: bool() })), (c) => {
      const { knowledge, change } = at(c);
      knowledge.confirm(c.req.param('item'), c.req.valid('json').yes, change);
      return c.json({ ok: true });
    })

    .get('/draft', (c) => c.json({ draft: conversation(app, at(c).project).draft() }))
    .post('/draft/accept', body(obj({ stamp })), (c) => { const { knowledge, change } = at(c); return c.json({ changed: knowledge.acceptDraft(change, c.req.valid('json').stamp) }); })
    .post('/draft/leave-out', body(obj({ stamp, path: str(), index: int() })), (c) => {
      const { knowledge, change } = at(c);
      const { path, index, stamp: seen } = c.req.valid('json');
      knowledge.leaveOut(path, index, change, seen);
      return c.json({ stamp: knowledge.draft()!.stamp });
    })
    /** The change that was just left out goes back in. */
    .post('/draft/put-back', body(obj({ stamp })), (c) => { const { knowledge, change } = at(c); knowledge.putBack(change, c.req.valid('json').stamp); return c.json({ ok: true }); })
    .post('/draft/discard', body(obj({ stamp })), (c) => {
      const { knowledge, change } = at(c);
      if (knowledge.draft()?.stamp !== c.req.valid('json').stamp) throw new Problem(412, 'The draft has changed since this was shown.');
      knowledge.dropDraft(change);
      return c.json({ ok: true });
    });
}
