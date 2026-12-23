import type { People } from '../projects/api.ts';
import { Refused, wordOf, type Change } from '../shared/change.ts';
import type { Db, ModuleSchema } from '../shared/db.ts';
import { forPeople, sameName, slugOf } from '../shared/names.ts';
import { realClock, type Clock } from '../shared/time.ts';
import type { Board, BoardEvent, Detail, Issue, IssueFile, IssuePatch, LogEntry, NewDetail, NewIssue, NewWait, Note, Wait } from './api.ts';
import { fieldsOf, findDetail, findWait, putBack, rewritten } from './parts.ts';

export type * from './api.ts';
export { readable } from './parts.ts';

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
  /** `asks` in the log says what kind of thing a message of the bot's asked for. */
  const asked = (issue: number, wait: Pick<Wait, 'kind' | 'since'>) => {
    const { asked, lastAsked } = db.prepare("SELECT COUNT(*) AS asked, MAX(at) AS lastAsked FROM board_log WHERE project = ? AND issue = ? AND action = 'said' AND at >= ? AND json_extract(after, '$.asks') = ?").get(project, issue, wait.since, wait.kind) as { asked: number; lastAsked: string | null };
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
  const write = (issue: number, entries: Entry[], change: Change) => {
    const next = db.prepare('SELECT COALESCE(MAX(id), 0) + 1 AS id FROM board_log').get() as { id: number };
    const insert = db.prepare('INSERT INTO board_log (batch, project, issue, at, change, action, field, before, after) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    const at = now();
    for (const e of entries) {
      insert.run(next.id, project, issue, at, JSON.stringify(change), e.action, e.field ?? null,
        JSON.stringify(e.before ?? null), JSON.stringify(e.after ?? null));
    }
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
  const spelled = (name: string, inUse: () => { label: string }[], most: number) => {
    const label = forPeople(name);
    if (!label || !slugOf(label)) throw new Refused('A label needs at least one word.');
    if (label.length > most) throw new Refused(`"${label.slice(0, 50)}…" is too long for a label. Use one to four words.`);
    return inUse().find((known) => sameName(known.label, label))?.label ?? label;
  };
  const nameOf = (person: string) => people.get(person)?.name ?? 'Someone on the team';

  const checkMember = (id: string) => {
    if (!people.get(id)?.team) throw new Refused(`${people.get(id)?.name ?? id} is not a team member, so they can't be given an issue.`);
  };

  const writer = (change: Change) => (change.actor.kind === 'person' ? change.actor.personId : null);

  const setDetails = (issue: Issue, list: NewDetail[], change: Change) => {
    for (const { label: given, value: raw, from, team } of list) {
      const old = findDetail(issue, given);
      const label = old?.label ?? spelled(given, detailLabelsInUse, MAX.label);
      const value = raw.trim();
      if (!value) throw new Refused(`"${label}" has no value. If it is still missing, note it as needed.`);
      if (value.length > MAX.value) throw new Refused(`"${label}" is too long for a detail. Put it in the description.`);
      if (old && old.by !== null && writer(change) === null && !isTeam(change) && old.value !== value) throw new Refused(`${nameOf(old.by)} set "${label}" to "${old.value}". If it may be wrong, ask the team.`);
      const detail: Detail = old?.value === value ? { ...old, team: team ?? old.team } : { label, value, from: from ?? null, by: writer(change), team: team ?? old?.team ?? false, confirmedBy: null, at: now() };
      issue.details = old ? issue.details.map((d) => (d === old ? detail : d)) : [...issue.details, detail];
      issue.waiting = issue.waiting.filter((w) => !(w.kind === 'detail' && sameName(w.what, label)));
    }
  };
  const addWaits = (issue: Issue, list: NewWait[]) => {
    for (const { kind, what: given, who } of list) {
      const what = kind === 'detail' ? spelled(given, detailLabelsInUse, MAX.label) : given.trim();
      if (!what || what.length > MAX.what) throw new Refused('Say in a few words what is awaited.');
      if (kind === 'detail' && findDetail(issue, what)) throw new Refused(`"${what}" is already known: "${findDetail(issue, what)!.value}". If that is wrong, remove it first.`);
      const old = findWait(issue, what);
      if (old) { if (who !== undefined && who !== old.who) issue.waiting = issue.waiting.map((w) => (w === old ? { ...w, who } : w)); continue; }
      issue.waiting = [...issue.waiting, { kind, what, who: who ?? null, since: now(), asked: 0, lastAsked: null }];
    }
  };

  /** Applies the board's rules and returns the issue as it should become. */
  const decide = (before: Issue, patch: IssuePatch, change: Change): Issue => {
    const after: Issue = { ...before };
    for (const field of SIMPLE) if (patch[field] !== undefined) Object.assign(after, { [field]: patch[field] });

    after.title = after.title.trim();
    if (!after.title) throw new Refused('An issue needs a title.');
    if (after.title.length > MAX.title) throw new Refused('Keep the title to a few words, and put the rest in the description.');
    if (patch.description !== undefined) {
      if (patch.description.length > MAX.description) throw new Refused('The description is too long. Say what the problem is, and leave the rest to the details and messages.');
      after.description = rewritten(before.description, patch.description, writer(change), nameOf);
    }
    if (patch.labels !== undefined) {
      after.labels = patch.labels.map((l) => spelled(l, labelsInUse, MAX.label)).filter((l, i, all) => all.findIndex((other) => sameName(l, other)) === i);
      if (after.labels.length > MAX.labels) throw new Refused(`At most ${MAX.labels} labels, so they still mean something.`);
    }
    for (const label of patch.details?.remove ?? []) {
      const old = findDetail(after, label);
      if (!old) throw new Refused(`#${before.number} has no detail "${label}".`);
      if (old.by !== null && writer(change) === null && !isTeam(change)) throw new Refused(`${nameOf(old.by)} added "${old.label}". Only the team can remove it.`);
      after.details = after.details.filter((d) => d !== old);
    }
    setDetails(after, patch.details?.set ?? [], change);
    for (const label of patch.details?.confirm ?? []) {
      const old = findDetail(after, label);
      if (!old) throw new Refused(`#${before.number} has no detail "${label}".`);
      if (!isTeam(change)) throw new Refused('Only a team member can confirm a detail.');
      after.details = after.details.map((d) => (d === old ? { ...d, confirmedBy: wordOf(change)! } : d));
    }
    for (const what of patch.waiting?.end ?? []) {
      const old = findWait(after, what);
      if (!old) throw new Refused(`#${before.number} isn't waiting for "${what}".`);
      after.waiting = after.waiting.filter((w) => w !== old);
    }
    addWaits(after, patch.waiting?.add ?? []);
    if (patch.approval === 'needed' && !after.waiting.some((w) => w.kind === 'approval')) addWaits(after, [{ kind: 'approval', what: 'Approval' }]);
    if (patch.approval === 'approved' || patch.approval === 'none') {
      after.waiting = after.waiting.filter((w) => w.kind !== 'approval');
      after.approvedBy = patch.approval === 'approved' ? wordOf(change) ?? null : null;
    }
    // A new request for approval says nothing about the one that was given.
    if (after.waiting.some((w) => w.kind === 'approval' && !before.waiting.includes(w))) after.approvedBy = null;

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
    const allowed = before.waiting.some((w) => w.kind === 'approval' && !after.waiting.some((x) => x.what === w.what));

    const needsTeam =
      !same(after.assignee, before.assignee) || !same(after.helpers, before.helpers) ? 'assign an issue' :
      after.status !== before.status && after.status === 'resolved' ? 'resolve an issue' :
      after.status !== before.status && after.status === 'closed' ? 'close an issue' :
      allowed || (after.approval !== before.approval && (before.approval !== 'none' || after.approval === 'approved')) ? 'clear or approve the approval tag' : null;
    if (needsTeam && !isTeam(change)) throw new Refused(`Only a team member can ${needsTeam}. Point to a team member's message that says so, or ask the team.`);
    return after;
  };

  const announceChange = (before: Issue, after: Issue, fields: string[], change: Change) => {
    announce({ type: 'issue.changed', issue: after, fields, change });
    if (before.status !== after.status) {
      if (after.status === 'resolved') announce({ type: 'issue.resolved', issue: after, change });
      else if (after.status === 'closed') announce({ type: 'issue.closed', issue: after, change });
      else if (!open(before.status)) announce({ type: 'issue.reopened', issue: after, change });
    }
  };

  const apply = (before: Issue, after: Issue, action: string, change: Change): string[] => {
    const [was, is] = [fieldsOf(before), fieldsOf(after)];
    const place = (field: string) => { const at = ORDER.indexOf(field); return at === -1 ? ORDER.length : at; };
    const fields = [...new Set([...was.keys(), ...is.keys()])].filter((field) => !same(was.get(field) ?? null, is.get(field) ?? null)).sort((a, b) => place(a) - place(b));
    if (fields.length === 0) return fields;
    after.version = before.version + 1;
    after.updatedAt = now();
    save(after);
    write(before.number, fields.map((field) => ({ action, field, before: was.get(field), after: is.get(field) })), change);
    return fields;
  };

  const board: Board = {
    project,

    create(input: NewIssue, change) {
      const onceKey = change.source?.startsWith('m') ? `${change.source}|${slugOf(input.labels?.[0] ?? input.title)}|${input.submitter.id ?? input.submitter.name}` : null;
      const result = db.transaction(() => {
        const existing = onceKey && db.prepare('SELECT * FROM board_issues WHERE project = ? AND onceKey = ?').get(project, onceKey) as Row | undefined;
        if (existing) return { issue: toIssue(existing), created: false };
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
        write(number, [{ action: 'opened', after: issue.title }], change);
        return { issue, created: true };
      }).immediate();
      if (result.created) announce({ type: 'issue.created', issue: result.issue, change });
      return result.issue;
    },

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
      const { before, after, fields } = db.transaction(() => {
        const before = must(number);
        if (expectedVersion !== undefined && expectedVersion !== before.version) {
          throw new Refused(`#${number} has changed since you read it. Read it again, then decide.`);
        }
        const after = decide(before, patch, change);
        return { before, after, fields: apply(before, after, 'changed', change) };
      }).immediate();
      if (fields.length > 0) announceChange(before, after, fields, change);
      return after;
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
      db.transaction(() => {
        must(number);
        const { changes } = db.prepare('INSERT OR IGNORE INTO board_files (id, project, issue, name, mime, at) VALUES (?, ?, ?, ?, ?, ?)').run(file.id, project, number, file.name, file.mime, now());
        if (changes > 0) write(number, [{ action: 'file', after: { id: file.id, name: file.name } }], change);
      }).immediate();
    },

    describeFile(number, file, summary, change) {
      db.transaction(() => {
        const old = db.prepare('SELECT summary, summaryBy FROM board_files WHERE project = ? AND issue = ? AND id = ?').get(project, number, file) as Pick<IssueFile, 'summary' | 'summaryBy'> | undefined;
        if (!old) throw new Refused(`#${number} has no file ${file}.`);
        const text = summary.trim().replace(/\s+/g, ' ');
        if (!text || text.length > 160) throw new Refused('Say in one short line what is in the file.');
        if (old.summary === text) return;
        if (old.summaryBy !== null && writer(change) === null) throw new Refused(`${nameOf(old.summaryBy)} already described that file: "${old.summary}".`);
        db.prepare('UPDATE board_files SET summary = ?, summaryBy = ? WHERE project = ? AND issue = ? AND id = ?').run(text, writer(change), project, number, file);
        write(number, [{ action: 'file', field: file, before: old.summary, after: text }], change);
      }).immediate();
    },
    labels: labelsInUse,
    detailLabels: detailLabelsInUse,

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
      const { before, after, fields } = db.transaction(() => {
        const entry = db.prepare('SELECT batch, issue FROM board_log WHERE project = ? AND id = ?').get(project, logId) as { batch: number; issue: number } | undefined;
        if (!entry) throw new Refused('There is no such log entry in this project.');
        const entries = board.log(entry.issue).filter((e) => e.batch === entry.batch);
        if (entries.some((e) => !['changed', 'undo'].includes(e.action))) throw new Refused("Only changes to an issue's fields can be undone.");
        const before = must(entry.issue);
        const after: Issue = { ...before };
        for (const e of entries) {
          const field = e.field!;
          if (!same(fieldsOf(before).get(field) ?? null, e.after)) throw new Refused(`"${field}" has changed again since then, so this can't be undone. Change it directly instead.`);
          putBack(after, field, e.before);
        }
        after.approval = approvalOf(after);
        return { before, after, fields: apply(before, after, 'undo', change) };
      }).immediate();
      if (fields.length > 0) announceChange(before, after, fields, change);
      return after;
    },

    on(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return board;
}
