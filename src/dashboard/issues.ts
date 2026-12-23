// The issue board over HTTP. The board itself checks every change, so nothing is decided here.
import { arr, bool, int, nullable, obj, oneOf, opt, str } from '@earendil-works/pi-schema';
import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import type { App } from '../app.ts';
import type { Issue, IssuePatch } from '../board/index.ts';
import { findIssues, similarIssues } from '../board/find.ts';
import { sameName } from '../shared/names.ts';
import { choices, keyOf, matcher, readFilters } from './filters.ts';
import { body, changeBy, numberIn, Problem, type InProject } from './http.ts';
import { LINKED_BY_TEAM, presenter } from './present.ts';

const text = (maxLength: number) => str({ maxLength });
const WAIT = obj({ kind: oneOf(['detail', 'approval', 'other']), what: text(200), who: opt(nullable(text(200))) });
const PATCH = obj({
  /** The version the page showed. Leave out for changes that can't undo someone else's, such as assigning. */
  version: opt(int()),
  title: opt(text(400)), description: opt(text(20_000)), labels: opt(arr(text(100), { maxItems: 20 })), urgent: opt(bool()),
  assignee: opt(nullable(str())), helpers: opt(arr(str(), { maxItems: 20 })),
  status: opt(oneOf(['new', 'resolved', 'closed'])), closeReason: opt(oneOf(['duplicate', 'withdrawn', 'not_an_issue', 'no_reply'])), duplicateOf: opt(int()), resolution: opt(text(2000)),
  approval: opt(oneOf(['none', 'approved'])),
  details: opt(obj({ set: opt(arr(obj({ label: text(100), value: text(1000), team: opt(bool()), /** Its name until now, when it is being renamed. */ was: opt(str()) }))), remove: opt(arr(str())), confirm: opt(arr(str())) })),
  waiting: opt(obj({ add: opt(arr(WAIT)), end: opt(arr(str())) })),
});
const NEW = obj({
  title: text(400), description: opt(text(20_000)), labels: opt(arr(text(100), { maxItems: 20 })), urgent: opt(bool()), assignee: opt(str()), waiting: opt(arr(WAIT)),
  /** A person or contact by ID, or just a name. Without it, whoever is signed in. */
  reporter: opt(obj({ id: nullable(str()), name: text(100) })),
});
const MAX_FILE = 20 * 1024 * 1024;
/** What a browser can show without running anything in it. Everything else is downloaded. */
const SHOWN = /^(image\/(png|jpeg|gif|webp)|application\/pdf|audio\/[\w.+-]+)$/;
const isOpen = (issue: Issue) => issue.status === 'new' || issue.status === 'in_progress';
const WEEK = 7 * 86_400_000;

