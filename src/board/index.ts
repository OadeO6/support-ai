import type { People } from '../projects/api.ts';
import { Refused, wordOf, type Change } from '../shared/change.ts';
import type { Db, ModuleSchema } from '../shared/db.ts';
import { realClock, type Clock } from '../shared/time.ts';
import type { Board, BoardEvent, Issue, IssueFile, IssuePatch, LogEntry, NewIssue, Note } from './api.ts';

export type * from './api.ts';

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
  `],
};

type Row = Record<string, unknown>;
type Field = keyof IssuePatch;
const FIELDS: Field[] = ['title', 'type', 'submitter', 'affected', 'status', 'closeReason', 'duplicateOf',
  'assignee', 'helpers', 'approval', 'waitingFor', 'urgent', 'resolution'];
const open = (status: Issue['status']) => status === 'new' || status === 'in_progress';
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function toIssue(row: Row): Issue {
  const { project: _p, onceKey: _k, submitterId, submitterName, ...rest } = row;
  return {
    ...rest,
    submitter: { id: submitterId, name: submitterName },
    affected: JSON.parse(row.affected as string),
    helpers: JSON.parse(row.helpers as string),
    urgent: row.urgent === 1,
  } as Issue;
}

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
  const save = (issue: Issue) => {
    db.prepare(`UPDATE board_issues SET title = @title, type = @type, submitterId = @submitterId, submitterName = @submitterName,
      affected = @affected, status = @status, closeReason = @closeReason, duplicateOf = @duplicateOf, assignee = @assignee,
      helpers = @helpers, approval = @approval, waitingFor = @waitingFor, urgent = @urgent, resolution = @resolution,
      version = @version, updatedAt = @updatedAt WHERE project = @project AND number = @number`).run(params(issue));
  };
  const params = (issue: Issue) => ({
    project, number: issue.number, title: issue.title, type: issue.type,
    submitterId: issue.submitter.id, submitterName: issue.submitter.name, affected: JSON.stringify(issue.affected),
    status: issue.status, closeReason: issue.closeReason, duplicateOf: issue.duplicateOf, assignee: issue.assignee,
    helpers: JSON.stringify(issue.helpers), approval: issue.approval, waitingFor: issue.waitingFor, urgent: issue.urgent ? 1 : 0,
    resolution: issue.resolution, interfaceId: issue.interfaceId, source: issue.source,
    version: issue.version, createdAt: issue.createdAt, updatedAt: issue.updatedAt,
  });

  const checkMember = (id: string) => {
    if (!people.get(id)?.team) throw new Refused(`${people.get(id)?.name ?? id} is not a team member, so they can't be given an issue.`);
  };

  /** Applies the board's rules and returns the issue as it should become. */
  const decide = (before: Issue, patch: IssuePatch, change: Change): Issue => {
    const after: Issue = { ...before };
    for (const field of FIELDS) if (patch[field] !== undefined) Object.assign(after, { [field]: patch[field] });

    if (!after.title.trim() || !after.type.trim()) throw new Refused('An issue needs a title and a type.');

    if (open(after.status)) {
      after.status = after.assignee ? 'in_progress' : 'new';
      if (!open(before.status)) Object.assign(after, { closeReason: null, duplicateOf: null, resolution: null });
      else if (after.closeReason || after.duplicateOf) throw new Refused('A close reason or duplicate only goes with status "closed".');
    } else {
      if (!open(before.status) && !same(after.assignee, before.assignee)) throw new Refused(`#${before.number} is ${before.status}. Reopen it before assigning it.`);
      after.waitingFor = null;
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

    const needsTeam =
      !same(after.assignee, before.assignee) || !same(after.helpers, before.helpers) ? 'assign an issue' :
      after.status !== before.status && after.status === 'resolved' ? 'resolve an issue' :
      after.status !== before.status && after.status === 'closed' ? 'close an issue' :
      after.approval !== before.approval && (before.approval !== 'none' || after.approval === 'approved') ? 'clear or approve the approval tag' : null;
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
    const fields = FIELDS.filter((field) => !same(before[field], after[field]));
    if (fields.length === 0) return fields;
    after.version = before.version + 1;
    after.updatedAt = now();
    save(after);
    write(before.number, fields.map((field) => ({ action, field, before: before[field], after: after[field] })), change);
    return fields;
  };

  const board: Board = {
    project,

    create(input: NewIssue, change) {
      const onceKey = change.source?.startsWith('m') ? `${change.source}|${input.type}|${input.submitter.id ?? input.submitter.name}` : null;
      const result = db.transaction(() => {
        const existing = onceKey && db.prepare('SELECT * FROM board_issues WHERE project = ? AND onceKey = ?').get(project, onceKey) as Row | undefined;
        if (existing) return { issue: toIssue(existing), created: false };
        if (!input.title.trim() || !input.type.trim()) throw new Refused('An issue needs a title and a type.');
        const { number } = db.prepare('SELECT COALESCE(MAX(number), 0) + 1 AS number FROM board_issues WHERE project = ?').get(project) as { number: number };
        const at = now();
        const issue: Issue = {
          number, title: input.title.trim(), type: input.type.trim(), submitter: input.submitter, affected: input.affected ?? [],
          status: 'new', closeReason: null, duplicateOf: null, assignee: null, helpers: [], approval: input.approval ?? 'none',
          waitingFor: input.waitingFor ?? null, urgent: input.urgent ?? false, resolution: null,
          interfaceId: input.interfaceId ?? null, source: change.source ?? null, version: 1, createdAt: at, updatedAt: at,
        };
        db.prepare(`INSERT INTO board_issues VALUES (@project, @number, @title, @type, @submitterId, @submitterName, @affected, @status,
          @closeReason, @duplicateOf, @assignee, @helpers, @approval, @waitingFor, @urgent, @resolution, @interfaceId, @source,
          @onceKey, @version, @createdAt, @updatedAt)`).run({ ...params(issue), onceKey });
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
      if (filter.type !== undefined) { where.push('type = @type'); values.type = filter.type; }
      if (filter.approval !== undefined) { where.push('approval = @approval'); values.approval = filter.approval; }
      const text = filter.text?.trim();
      if (text) {
        where.push(`(title LIKE @text ESCAPE '\\' OR type LIKE @text ESCAPE '\\' OR submitterName LIKE @text ESCAPE '\\'
          OR affected LIKE @text ESCAPE '\\' OR waitingFor LIKE @text ESCAPE '\\' OR resolution LIKE @text ESCAPE '\\' OR number = @asNumber)`);
        values.text = `%${text.replace(/[\\%_]/g, '\\$&')}%`;
        values.asNumber = /^#?\d+$/.test(text) ? Number(text.replace('#', '')) : null;
      }
      return (db.prepare(`SELECT * FROM board_issues WHERE ${where.join(' AND ')} ORDER BY number DESC`).all(values) as Row[]).map(toIssue);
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
        const { changes } = db.prepare('INSERT OR IGNORE INTO board_files VALUES (?, ?, ?, ?, ?, ?)').run(file.id, project, number, file.name, file.mime, now());
        if (changes > 0) write(number, [{ action: 'file', after: { id: file.id, name: file.name } }], change);
      }).immediate();
    },

    files: (number) => db.prepare('SELECT id, issue, name, mime, at FROM board_files WHERE project = ? AND issue = ? ORDER BY at, id').all(project, number) as IssueFile[],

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
          const field = e.field as Field;
          if (!same(before[field], e.after)) throw new Refused(`"${field}" has changed again since then, so this can't be undone. Change it directly instead.`);
          Object.assign(after, { [field]: e.before });
        }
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
