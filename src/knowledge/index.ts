import type { People } from '../projects/index.ts';
import { Refused, wordOf, type Change } from '../shared/change.ts';
import type { Db, ModuleSchema } from '../shared/db.ts';
import { anyWord } from '../shared/search.ts';
import { realClock, type Clock } from '../shared/time.ts';
import { findRules } from './draft.ts';
import { KINDS, levelOf, LIMITS, type Doc, type Draft, type Kind, type Knowledge, type Level, type MemoryItem, type NewItem, type Place, type Playbook, type Rule } from './api.ts';

export * from './api.ts';
export { advice, draftText, notAdded, sinceSeen } from './draft.ts';

export const knowledgeSchema: ModuleSchema = {
  module: 'knowledge',
  steps: [`
    CREATE TABLE docs (
      project TEXT NOT NULL, path TEXT NOT NULL, version INTEGER NOT NULL, content TEXT NOT NULL, by TEXT NOT NULL, at TEXT NOT NULL,
      PRIMARY KEY (project, path, version)
    );
    CREATE TABLE memory_items (
      row INTEGER PRIMARY KEY, project TEXT NOT NULL, place TEXT NOT NULL, id TEXT NOT NULL, kind TEXT NOT NULL, key TEXT,
      text TEXT NOT NULL, source TEXT NOT NULL, claim INTEGER NOT NULL, team INTEGER NOT NULL, until TEXT, state TEXT NOT NULL,
      replacedBy TEXT, endedBy TEXT, replaces TEXT NOT NULL, change TEXT NOT NULL, at TEXT NOT NULL, seenAt TEXT NOT NULL
    );
    CREATE INDEX memory_place ON memory_items (project, place, state);
    CREATE INDEX memory_id ON memory_items (project, id);
    CREATE VIRTUAL TABLE memory_text USING fts5 (text);
    CREATE TABLE memory_use (project TEXT NOT NULL, item TEXT NOT NULL, issue INTEGER NOT NULL, worked INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (project, item, issue));
    CREATE TABLE memory_locks (project TEXT NOT NULL, place TEXT NOT NULL, PRIMARY KEY (project, place));
  `, `
    CREATE TABLE drafts (project TEXT PRIMARY KEY, docs TEXT NOT NULL, assumed TEXT NOT NULL, notes TEXT NOT NULL, at TEXT NOT NULL, shown TEXT, shownIn TEXT);
  `],
};

const PATH = /^(brief|guardrails|rules|timings)\.md$|^(playbooks|reference)\/[a-z0-9_-]+(\/[a-z0-9_-]+)?\.md$|^playbooks\/[a-z0-9_-]+\/SKILL\.md$|^interfaces\/[a-z0-9-]+\/(brief|rules|timings|examples)\.md$/;
/** Kinds where there is only ever one item in a place. */
const SINGLE: Kind[] = ['next', 'when'];
const NEEDS_KEY: Kind[] = ['need', 'have', 'ref'];
/** What may rest on a finished issue instead of on someone's words. The rest needs a team member to have said it. */
const OBSERVABLE: Kind[] = ['when', 'check', 'cause', 'handler', 'avoid', 'habit'];
const MAX_TEXT = 300;
/** The most a chat remembers about one person outside the project, in characters. */
const STRANGER_LIMIT = 400;

function tableValue(content: string | undefined, name: string): string | undefined {
  for (const line of content?.split('\n') ?? []) {
    const cells = line.split('|').map((cell) => cell.trim());
    if (cells[1]?.replaceAll('`', '') === name) return cells[2] || undefined;
  }
  return undefined;
}