export function issueRoutes(app: App) {
  const at = (c: { var: InProject['Variables'] }) => {
    const { project, me } = c.var;
    return { board: app.board(project.id), people: app.projects.people(project.id), show: presenter(app, project), change: changeBy(me), project: project.id, me };
  };

  return new Hono<InProject>()
    .get('/board', (c) => {
      const { board, show, me } = at(c);
      const matches = matcher(readFilters(c.req.queries()), show);
      const all = board.list().filter(matches);
      const open = all.filter(isOpen);
      /** Those of this week, or as many of the latest as were asked for. */
      const finished = (status: 'resolved' | 'closed') => {
        const list = all.filter((i) => i.status === status).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        const since = new Date(app.clock.now().getTime() - WEEK).toISOString();
        const week = list.filter((i) => i.updatedAt >= since).length;
        return { total: list.length, week, issues: show.cards(list.slice(0, Math.max(week, Math.min(1000, Number(c.req.query(status)) || 0)))) };
      };
      return c.json({
        open: show.cards(open), resolved: finished('resolved'), closed: finished('closed'),
        counts: { open: open.length, mine: open.filter((i) => i.assignee === me.id || i.helpers.includes(me.id)).length, waiting: open.filter((i) => i.waiting.length > 0).length },
      });
    })
    .get('/choices', (c) => {
      const { board, show, project } = at(c);
      return c.json({ labels: board.labels(), detailLabels: board.detailLabels(), ...choices(board.list(), show, app.interfaces.list(project)) });
    })
    /** Everyone who can be given an issue. The reason comes from finished issues with one of these labels, never from the AI. */
    .get('/assignable', (c) => {
      const { board, people } = at(c);
      const labels = c.req.queries('label') ?? [];
      const all = board.list();
      const count = (test: (issue: Issue) => boolean) => { const found = new Map<string, number>(); for (const i of all) if (i.assignee && test(i)) found.set(i.assignee, (found.get(i.assignee) ?? 0) + 1); return found; };
      const has = count(isOpen);
      const fixed = labels.length ? count((i) => i.status === 'resolved' && i.labels.some((l) => labels.some((wanted) => sameName(l, wanted)))) : new Map<string, number>();
      return c.json(people.list().filter((p) => p.team).map((p) => ({ id: p.id, name: p.name, open: has.get(p.id) ?? 0, fixed: fixed.get(p.id) ?? 0 })));
    })
    .get('/reporters', (c) => {
      const { people, show, project } = at(c);
      const met = app.interfaces.contacts(project).map((contact) => show.who(contact.id, contact.name));
      const everyone = [...people.list().map((p) => ({ id: p.id as string | null, name: p.name })), ...met];
      return c.json([...new Map(everyone.map((w) => [w.id, w])).values()]);
    })
    .get('/find', (c) => {
      const { board, show, project } = at(c);
      const words = (c.req.query('text') ?? '').trim().slice(0, 200);
      const found = words ? findIssues(board, app.knowledge(project), words, 8) : [];
      const has = (value: string) => value.toLowerCase().includes(words.toLowerCase());
      /** Why it was found, when the title doesn't show that. */
      const why = (i: Issue) => {
        const detail = i.details.find((d) => has(d.value));
        const reporter = show.who(i.submitter.id, i.submitter.name).name;
        return has(i.title) ? null : detail ? `${detail.label}: ${detail.value}` : has(reporter) ? `Reported by ${reporter}` : null;
      };
      return c.json(found.map((i) => ({ ...show.link(i.number)!, found: why(i) })));
    })

    .post('/issues', body(NEW), (c) => {
      const { board, change, people, me, show } = at(c);
      const { assignee, reporter, description, ...rest } = c.req.valid('json');
      if (assignee !== undefined && !people.get(assignee)?.team) throw new Problem(400, 'Only someone on the team can be given an issue.');
      if (reporter?.id && show.who(reporter.id).id === null) throw new Problem(400, 'There is no such person in this project.');
      const submitter = reporter ? { id: reporter.id, name: reporter.id ? show.who(reporter.id).name : reporter.name.trim() || 'Someone' } : { id: me.id, name: me.name };
      const issue = board.create({ ...rest, ...(description?.trim() && { description }), submitter }, change);
      if (assignee !== undefined) board.update(issue.number, { assignee }, change);
      return c.json({ number: issue.number });
    })
    .get('/issues/:number', (c) => {
      const { board, show } = at(c);
      const issue = board.get(numberIn(c, 'number'));
      if (!issue) throw new Problem(404, `There is no issue #${c.req.param('number')} in this project.`);
      return c.json(show.full(issue));
    })
    /** Those it may be a duplicate of, or worth linking: by the same person first, then ones that look alike. */
    .get('/issues/:number/near', (c) => {
      const { board, show } = at(c);
      const issue = board.get(numberIn(c, 'number'));
      if (!issue) throw new Problem(404, `There is no issue #${c.req.param('number')} in this project.`);
      const reporter = keyOf(show.who(issue.submitter.id, issue.submitter.name));
      const same = board.list().filter((i) => i.number !== issue.number && keyOf(show.who(i.submitter.id, i.submitter.name)) === reporter).slice(0, 5);
      const links = (list: Issue[]) => list.map((i) => ({ number: i.number, title: i.title, status: i.status }));
      return c.json({ same: links(same), alike: links(similarIssues(board, issue, 6).filter((i) => !same.includes(i) && !same.some((s) => s.number === i.number))) });
    })
    .patch('/issues/:number', body(PATCH), (c) => {
      const { board, change } = at(c);
      const number = numberIn(c, 'number');
      const { version, details, ...rest } = c.req.valid('json');
      const now = board.get(number);
      // Told apart from a refusal, because the page then shows both texts instead of an error.
      if (now && version !== undefined && now.version !== version) throw new Problem(412, 'Somebody changed this while you were writing.');
      const patch: IssuePatch = { ...rest };
      if (details) {
        const before = now?.details ?? [];
        const renamed = (details.set ?? []).flatMap((d) => (d.was !== undefined && !sameName(d.was, d.label) ? [d.was] : []));
        for (const label of renamed) if ((details.set ?? []).some((d) => d.was === label && before.some((b) => sameName(b.label, d.label)))) throw new Problem(400, 'There is already a detail with that name.');
        patch.details = { ...details, remove: [...(details.remove ?? []), ...renamed], set: (details.set ?? []).map(({ was, ...d }) => { const old = before.find((b) => sameName(b.label, was ?? d.label)); return { ...d, ...(old?.value === d.value.trim() && { from: old.from }) }; }) };
      }
      const after = board.update(number, patch, change);
      // Nothing changed when it already was like that, and then there is nothing to take back.
      return c.json({ undo: after.version === now?.version ? null : board.log(number).at(-1)!.id });
    })
    .post('/issues/:number/undo', body(obj({ entry: int() })), (c) => {
      const { board, change } = at(c);
      const { entry } = c.req.valid('json');
      if (!board.log(numberIn(c, 'number')).some((e) => e.id === entry)) throw new Problem(404, 'There is no such change on this issue.');
      board.undo(entry, change);
      return c.json({ ok: true });
    })
    .post('/issues/:number/notes', body(obj({ text: text(5000) })), (c) => {
      const { board, change } = at(c);
      board.addNote(numberIn(c, 'number'), c.req.valid('json').text, change);
      return c.json({ ok: true });
    })
    .post('/issues/:number/files', async (c) => {
      const { board, change, project } = at(c);
      const number = numberIn(c, 'number');
      if (!board.get(number)) throw new Problem(404, `There is no issue #${number} in this project.`);
      if (Number(c.req.header('content-length') ?? 0) > MAX_FILE + 10_000) throw new Problem(413, 'That file is too large. The most is 20 MB.');
      const { file } = await c.req.parseBody();
      if (!(file instanceof File) || file.size === 0) throw new Problem(400, 'Choose a file first.');
      if (file.size > MAX_FILE) throw new Problem(413, 'That file is too large. The most is 20 MB.');
      const saved = await app.interfaces.saveFile(project, { name: file.name.slice(-120), mime: file.type || 'application/octet-stream', data: new Uint8Array(await file.arrayBuffer()) });
      board.addFile(number, saved, change);
      return c.json({ id: saved.id });
    })
    .get('/issues/:number/files/:file', async (c) => {
      const { board, project } = at(c);
      // Only through its issue, so a file from a chat that isn't on the board stays there.
      const known = board.files(numberIn(c, 'number')).find((f) => f.id === c.req.param('file'));
      const found = known && await app.interfaces.readFile(project, known.id);
      if (!found) throw new Problem(404, 'There is no such file.');
      const { name, mime } = found.file;
      const shown = SHOWN.test(mime);
      return c.body(new Uint8Array(found.data), 200, {
        'content-type': shown ? mime : 'application/octet-stream', 'cache-control': 'private, max-age=3600',
        'content-disposition': `${shown ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(name)}`,
      });
    })
    .post('/issues/:number/related', body(obj({ number: int(), linked: bool() })), (c) => {
      const { board, change, project } = at(c);
      const number = numberIn(c, 'number');
      const { number: other, linked } = c.req.valid('json');
      if (!board.get(number) || !board.get(other) || number === other) throw new Problem(400, 'Choose another issue in this project.');
      const knowledge = app.knowledge(project);
      const refs = (from: number, to: number) => knowledge.items(`issue:${from}`).filter((i) => i.kind === 'ref' && i.key === `#${to}`).map((i) => i.id);
      const sides = [[number, other], [other, number]] as const;
      const known = sides.some(([from, to]) => refs(from, to).length > 0);
      if (known === linked) return c.json({ ok: true });
      if (linked) knowledge.remember(`issue:${number}`, { add: [{ kind: 'ref', key: `#${other}`, text: LINKED_BY_TEAM }] }, change);
      else for (const [from, to] of sides) { const close = refs(from, to); if (close.length) knowledge.remember(`issue:${from}`, { close }, change); }
      board.record(number, { action: 'link', after: { number: other, linked } }, change);
      return c.json({ ok: true });
    })

    /** Says which issue changed, so open pages ask for it again. It carries no content of its own. */
    .get('/changes', (c) => streamSSE(c, async (stream) => {
      const { board } = at(c);
      const waiting: number[] = [];
      let wake = () => {};
      const stop = board.on(({ issue }) => { waiting.push(issue.number); wake(); });
      let gone = false;
      const end = () => { gone = true; stop(); wake(); };
      stream.onAbort(end);
      app.closing.addEventListener('abort', end, { once: true });
      await stream.writeSSE({ event: 'hello', data: '' });
      while (!gone) {
        const changed = [...new Set(waiting.splice(0))];
        if (changed.length) { await stream.writeSSE({ event: 'issues', data: JSON.stringify(changed) }); continue; }
        await new Promise<void>((done) => { const timer = setTimeout(() => { void stream.writeSSE({ event: 'still', data: '' }); done(); }, 25_000); wake = () => { clearTimeout(timer); done(); }; });
      }
    }));
}
