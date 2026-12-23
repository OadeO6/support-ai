import type { People } from '../projects/api.ts';
import { Refused, wordOf, type Change } from '../shared/change.ts';
import type { Db, ModuleSchema } from '../shared/db.ts';
import { forPeople, sameName, slugOf } from '../shared/names.ts';
import { realClock, type Clock } from '../shared/time.ts';
import type { Board, BoardEvent, Detail, Issue, IssueFile, IssuePatch, LogEntry, NewDetail, NewIssue, NewWait, Note, Wait } from './api.ts';
import { fieldsOf, findDetail, findWaits, putBack, rewritten, ticked, waitKey, waitName } from './parts.ts';

export type * from './api.ts';
export { findWaits, waitKey, waitName } from './parts.ts';
export { readable } from './written.ts';

export const boardSchema: ModuleSchema = {
  module: 'board',
  steps: [`
    CREATE TABLE board_issues (
      project TEXT NOT NULL, number INTEGER NOT NULL,
      title TEXT NOT NULL, type TEXT NOT NULL,
      submitterId TEXT, submitterName TEXT NOT NULL, affected TEXT NOT NULL,
      status TEXT NOT NULL, closeReason TEXT, duplicateOf INTEGER,
      assignee TEXT, helpers TEXT NOT NULL, approval TEXT NOT NULL, waitingFor TEXT,
      urgent INTEGER NOT NULL, resolution TEXT, interfaceId TEXT, source TEXT,
      onceKey TEXT, version INTEGER NOT NULL, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL,
      PRIMARY KEY (project, number), UNIQUE (project, onceKey)
    );
    CREATE TABLE board_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT, batch INTEGER, project TEXT NOT NULL, issue INTEGER NOT NULL,
      at TEXT NOT NULL, change TEXT NOT NULL, action TEXT NOT NULL, field TEXT, before TEXT, after TEXT,
      FOREIGN KEY (project, issue) REFERENCES board_issues (project, number)
    );
    CREATE INDEX board_log_issue ON board_log (project, issue, id);
    CREATE TRIGGER board_log_kept BEFORE DELETE ON board_log BEGIN SELECT RAISE(ABORT, 'log entries are never deleted'); END;
    CREATE TRIGGER board_log_fixed BEFORE UPDATE ON board_log BEGIN SELECT RAISE(ABORT, 'log entries are never edited'); END;
    CREATE TABLE board_notes (
      id INTEGER PRIMARY KEY, project TEXT NOT NULL, issue INTEGER NOT NULL, by TEXT NOT NULL, text TEXT NOT NULL, at TEXT NOT NULL,
      FOREIGN KEY (project, issue) REFERENCES board_issues (project, number)
    );
    CREATE TABLE board_files (
      id TEXT NOT NULL, project TEXT NOT NULL, issue INTEGER NOT NULL, name TEXT NOT NULL, mime TEXT NOT NULL, at TEXT NOT NULL,
      PRIMARY KEY (project, issue, id),
      FOREIGN KEY (project, issue) REFERENCES board_issues (project, number)
    );
  `, `
    ALTER TABLE board_issues ADD COLUMN description TEXT NOT NULL DEFAULT '[]';
    ALTER TABLE board_issues ADD COLUMN labels TEXT NOT NULL DEFAULT '[]';
    ALTER TABLE board_issues ADD COLUMN details TEXT NOT NULL DEFAULT '[]';
    ALTER TABLE board_issues ADD COLUMN waiting TEXT NOT NULL DEFAULT '[]';
    ALTER TABLE board_issues ADD COLUMN approvedBy TEXT;
    UPDATE board_issues SET labels = json_array(type),
      description = (SELECT json_group_array(json_object('text', '- [' || CASE WHEN json_extract(value, '$.sorted') THEN 'x' ELSE ' ' END || '] ' || json_extract(value, '$.name'), 'by', NULL)) FROM json_each(affected)),
      waiting = CASE WHEN waitingFor IS NOT NULL AND approval = 'needed' THEN json_array(json_object('kind', 'detail', 'what', waitingFor, 'who', NULL, 'since', updatedAt), json_object('kind', 'approval', 'what', 'Approval', 'who', NULL, 'since', updatedAt))
        WHEN waitingFor IS NOT NULL THEN json_array(json_object('kind', 'detail', 'what', waitingFor, 'who', NULL, 'since', updatedAt))
        WHEN approval = 'needed' THEN json_array(json_object('kind', 'approval', 'what', 'Approval', 'who', NULL, 'since', updatedAt)) ELSE '[]' END,
      approvedBy = CASE WHEN approval = 'approved' THEN 'team' END;
    ALTER TABLE board_issues DROP COLUMN type;
    ALTER TABLE board_issues DROP COLUMN affected;
    ALTER TABLE board_issues DROP COLUMN approval;
    ALTER TABLE board_issues DROP COLUMN waitingFor;
    ALTER TABLE board_files ADD COLUMN summary TEXT;
    ALTER TABLE board_files ADD COLUMN summaryBy TEXT;
  `],
};