export function openKnowledge(db: Db, project: string, people: People, clock: Clock = realClock): Knowledge {
  const now = () => clock.now().toISOString();
  const person = (change: Change) => { const id = wordOf(change); return id === undefined ? undefined : people.get(id); };

  const latest = 'SELECT path, content, version, at, by FROM docs AS d WHERE project = ? AND version = (SELECT MAX(version) FROM docs WHERE project = d.project AND path = d.path)';
  const doc = (path: string) => db.prepare(`${latest} AND path = ?`).get(project, path) as Doc | undefined;
  const read = (path: string) => doc(path)?.content || undefined;
  const checkPath = (path: string) => { if (!PATH.test(path)) throw new Refused(`"${path}" isn't a place instructions can be kept.`); };
  const tidyText = (content: string) => (content.trim() ? `${content.trim()}\n` : '');
  /** What the admin sees: the draft, and what is in effect now where it would change something. */
  const picture = (docs: Record<string, string>, assumed: string[]) => JSON.stringify({ docs: Object.fromEntries(Object.keys(docs).sort().map((path) => [path, docs[path]])), assumed, over: Object.fromEntries(Object.keys(docs).sort().map((path) => [path, read(path) ?? ''])) });

  const toItem = (row: any): MemoryItem => {
    const use = db.prepare('SELECT COUNT(*) AS used, COALESCE(SUM(worked), 0) AS worked FROM memory_use WHERE project = ? AND item = ?').get(project, row.id) as { used: number; worked: number };
    return {
      id: row.id, place: row.place, kind: row.kind, key: row.key, text: row.text, source: row.source, claim: row.claim === 1, team: row.team === 1,
      until: row.until, state: row.state, at: row.at, used: row.id.startsWith('k') ? use.used : 0, worked: row.id.startsWith('k') ? use.worked : 0,
    };
  };
  const rowsOf = (place: Place) => db.prepare("SELECT * FROM memory_items WHERE project = ? AND place = ? AND state = 'active' AND (until IS NULL OR until > ?) ORDER BY row").all(project, place, now()) as any[];
  /** Item IDs outside issues are unique in the project, so any of them can be pointed to on its own. */
  const rowById = (id: string) => (/^k[1-9]\d*$/.test(id) ? db.prepare('SELECT * FROM memory_items WHERE project = ? AND id = ?').get(project, id) as any : undefined);
  const nextId = (place: Place) => {
    const issue = levelOf(place) === 'issue';
    const { n } = (issue
      ? db.prepare("SELECT COALESCE(MAX(CAST(SUBSTR(id, 2) AS INTEGER)), 0) AS n FROM memory_items WHERE project = ? AND place = ?").get(project, place)
      : db.prepare("SELECT COALESCE(MAX(CAST(SUBSTR(id, 2) AS INTEGER)), 0) AS n FROM memory_items WHERE project = ? AND id LIKE 'k%'").get(project)) as { n: number };
    return `${issue ? 'i' : 'k'}${n + 1}`;
  };
  const size = (rows: any[]) => rows.reduce((sum, row) => sum + row.text.length + (row.key?.length ?? 0) + 12, 0);
  const locked = (place: Place) => db.prepare('SELECT 1 FROM memory_locks WHERE project = ? AND place = ?').get(project, place) !== undefined;

  /** Submitters can say things about their own issue and themselves. Only the team can change how the bot works. */
  const checkSource = (place: Place, item: NewItem, change: Change, observed: boolean) => {
    const level = levelOf(place);
    if (level === 'issue') return;
    const by = person(change);
    if (by?.team) return;
    if (observed && OBSERVABLE.includes(item.kind)) return;
    if (level === 'chat' && (item.kind === 'person' || item.kind === 'habit')) return;
    if (level === 'person' && by !== undefined && place === `person:${by.id}`) return;
    throw new Refused(observed
      ? `A "${item.kind}" item needs a team member's message as its source, not only the issue.`
      : "Only a team member can teach you this. Point to a team member's message, or don't save it.");
  };
  const checkItem = (place: Place, item: NewItem) => {
    const level = levelOf(place);
    if (!(KINDS[level] as readonly string[]).includes(item.kind)) throw new Refused(`A ${level} memory can't hold "${item.kind}". Use one of: ${KINDS[level].join(', ')}.`);
    const key = item.key?.trim() || null;
    if (NEEDS_KEY.includes(item.kind) && !key) throw new Refused(`A "${item.kind}" item needs a key.`);
    if (level === 'chat' && item.kind === 'person' && !/^c[1-9]\d*$/.test(key ?? '')) throw new Refused('A person item in a chat needs their ID as the key, such as "c17". Someone registered in the project has their own memory instead.');
    if (!item.text.trim()) throw new Refused('A memory item needs text.');
    if (item.text.length > MAX_TEXT) throw new Refused(`Keep each item under ${MAX_TEXT} characters. Split it, or save only what matters.`);
    if ((item.kind === 'notice') !== Boolean(item.until)) throw new Refused(item.kind === 'notice' ? 'A notice needs an end time.' : 'Only a notice has an end time.');
    if (item.until && !(Date.parse(item.until) > clock.now().getTime())) throw new Refused("The notice's end time has already passed.");
    return key;
  };
  const checkRoom = (place: Place) => {
    const level: Level = levelOf(place);
    const rows = rowsOf(place);
    const strangers = level === 'chat' ? rows.filter((row) => row.kind === 'person') : [];
    for (const key of new Set(strangers.map((row) => row.key))) {
      if (size(strangers.filter((row) => row.key === key)) > STRANGER_LIMIT) throw new Refused(`You already know enough about ${key}. Close or shorten something about them in the same step.`);
    }
    const counted = rows.filter((row) => !strangers.includes(row));
    const over = size(counted) - LIMITS[level];
    if (over > 0) {
      throw new Refused(`This memory is full, by ${over} characters. In the same step, close what no longer matters or merge items into shorter ones. It holds:\n${counted.map((row) => `${row.id} ${row.kind}: ${row.text}`).join('\n')}`);
    }
  };
  const end = (row: any, state: 'closed' | 'replaced', by: string | null, change: Change) =>
    db.prepare('UPDATE memory_items SET state = ?, replacedBy = ?, endedBy = ? WHERE row = ?').run(state, by, change.source ?? null, row.row);
  /** Old messages stay searchable, so without this the bot could learn again what it was told to forget. */
  const checkNewest = (place: Place, item: NewItem, key: string | null, change: Change) => {
    const said = (source: string | null | undefined) => (/^m\d+/.test(source ?? '') ? Number.parseInt(source!.slice(1), 10) : undefined);
    const now = said(change.source);
    if (levelOf(place) === 'issue' || now === undefined) return;
    const ended = db.prepare("SELECT * FROM memory_items WHERE project = ? AND place = ? AND kind = ? AND state IN ('closed', 'replaced') AND endedBy IS NOT NULL ORDER BY row DESC").all(project, place, item.kind) as any[];
    const newer = ended.find((row) => (said(row.endedBy) ?? 0) > now && (said(row.source) === now || (key !== null && row.key === key)));
    if (newer) throw new Refused(`${change.source} was overtaken by ${newer.endedBy}, where "${newer.text}" was ${newer.state === 'closed' ? 'dropped' : 'changed'}. The newest word wins, so leave it as it is now.`);
  };

  const self: Knowledge = {
    read,
    docs: () => (db.prepare(`${latest} ORDER BY path`).all(project) as Doc[]).filter((d) => d.content),
    write(path, content, change) {
      const by = person(change);
      if (!by?.admin) throw new Refused('Only the project admin can change the instructions.');
      checkPath(path);
      const text = tidyText(content);
      const current = doc(path);
      if (current?.content === text) return current;
      const saved: Doc = { path, content: text, version: (current?.version ?? 0) + 1, at: now(), by: by.id };
      db.prepare('INSERT INTO docs (project, path, version, content, by, at) VALUES (?, ?, ?, ?, ?, ?)').run(project, path, saved.version, text, by.id, saved.at);
      return saved;
    },
    versions: (path) => db.prepare('SELECT path, content, version, at, by FROM docs WHERE project = ? AND path = ? ORDER BY version DESC').all(project, path) as Doc[],
    load(files, change) {
      db.transaction(() => { for (const [path, content] of Object.entries(files)) self.write(path, content, change); }).immediate();
    },
    export: () => Object.fromEntries(self.docs().map((d) => [d.path, d.content])),

    draft() {
      const row = db.prepare('SELECT * FROM drafts WHERE project = ?').get(project) as any;
      if (!row) return undefined;
      const docs = JSON.parse(row.docs) as Draft['docs'];
      const assumed = JSON.parse(row.assumed) as string[];
      const shown = row.shown ? JSON.parse(row.shown) as { docs: Draft['docs']; assumed: string[]; over: Record<string, string> } : null;
      const stands = shown !== null && Object.entries(shown.over).every(([path, content]) => (read(path) ?? '') === content);
      return { docs, assumed, notes: row.notes, at: row.at, shownIn: row.shown === picture(docs, assumed) ? row.shownIn : null, seen: stands ? { docs: shown.docs, assumed: shown.assumed } : null };
    },
    saveDraft({ docs = {}, assumed, notes }) {
      const current = self.draft();
      const all = { ...current?.docs };
      for (const [path, content] of Object.entries(docs)) {
        checkPath(path);
        if (content === null || tidyText(content) === (read(path) ?? '')) delete all[path]; else all[path] = tidyText(content);
      }
      db.prepare(`INSERT INTO drafts (project, docs, assumed, notes, at) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (project) DO UPDATE SET docs = excluded.docs, assumed = excluded.assumed, notes = excluded.notes, at = excluded.at`)
        .run(project, JSON.stringify(all), JSON.stringify(assumed ?? current?.assumed ?? []), notes?.trim() ?? current?.notes ?? '', now());
      return self.draft()!;
    },
    draftShown(message) {
      const draft = self.draft();
      if (draft) db.prepare('UPDATE drafts SET shown = ?, shownIn = ? WHERE project = ?').run(picture(draft.docs, draft.assumed), message, project);
    },
    acceptDraft(change) {
      const draft = self.draft();
      if (!person(change)?.admin) throw new Refused('Only the project admin can accept a draft.');
      if (!draft || Object.keys(draft.docs).length === 0) throw new Refused('There is nothing in the draft to accept.');
      const said = change.source?.match(/^m(\d+)$/)?.[1];
      if (said && draft.shownIn === null) throw new Refused("They haven't seen the draft as it is now. Show it first, then ask.");
      if (said && Number(said) <= Number(draft.shownIn!.slice(1))) throw new Refused('That was said before they saw the draft. Wait for their answer to it.');
      db.transaction(() => { self.load(draft.docs, change); self.dropDraft(change); }).immediate();
      return Object.keys(draft.docs).sort();
    },
    dropDraft(change) {
      if (!person(change)?.admin) throw new Refused('Only the project admin can throw a draft away.');
      db.prepare('DELETE FROM drafts WHERE project = ?').run(project);
    },

    rules(chat) {
      const paths = ['guardrails.md', ...(chat ? [`interfaces/${chat}/rules.md`] : []), 'rules.md'];
      return paths.flatMap((path) => findRules(path, read(path) ?? ''));
    },
    timing: (name, chat) => (chat ? tableValue(read(`interfaces/${chat}/timings.md`), name) : undefined) ?? tableValue(read('timings.md'), name),


    items: (place) => rowsOf(place).map(toItem),
    item: (id) => { const row = rowById(id); return row && toItem(row); },
    remember(place, { add = [], close = [] }, change, { proposed = false, observed = false, replaces = [] } = {}) {
      if (!change.source) throw new Refused('Every memory item needs a source.');
      if (locked(place)) throw new Refused('The admin has locked this, so it can only be changed by them. Tell them what you would change.');
      return db.transaction(() => {
        const active = new Map<string, any>(rowsOf(place).map((row) => [row.id, row]));
        const closed: any[] = [];
        for (const id of close) {
          const waiting = rowById(id);
          const row = active.get(id) ?? (waiting?.place === place && waiting.state === 'proposed' ? waiting : undefined);
          if (!row) throw new Refused(`There is no active item ${id} in this memory.`);
          checkSource(place, row, change, observed);
          end(row, 'closed', null, change); active.delete(id); closed.push(row);
        }
        const added = add.map((item) => {
          const key = checkItem(place, item);
          checkSource(place, item, change, observed);
          checkNewest(place, item, key, change);
          const same = [...active.values()].find((row) => row.kind === item.kind && row.key === key && row.text.toLowerCase() === item.text.trim().toLowerCase());
          if (same) { db.prepare('UPDATE memory_items SET seenAt = ? WHERE row = ?').run(now(), same.row); return same; }
          const id = nextId(place);
          if (!proposed) {
            for (const row of [...active.values()]) {
              const replaces = SINGLE.includes(item.kind) ? row.kind === item.kind
                : key !== null && row.key === key && (row.kind === item.kind || (item.kind === 'have' && row.kind === 'need')) && !(levelOf(place) === 'chat' && item.kind === 'person');
              if (replaces) { end(row, 'replaced', id, change); active.delete(row.id); closed.push(row); }
            }
          }
          const { lastInsertRowid } = db.prepare(`INSERT INTO memory_items (project, place, id, kind, key, text, source, claim, team, until, state, replaces, change, at, seenAt)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(project, place, id, item.kind, key, item.text.trim(), change.source, item.claim ? 1 : 0, item.team ? 1 : 0,
            item.until ? new Date(item.until).toISOString() : null, proposed ? 'proposed' : 'active', JSON.stringify(replaces), JSON.stringify(change), now(), now());
          db.prepare('INSERT INTO memory_text (rowid, text) VALUES (?, ?)').run(lastInsertRowid, `${place.replace(/[:_-]/g, ' ')} ${(key ?? '').replaceAll('_', ' ')} ${item.text}`);
          const row = db.prepare('SELECT * FROM memory_items WHERE row = ?').get(lastInsertRowid) as any;
          if (!proposed) active.set(id, row);
          return row;
        });
        if (!proposed) checkRoom(place);
        return { added: added.filter((row) => proposed || active.has(row.id)).map(toItem), closed: closed.map(toItem) };
      }).immediate();
    },
    waiting: () => (db.prepare("SELECT * FROM memory_items WHERE project = ? AND state = 'proposed' ORDER BY row").all(project) as any[]).map(toItem),
    confirm(id, yes, change) {
      const row = rowById(id);
      if (row?.state !== 'proposed') throw new Refused(`${id} is not waiting for a yes.`);
      return db.transaction(() => {
        end(row, 'closed', null, change);
        if (!yes) return { ...toItem(row), state: 'closed' as const };
        const old = (JSON.parse(row.replaces) as string[]).filter((other) => rowById(other)?.state === 'active');
        const { added } = self.remember(row.place, { close: old, add: [{ kind: row.kind, key: row.key, text: row.text, claim: row.claim === 1, team: row.team === 1, until: row.until }] }, change);
        db.prepare('UPDATE memory_items SET replacedBy = ? WHERE row = ?').run(added[0]!.id, row.row);
        return added[0]!;
      }).immediate();
    },
    restore(id, change) {
      if (!person(change)?.team) throw new Refused('Only a team member can undo what was learned.');
      const row = rowById(id);
      if (!row || (row.state !== 'replaced' && row.state !== 'closed')) throw new Refused(`${id} can't be put back.`);
      return db.transaction(() => {
        const newer = row.replacedBy && rowById(row.replacedBy);
        if (newer?.state === 'active') end(newer, 'closed', null, change);
        db.prepare("UPDATE memory_items SET state = 'active', replacedBy = NULL, endedBy = NULL, seenAt = ? WHERE row = ?").run(now(), row.row);
        checkRoom(row.place);
        return toItem(rowById(id));
      }).immediate();
    },
    dropped: (place) => (db.prepare("SELECT * FROM memory_items WHERE project = ? AND place = ? AND state = 'closed' AND replacedBy IS NULL AND until IS NULL AND endedBy IS NOT NULL ORDER BY row DESC LIMIT 5").all(project, place) as any[]).map(toItem),
    history(id) {
      const older: MemoryItem[] = [];
      for (let row = db.prepare('SELECT * FROM memory_items WHERE project = ? AND replacedBy = ? ORDER BY row DESC').get(project, id) as any; row && older.length < 20;
        row = db.prepare('SELECT * FROM memory_items WHERE project = ? AND replacedBy = ? ORDER BY row DESC').get(project, row.id)) older.push(toItem(row));
      return older;
    },

    playbooks() {
      const all = new Map<string, Playbook>();
      for (const d of self.docs()) {
        const name = d.path.match(/^playbooks\/([^/]+)\/SKILL\.md$/)?.[1];
        if (name) all.set(name, { name, when: d.content.match(/^description:\s*(.+)$/m)?.[1]?.trim() ?? '', by: 'admin' });
      }
      const learned = db.prepare("SELECT place, MAX(CASE WHEN kind = 'when' THEN text END) AS whenText FROM memory_items WHERE project = ? AND place LIKE 'playbook:%' AND state = 'active' GROUP BY place ORDER BY place").all(project) as { place: string; whenText: string | null }[];
      for (const { place, whenText } of learned) {
        const name = place.slice('playbook:'.length);
        const own = all.get(name);
        all.set(name, { name, when: own?.when || whenText || name.replaceAll('_', ' '), by: own ? 'both' : 'bot' });
      }
      return [...all.values()];
    },
    lock(place, on, change) {
      if (!person(change)?.admin) throw new Refused('Only the project admin can lock what the bot learned.');
      if (on) db.prepare('INSERT OR IGNORE INTO memory_locks VALUES (?, ?)').run(project, place);
      else db.prepare('DELETE FROM memory_locks WHERE project = ? AND place = ?').run(project, place);
    },
    locked,

    use(id, issue) { if (rowById(id)) db.prepare('INSERT OR IGNORE INTO memory_use (project, item, issue) VALUES (?, ?, ?)').run(project, id, issue); },
    outcome: (issue, worked) => { db.prepare('UPDATE memory_use SET worked = ? WHERE project = ? AND issue = ?').run(worked ? 1 : 0, project, issue); },
    adopt(personId, contacts) {
      for (const contact of contacts) {
        const rows = db.prepare("SELECT * FROM memory_items WHERE project = ? AND place LIKE 'chat:%' AND kind = 'person' AND key = ? AND state = 'active' ORDER BY row").all(project, contact) as any[];
        for (const row of rows) db.prepare("UPDATE memory_items SET place = ?, kind = 'fact', key = NULL WHERE row = ?").run(`person:${personId}`, row.row);
      }
    },
    tidy(notSeenSince) {
      const ended = db.prepare("UPDATE memory_items SET state = 'closed' WHERE project = ? AND state = 'active' AND until IS NOT NULL AND until <= ?").run(project, now()).changes;
      const faded = db.prepare("UPDATE memory_items SET state = 'closed' WHERE project = ? AND state = 'active' AND place LIKE 'chat:%' AND kind = 'person' AND seenAt < ?").run(project, notSeenSince).changes;
      return ended + faded;
    },

    referring: (ref) => (db.prepare("SELECT DISTINCT place FROM memory_items WHERE project = ? AND kind = 'ref' AND key = ? AND state = 'active' AND place LIKE 'issue:%'").all(project, ref) as { place: string }[])
      .map((r) => Number(r.place.slice(6))).sort((x, y) => x - y),
    searchIssues(text, limit = 5) {
      const query = anyWord(text);
      if (!query) return [];
      const rows = db.prepare(`SELECT m.place FROM memory_text JOIN memory_items AS m ON m.row = memory_text.rowid
        WHERE memory_text MATCH ? AND m.project = ? AND m.state = 'active' AND m.place LIKE 'issue:%' ORDER BY bm25(memory_text) LIMIT 200`).all(query, project) as { place: string }[];
      return [...new Set(rows.map((r) => Number(r.place.slice(6))))].slice(0, limit);
    },
    searchItems(text, limit = 10) {
      const query = anyWord(text);
      if (!query) return [];
      return (db.prepare(`SELECT m.* FROM memory_text JOIN memory_items AS m ON m.row = memory_text.rowid
        WHERE memory_text MATCH ? AND m.project = ? AND m.state = 'active' AND m.place NOT LIKE 'issue:%' AND (m.until IS NULL OR m.until > ?) ORDER BY bm25(memory_text) LIMIT ?`).all(query, project, now(), limit) as any[]).map(toItem);
    },
  };
  return self;
}