type Row = Record<string, unknown>;
/** Fields whose new value simply replaces the old one. */
const SIMPLE = ['title', 'submitter', 'status', 'closeReason', 'duplicateOf', 'assignee', 'helpers', 'urgent', 'resolution'] as const;
/** The order they are logged in. */
const ORDER = ['title', 'description', 'labels', 'submitter', 'status', 'closeReason', 'duplicateOf', 'assignee', 'helpers', 'approvedBy', 'urgent', 'resolution'];
const MAX = { title: 200, label: 40, labels: 8, value: 500, description: 6000, what: 200 };
const approvalOf = ({ waiting, approvedBy }: Pick<Issue, 'waiting' | 'approvedBy'>) => (waiting.some((w) => w.kind === 'approval') ? 'needed' : approvedBy ? 'approved' : 'none');
const open = (status: Issue['status']) => status === 'new' || status === 'in_progress';
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function openBoard(db: Db, project: string, people: People, clock: Clock = realClock): Board {
  const listeners = new Set<(event: BoardEvent) => void>();
  const now = () => clock.now().toISOString();

  const announce = (event: BoardEvent) => {
    for (const listener of listeners) {
      // The change is already saved, so one listener's failure must not look like a failed change.
      try { listener(event); } catch (error) { console.error('board listener failed', error); }
    }
  };
  const isTeam = (change: Change) => {
    const person = wordOf(change);
    return person !== undefined && people.get(person)?.team === true;
  };
  /** `asks` in the log holds the key of each wait that a message of the bot's asked for. */
  const asked = (issue: number, wait: Pick<Wait, 'kind' | 'what' | 'who' | 'since'>) => {
    const { asked, lastAsked } = db.prepare(`SELECT COUNT(*) AS asked, MAX(at) AS lastAsked FROM board_log, json_each(after, '$.asks') AS ask
      WHERE project = ? AND issue = ? AND action = 'said' AND at >= ? AND ask.value = ?`).get(project, issue, wait.since, waitKey(wait)) as { asked: number; lastAsked: string | null };
    return { asked, lastAsked };
  };
  const toIssue = (row: Row): Issue => {
    const { project: _p, onceKey: _k, submitterId, submitterName, ...rest } = row;
    const waiting = (JSON.parse(row.waiting as string) as Omit<Wait, 'asked' | 'lastAsked'>[]).map((w) => ({ ...w, ...asked(row.number as number, w) }));
    return {
      ...rest,
      submitter: { id: submitterId, name: submitterName },
      description: JSON.parse(row.description as string), labels: JSON.parse(row.labels as string), details: JSON.parse(row.details as string), waiting,
      helpers: JSON.parse(row.helpers as string),
      approval: approvalOf({ waiting, approvedBy: row.approvedBy as string | null }),
      urgent: row.urgent === 1,
    } as Issue;
  };
  const find = (number: number): Issue | undefined => {
    const row = db.prepare('SELECT * FROM board_issues WHERE project = ? AND number = ?').get(project, number) as Row | undefined;
    return row && toIssue(row);
  };
  const must = (number: number): Issue => {
    const issue = find(number);
    if (!issue) throw new Refused(`There is no issue #${number} in this project.`);
    return issue;
  };

  type Entry = { action: string; field?: string; before?: unknown; after?: unknown };
  /** Everything saved with the same `batch` is one change. Returns it, so a second issue can be part of the same change. */
  const write = (issue: number, entries: Entry[], change: Change, batch?: number): number => {
    const next = batch ?? (db.prepare('SELECT COALESCE(MAX(id), 0) + 1 AS id FROM board_log').get() as { id: number }).id;
    const insert = db.prepare('INSERT INTO board_log (batch, project, issue, at, change, action, field, before, after) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    const at = now();
    for (const e of entries) {
      insert.run(next, project, issue, at, JSON.stringify(change), e.action, e.field ?? null,
        JSON.stringify(e.before ?? null), JSON.stringify(e.after ?? null));
    }
    return next;
  };
  const COLUMNS = ['title', 'description', 'labels', 'submitterId', 'submitterName', 'details', 'waiting', 'status', 'closeReason', 'duplicateOf', 'assignee', 'helpers', 'approvedBy', 'urgent', 'resolution', 'version', 'updatedAt'];
  const params = (issue: Issue) => ({
    project, number: issue.number, title: issue.title, description: JSON.stringify(issue.description), labels: JSON.stringify(issue.labels),
    submitterId: issue.submitter.id, submitterName: issue.submitter.name, details: JSON.stringify(issue.details),
    waiting: JSON.stringify(issue.waiting.map(({ asked: _a, lastAsked: _l, ...w }) => w)),
    status: issue.status, closeReason: issue.closeReason, duplicateOf: issue.duplicateOf, assignee: issue.assignee,
    helpers: JSON.stringify(issue.helpers), approvedBy: issue.approvedBy, urgent: issue.urgent ? 1 : 0,
    resolution: issue.resolution, interfaceId: issue.interfaceId, source: issue.source,
    version: issue.version, createdAt: issue.createdAt, updatedAt: issue.updatedAt,
  });
  const save = (issue: Issue) => { db.prepare(`UPDATE board_issues SET ${COLUMNS.map((c) => `${c} = @${c}`).join(', ')} WHERE project = @project AND number = @number`).run(params(issue)); };

  const counted = (lists: string[][]) => {
    const found = new Map<string, { label: string; issues: number }>();
    for (const list of lists) for (const label of list) { const known = found.get(slugOf(label)); if (known) known.issues++; else found.set(slugOf(label), { label, issues: 1 }); }
    return [...found.values()].sort((a, b) => b.issues - a.issues);
  };
  // The oldest spelling is the project's own, so newer ones follow it.
  const everyIssue = () => (db.prepare('SELECT labels, details, waiting FROM board_issues WHERE project = ? ORDER BY number').all(project) as Record<string, string>[]).map((row) => ({ labels: JSON.parse(row.labels!) as string[], details: JSON.parse(row.details!) as Detail[], waiting: JSON.parse(row.waiting!) as Wait[] }));
  const labelsInUse = () => counted(everyIssue().map((i) => i.labels));
  /** Those still missing count too, so a detail gets the name it was asked for by. */
  const detailLabelsInUse = () => counted(everyIssue().map((i) => [...i.details.map((d) => d.label), ...i.waiting.flatMap((w) => (w.kind === 'detail' ? [w.what] : []))]));
  type InUse = { labels: () => { label: string }[]; details: () => { label: string }[] };
  /** Read at most once for each change, however many labels it has. */
  const inUse = (): InUse => {
    let labels: { label: string }[] | undefined; let details: { label: string }[] | undefined;
    return { labels: () => (labels ??= labelsInUse()), details: () => (details ??= detailLabelsInUse()) };
  };
  const spelled = (name: string, known: () => { label: string }[], most: number) => {
    const label = forPeople(name);
    if (!label || !slugOf(label)) throw new Refused('A label needs at least one word.');
    if (label.length > most) throw new Refused(`"${label.slice(0, 50)}…" is too long for a label. Use one to four words.`);
    return known().find((k) => sameName(k.label, label))?.label ?? label;
  };
  const nameOf = (person: string) => people.get(person)?.name ?? 'Someone on the team';

  const checkMember = (id: string) => {
    if (!people.get(id)?.team) throw new Refused(`${people.get(id)?.name ?? id} is not a team member, so they can't be given an issue.`);
  };

  const writer = (change: Change) => (change.actor.kind === 'person' ? change.actor.personId : null);

  const setDetails = (issue: Issue, list: NewDetail[], change: Change, known: InUse) => {
    for (const { label: given, value: raw, from, team, was } of list) {
      const old = findDetail(issue, was ?? given);
      if (was !== undefined && !old) throw new Refused(`There is no detail "${was}" any more.`);
      if (was !== undefined && ![undefined, old].includes(findDetail(issue, given))) throw new Refused('There is already a detail with that name.');
      const label = old && was === undefined ? old.label : spelled(given, was !== undefined && sameName(was, given) ? () => [] : known.details, MAX.label);
      const value = (raw ?? old?.value ?? '').trim();
      if (!value) throw new Refused(`"${label}" has no value. If it is still missing, note it as needed.`);
      if (value.length > MAX.value) throw new Refused(`"${label}" is too long for a detail. Put it in the description.`);
      const settledBy = old && (old.confirmedBy ?? old.by);
      if (settledBy && !isTeam(change)) {
        if (old.value !== value) throw new Refused(`${nameOf(settledBy)} ${old.confirmedBy ? 'confirmed' : 'set'} "${label}" as "${old.value}". If it may be wrong, ask the team.`);
        if (old.team && team === false) throw new Refused(`"${label}" is only for the team. Only they can change that.`);
      }
      const detail: Detail = old?.value === value ? { ...old, label, team: team ?? old.team } : { label, value, from: from ?? null, by: writer(change), team: team ?? old?.team ?? false, confirmedBy: null, at: now() };
      issue.details = old ? issue.details.map((d) => (d === old ? detail : d)) : [...issue.details, detail];
      issue.waiting = issue.waiting.filter((w) => !(w.kind === 'detail' && sameName(w.what, label)));
    }
  };
  const addWaits = (issue: Issue, list: NewWait[], known: InUse) => {
    for (const { kind: named, what: given, who: from } of list) {
      // Whatever it is called for, an approval is the one thing only the team can clear.
      const kind = sameName(given, 'Approval') ? 'approval' : named;
      const what = kind === 'detail' ? spelled(given, known.details, MAX.label) : given.trim();
      if (!what || what.length > MAX.what) throw new Refused('Say in a few words what is awaited.');
      if (kind === 'detail' && findDetail(issue, what)) throw new Refused(`"${what}" is already known: "${findDetail(issue, what)!.value}". If that is wrong, remove it first.`);
      const wait: Wait = { kind, what, who: from ?? null, since: now(), asked: 0, lastAsked: null };
      // Said again, perhaps with who it depends on, which wasn't known before.
      const old = issue.waiting.find((w) => waitKey(w) === waitKey(wait)) ?? issue.waiting.find((w) => w.kind === kind && sameName(w.what, what) && (w.who === null || wait.who === null));
      if (old) { if (wait.who !== null && wait.who !== old.who) issue.waiting = issue.waiting.map((w) => (w === old ? { ...w, who: wait.who } : w)); continue; }
      issue.waiting = [...issue.waiting, wait];
    }
  };
  /** The one wait meant by these words. Undefined when this same change has ended it already. */
  const oneWait = (before: Issue, after: Issue, words: string): Wait | undefined => {
    const found = findWaits(after.waiting, words);
    if (found.length > 1) throw new Refused(`Several are awaited in those words: ${found.map((w) => `"${waitName(w)}"`).join(' and ')}. Say which.`);
    if (found.length === 0 && findWaits(before.waiting, words).length === 0) throw new Refused(`#${before.number} isn't waiting for "${words}".`);
    return found[0];
  };

  /** Applies the board's rules and returns the issue as it should become. */
  const decide = (before: Issue, patch: IssuePatch, change: Change): Issue => {
    const after: Issue = { ...before };
    const known = inUse();
    for (const field of SIMPLE) if (patch[field] !== undefined) Object.assign(after, { [field]: patch[field] });

    after.title = after.title.trim();
    if (!after.title) throw new Refused('An issue needs a title.');
    if (after.title.length > MAX.title) throw new Refused('Keep the title to a few words, and put the rest in the description.');
    if (patch.description !== undefined) {
      if (patch.description.length > MAX.description) throw new Refused('The description is too long. Say what the problem is, and leave the rest to the details and messages.');
      after.description = rewritten(before.description, patch.description, writer(change), nameOf);
    }
    for (const { line, done } of patch.ticks ?? []) after.description = ticked(after.description, line, done);
    if (patch.labels !== undefined) {
      after.labels = patch.labels.map((l) => spelled(l, known.labels, MAX.label)).filter((l, i, all) => all.findIndex((other) => sameName(l, other)) === i);
      if (after.labels.length > MAX.labels) throw new Refused(`At most ${MAX.labels} labels, so they still mean something.`);
    }
    for (const label of patch.details?.remove ?? []) {
      const old = findDetail(after, label);
      if (!old) throw new Refused(`#${before.number} has no detail "${label}".`);
      if ((old.by ?? old.confirmedBy) !== null && !isTeam(change)) throw new Refused(`${nameOf((old.by ?? old.confirmedBy)!)} ${old.by ? 'added' : 'confirmed'} "${old.label}". Only the team can remove it.`);
      after.details = after.details.filter((d) => d !== old);
    }
    setDetails(after, patch.details?.set ?? [], change, known);
    for (const label of patch.details?.confirm ?? []) {
      const old = findDetail(after, label);
      if (!old) throw new Refused(`#${before.number} has no detail "${label}".`);
      if (!isTeam(change)) throw new Refused('Only a team member can confirm a detail.');
      after.details = after.details.map((d) => (d === old ? { ...d, confirmedBy: wordOf(change)! } : d));
    }
    for (const words of patch.waiting?.end ?? []) { const old = oneWait(before, after, words); after.waiting = after.waiting.filter((w) => w !== old); }
    for (const words of patch.waiting?.approved ?? []) {
      const old = oneWait(before, after, words);
      if (old && old.kind !== 'approval') throw new Refused(`"${words}" is not an approval.`);
      after.waiting = after.waiting.filter((w) => w !== old);
      after.approvedBy = wordOf(change) ?? null;
    }
    addWaits(after, patch.waiting?.add ?? [], known);
    if (patch.approval === 'needed' && !after.waiting.some((w) => w.kind === 'approval')) addWaits(after, [{ kind: 'approval', what: 'Approval' }], known);
    if (patch.approval === 'approved' || patch.approval === 'none') {
      after.waiting = after.waiting.filter((w) => w.kind !== 'approval');
      after.approvedBy = patch.approval === 'approved' ? wordOf(change) ?? null : null;
    }
    // A new request for approval says nothing about the one that was given.
    if (after.waiting.some((w) => w.kind === 'approval' && !before.waiting.some((b) => b.kind === 'approval' && sameName(b.what, w.what)))) after.approvedBy = null;

    if (open(after.status)) {
      after.status = after.assignee ? 'in_progress' : 'new';
      if (!open(before.status)) Object.assign(after, { closeReason: null, duplicateOf: null, resolution: null });
      else if (after.closeReason || after.duplicateOf) throw new Refused('A close reason or duplicate only goes with status "closed".');
    } else {
      if (!open(before.status) && !same(after.assignee, before.assignee)) throw new Refused(`#${before.number} is ${before.status}. Reopen it before assigning it.`);
      after.waiting = [];
      if (after.status === 'resolved') Object.assign(after, { closeReason: null, duplicateOf: null });
    }
    if (after.status === 'closed') {
      if (!after.closeReason) throw new Refused('Closing needs a reason: duplicate, withdrawn, not_an_issue or no_reply.');
      if ((after.closeReason === 'duplicate') !== (after.duplicateOf !== null)) throw new Refused('A duplicate needs the number of the issue it repeats, and only a duplicate has one.');
      if (after.duplicateOf !== null) {
        const original = must(after.duplicateOf);
        if (original.number === before.number) throw new Refused("An issue can't be a duplicate of itself.");
        if (original.duplicateOf !== null) throw new Refused(`#${original.number} is itself a duplicate of #${original.duplicateOf}. Use that one.`);
      }
    }

    const newMembers = [after.assignee, ...after.helpers].filter((id) => id !== null && id !== before.assignee && !before.helpers.includes(id));
    for (const id of newMembers) checkMember(id as string);

    after.approval = approvalOf(after);
    /** Gone, not just told more exactly who it depends on. */
    const ended = (kind: Wait['kind']) => before.waiting.filter((w) => w.kind === kind).length > after.waiting.filter((w) => w.kind === kind && before.waiting.some((b) => b.kind === kind && sameName(b.what, w.what) && (b.who === w.who || b.who === null))).length;

    const needsTeam =
      !same(after.assignee, before.assignee) || !same(after.helpers, before.helpers) ? 'assign an issue' :
      after.status !== before.status && after.status === 'resolved' ? 'resolve an issue' :
      after.status !== before.status && after.status === 'closed' ? 'close an issue' :
      ended('approval') || (after.approval !== before.approval && (before.approval !== 'none' || after.approval === 'approved')) ? 'clear or approve the approval tag' :
      ended('other') ? 'say that this is no longer awaited' : null;
    if (needsTeam && !isTeam(change)) throw new Refused(`Only a team member can ${needsTeam}. Point to a team member's message that says so, or ask the team.`);
    return after;
  };

  const announceChange = (before: Issue, after: Issue, fields: string[], change: Change) => {
    announce({ type: 'issue.changed', issue: after, before, fields, change });
    if (before.status !== after.status) {
      if (after.status === 'resolved') announce({ type: 'issue.resolved', issue: after, change });
      else if (after.status === 'closed') announce({ type: 'issue.closed', issue: after, change });
      else if (!open(before.status)) announce({ type: 'issue.reopened', issue: after, change });
    }
  };

  type Applied = { before: Issue; after: Issue; fields: string[]; batch: number | undefined };
  const apply = (before: Issue, after: Issue, action: string, change: Change, batch?: number): Applied => {
    const [was, is] = [fieldsOf(before), fieldsOf(after)];
    const place = (field: string) => { const at = ORDER.indexOf(field); return at === -1 ? ORDER.length : at; };
    const fields = [...new Set([...was.keys(), ...is.keys()])].filter((field) => !same(was.get(field) ?? null, is.get(field) ?? null)).sort((a, b) => place(a) - place(b));
    if (fields.length === 0) return { before, after, fields, batch };
    after.version = before.version + 1;
    after.updatedAt = now();
    save(after);
    return { before, after, fields, batch: write(before.number, fields.map((field) => ({ action, field, before: was.get(field), after: is.get(field) })), change, batch) };
  };
  const announceAll = (changes: Applied[], change: Change) => { for (const { before, after, fields } of changes) if (fields.length > 0) announceChange(before, after, fields, change); };

  /** The original learns what only the duplicate knew. Where both know something, its own stays. */
  const handOver = (closed: Issue, change: Change, batch: number | undefined): Applied => {
    const original = must(closed.duplicateOf!);
    const news = closed.details.filter((d) => !findDetail(original, d.label));
    for (const file of board.files(closed.number)) {
      const { changes } = db.prepare('INSERT OR IGNORE INTO board_files (id, project, issue, name, mime, at, summary, summaryBy) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(file.id, project, original.number, file.name, file.mime, file.at, file.summary, file.summaryBy);
      if (changes > 0) write(original.number, [{ action: 'file', after: { id: file.id, name: file.name } }], change);
    }
    return apply(original, { ...original, details: [...original.details, ...news], waiting: original.waiting.filter((w) => !(w.kind === 'detail' && news.some((d) => sameName(d.label, w.what)))) }, 'changed', change, batch);
  };

  /** Rules that hold for any issue, whatever was put back in it. */
  const settle = (issue: Issue): Issue => {
    if (!open(issue.status)) issue.waiting = [];
    else {
      issue.status = issue.assignee ? 'in_progress' : 'new';
      issue.waiting = issue.waiting.filter((w) => !(w.kind === 'detail' && findDetail(issue, w.what)));
    }
    issue.approval = approvalOf(issue);
    return issue;
  };
  const onceKeyOf = (input: NewIssue, change: Change) => (change.source?.startsWith('m') ? `${change.source}|${slugOf(input.labels?.[0] ?? input.title)}|${input.submitter.id ?? input.submitter.name}` : null);
  const openedFrom = (key: string | null) => { const row = key && db.prepare('SELECT * FROM board_issues WHERE project = ? AND onceKey = ?').get(project, key) as Row | undefined; return row ? toIssue(row) : undefined; };

  const board: Board = {
    project,

    create(input: NewIssue, change) {
      const onceKey = input.separate ? null : onceKeyOf(input, change);
      const result = db.transaction(() => {
        const existing = openedFrom(onceKey);
        if (existing) return { issue: existing, created: false };
        const { number } = db.prepare('SELECT COALESCE(MAX(number), 0) + 1 AS number FROM board_issues WHERE project = ?').get(project) as { number: number };
        const at = now();
        const empty: Issue = {
          number, title: input.title, description: [], labels: [], submitter: input.submitter, details: [], waiting: [],
          status: 'new', closeReason: null, duplicateOf: null, assignee: null, helpers: [], approval: 'none', approvedBy: null, urgent: input.urgent ?? false, resolution: null,
          interfaceId: input.interfaceId ?? null, source: change.source ?? null, version: 1, createdAt: at, updatedAt: at,
        };
        const issue = decide(empty, {
          title: input.title, ...(input.description && { description: input.description }), ...(input.labels && { labels: input.labels }),
          details: { set: input.details ?? [] }, waiting: { add: input.waiting ?? [] }, ...(input.approval === 'needed' && { approval: 'needed' as const }),
        }, change);
        const values = { ...params(issue), onceKey };
        const columns = Object.keys(values);
        db.prepare(`INSERT INTO board_issues (${columns.join(', ')}) VALUES (${columns.map((c) => `@${c}`).join(', ')})`).run(values);
        const [was, is] = [fieldsOf(empty), fieldsOf(issue)];
        const parts = [...is].filter(([field, value]) => field !== 'title' && !same(value, was.get(field) ?? null)).map(([field, after]) => ({ action: 'opened', field, after }));
        write(number, [{ action: 'opened', after: issue.title }, ...parts], change);
        return { issue, created: true };
      }).immediate();
      if (result.created) announce({ type: 'issue.created', issue: result.issue, change });
      return result.issue;
    },

    already: (input, change) => openedFrom(onceKeyOf(input, change)),
    get: find,

    list(filter = {}) {
      const where = ['project = @project'];
      const values: Row = { project };
      if (filter.status) {
        if (filter.status.length === 0) return [];
        where.push(`status IN (${filter.status.map((status, i) => { values[`s${i}`] = status; return `@s${i}`; }).join(', ')})`);
      }
      if (filter.assignee === null) where.push('assignee IS NULL');
      else if (filter.assignee !== undefined) { where.push('assignee = @assignee'); values.assignee = filter.assignee; }
      if (filter.submitterId !== undefined) { where.push('submitterId = @submitterId'); values.submitterId = filter.submitterId; }
      const text = filter.text?.trim();
      if (text) {
        // Only what people wrote is searched, not the names of the fields around it.
        const inside = (column: string, ...keys: string[]) => `EXISTS (SELECT 1 FROM json_each(${column}) WHERE ${keys.map((k) => `json_extract(value, '$.${k}') LIKE @text ESCAPE '\\'`).join(' OR ')})`;
        where.push(`(title LIKE @text ESCAPE '\\' OR submitterName LIKE @text ESCAPE '\\' OR resolution LIKE @text ESCAPE '\\' OR number = @asNumber
          OR EXISTS (SELECT 1 FROM json_each(labels) WHERE value LIKE @text ESCAPE '\\' OR value LIKE @spaced ESCAPE '\\')
          OR ${inside('description', 'text')} OR ${inside('details', 'label', 'value')} OR ${inside('waiting', 'what')})`);
        values.spaced = `%${text.replace(/_/g, ' ').replace(/[\\%]/g, '\\$&')}%`;
        values.text = `%${text.replace(/[\\%_]/g, '\\$&')}%`;
        values.asNumber = /^#?\d+$/.test(text) ? Number(text.replace('#', '')) : null;
      }
      return (db.prepare(`SELECT * FROM board_issues WHERE ${where.join(' AND ')} ORDER BY number DESC`).all(values) as Row[]).map(toIssue)
        .filter((issue) => (filter.label === undefined || issue.labels.some((l) => sameName(l, filter.label!))) && (filter.approval === undefined || issue.approval === filter.approval));
    },

    update(number, patch, change, expectedVersion) {
      const changes = db.transaction(() => {
        const before = must(number);
        if (expectedVersion !== undefined && expectedVersion !== before.version) {
          throw new Refused(`#${number} has changed since you read it. Read it again, then decide.`);
        }
        const done = apply(before, decide(before, patch, change), 'changed', change);
        return done.fields.includes('duplicateOf') && done.after.duplicateOf !== null ? [done, handOver(done.after, change, done.batch)] : [done];
      }).immediate();
      announceAll(changes, change);
      return changes[0]!.after;
    },

    addNote(number, text, change) {
      if (!isTeam(change)) throw new Refused('Only a team member can add a note.');
      if (!text.trim()) throw new Refused('The note is empty.');
      const by = wordOf(change) as string;
      const { issue, note } = db.transaction(() => {
        const issue = must(number);
        const at = now();
        const { lastInsertRowid } = db.prepare('INSERT INTO board_notes (project, issue, by, text, at) VALUES (?, ?, ?, ?, ?)').run(project, number, by, text.trim(), at);
        write(number, [{ action: 'note', after: text.trim() }], change);
        return { issue, note: { id: Number(lastInsertRowid), issue: number, by, text: text.trim(), at } satisfies Note };
      }).immediate();
      announce({ type: 'note.added', issue, note, change });
      return note;
    },

    notes: (number) => db.prepare('SELECT id, issue, by, text, at FROM board_notes WHERE project = ? AND issue = ? ORDER BY id').all(project, number) as Note[],

    addFile(number, file, change) {
      const added = db.transaction(() => {
        const issue = must(number);
        const { changes } = db.prepare('INSERT OR IGNORE INTO board_files (id, project, issue, name, mime, at) VALUES (?, ?, ?, ?, ?, ?)').run(file.id, project, number, file.name, file.mime, now());
        if (changes === 0) return undefined;
        write(number, [{ action: 'file', after: { id: file.id, name: file.name } }], change);
        return issue;
      }).immediate();
      if (added) announce({ type: 'file.added', issue: added, change });
    },

    describeFile(number, file, summary, change) {
      db.transaction(() => {
        const old = db.prepare('SELECT summary, summaryBy FROM board_files WHERE project = ? AND issue = ? AND id = ?').get(project, number, file) as Pick<IssueFile, 'summary' | 'summaryBy'> | undefined;
        if (!old) throw new Refused(`#${number} has no file ${file}.`);
        const text = summary.trim().replace(/\s+/g, ' ');
        if (!text || text.length > 160) throw new Refused('Say in one short line what is in the file.');
        if (old.summary === text) return;
        if (old.summaryBy !== null && !isTeam(change)) throw new Refused(`${nameOf(old.summaryBy)} already described that file: "${old.summary}".`);
        db.prepare('UPDATE board_files SET summary = ?, summaryBy = ? WHERE project = ? AND issue = ? AND id = ?').run(text, writer(change), project, number, file);
        write(number, [{ action: 'file', field: file, before: old.summary, after: text }], change);
      }).immediate();
    },
    fileCounts: () => new Map((db.prepare('SELECT issue, COUNT(*) AS files FROM board_files WHERE project = ? GROUP BY issue').all(project) as { issue: number; files: number }[]).map((r) => [r.issue, r.files])),
    duplicatesOf: (number) => (db.prepare('SELECT number FROM board_issues WHERE project = ? AND duplicateOf = ? ORDER BY number').all(project, number) as { number: number }[]).map((r) => r.number),
    labels: labelsInUse,
    detailLabels: detailLabelsInUse,

    hasFile: (id) => db.prepare('SELECT 1 FROM board_files WHERE project = ? AND id = ? LIMIT 1').get(project, id) !== undefined,
    files: (number) => db.prepare('SELECT id, issue, name, mime, at, summary, summaryBy FROM board_files WHERE project = ? AND issue = ? ORDER BY at, id').all(project, number) as IssueFile[],

    log(number) {
      const rows = db.prepare('SELECT * FROM board_log WHERE project = ? AND issue = ? ORDER BY id').all(project, number) as Row[];
      return rows.map(({ project: _p, ...row }) => ({
        ...row, change: JSON.parse(row.change as string), before: JSON.parse(row.before as string), after: JSON.parse(row.after as string),
      }) as unknown as LogEntry);
    },

    record(number, entry, change) {
      db.transaction(() => { must(number); write(number, [entry], change); }).immediate();
    },

    undo(logId, change) {
      if (!isTeam(change)) throw new Refused('Only a team member can undo a change.');
      const changes = db.transaction(() => {
        const entry = db.prepare('SELECT batch, issue FROM board_log WHERE project = ? AND id = ?').get(project, logId) as { batch: number; issue: number } | undefined;
        if (!entry) throw new Refused('There is no such log entry in this project.');
        const putBackIn = (issue: number, strict: boolean, batch?: number): Applied => {
          const entries = board.log(issue).filter((e) => e.batch === entry.batch);
          if (entries.some((e) => !['changed', 'undo'].includes(e.action))) throw new Refused("Only changes to an issue's fields can be undone.");
          const before = must(issue);
          const after: Issue = { ...before };
          for (const e of entries) {
            if (same(fieldsOf(before).get(e.field!) ?? null, e.after)) putBack(after, e.field!, e.before);
            else if (strict) throw new Refused(`"${e.field}" has changed again since then, so this can't be undone. Change it directly instead.`);
          }
          return apply(before, settle(after), 'undo', change, batch);
        };
        const done = putBackIn(entry.issue, true);
        // Closing a duplicate also gave its details to the original. What someone changed there since stays.
        const others = db.prepare('SELECT DISTINCT issue FROM board_log WHERE project = ? AND batch = ? AND issue != ?').all(project, entry.batch, entry.issue) as { issue: number }[];
        return [done, ...others.map(({ issue }) => putBackIn(issue, false, done.batch))];
      }).immediate();
      announceAll(changes, change);
      return changes[0]!.after;
    },

    on(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return board;
}
