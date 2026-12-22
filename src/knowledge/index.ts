import { anyWord } from '../shared/search.ts';
import type { People } from '../projects/index.ts';
import { Refused, wordOf, type Change } from '../shared/change.ts';
import type { Db, ModuleSchema } from '../shared/db.ts';
import { realClock, type Clock } from '../shared/time.ts';
import { MEMORY_KINDS, type Doc, type Knowledge, type Lesson, type MemoryItem, type MemoryKind, type Rule } from './api.ts';

export * from './api.ts';

export const knowledgeSchema: ModuleSchema = {
  module: 'knowledge',
  steps: [`
    CREATE TABLE docs (
      project TEXT NOT NULL, path TEXT NOT NULL, version INTEGER NOT NULL, content TEXT NOT NULL, by TEXT NOT NULL, at TEXT NOT NULL,
      PRIMARY KEY (project, path, version)
    );
    CREATE TABLE lessons (
      id INTEGER PRIMARY KEY, project TEXT NOT NULL, whenText TEXT NOT NULL, doText TEXT NOT NULL, chat TEXT, source TEXT NOT NULL,
      change TEXT NOT NULL, state TEXT NOT NULL, replacedBy INTEGER, at TEXT NOT NULL
    );
    CREATE TABLE memory_items (
      row INTEGER PRIMARY KEY, project TEXT NOT NULL, issue INTEGER NOT NULL, id INTEGER NOT NULL, kind TEXT NOT NULL, key TEXT,
      text TEXT NOT NULL, source TEXT NOT NULL, claim INTEGER NOT NULL, team INTEGER NOT NULL, state TEXT NOT NULL, replacedBy INTEGER, at TEXT NOT NULL,
      UNIQUE (project, issue, id)
    );
    CREATE VIRTUAL TABLE memory_text USING fts5 (text);
  `],
};

const PATH = /^(brief|guardrails|rules|timings)\.md$|^(playbooks|reference)\/[a-z0-9_-]+(\/[a-z0-9_-]+)?\.md$|^playbooks\/[a-z0-9_-]+\/SKILL\.md$|^interfaces\/[a-z0-9-]+\/(brief|rules|timings|examples)\.md$/;
const KEYED: MemoryKind[] = ['need', 'have', 'ref'];
const lessonNumber = (id: string) => (/^L[1-9]\d*$/.test(id) ? Number(id.slice(1)) : -1);

/** Rules are written as '**S2 · Name**' and guardrails as '- **G1** Never...'. */
function findRules(path: string, content: string): Rule[] {
  return [...content.matchAll(/^[>\-\s]*\*\*([A-Z]{1,3}\d+)(?:\s*·\s*([^*]+))?\*\*\s*(.*)$/gm)]
    .map(([, id, name, rest]) => ({ id: id!, name: (name ?? rest ?? '').trim(), path }));
}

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

  const toLesson = (row: any): Lesson => ({ id: `L${row.id}`, when: row.whenText, do: row.doText, chat: row.chat, source: row.source, state: row.state, at: row.at });
  const lesson = (id: string) => {
    const row = db.prepare('SELECT * FROM lessons WHERE project = ? AND id = ?').get(project, lessonNumber(id));
    return row ? toLesson(row) : undefined;
  };
  const teamOnly = (change: Change, what: string) => {
    if (!person(change)?.team) throw new Refused(`Only a team member can ${what}. Point to a team member's message.`);
  };

  const toItem = (row: any): MemoryItem => ({ id: `i${row.id}`, kind: row.kind, key: row.key, text: row.text, source: row.source, claim: row.claim === 1, team: row.team === 1, at: row.at });
  const itemsOf = (issue: number) => db.prepare("SELECT * FROM memory_items WHERE project = ? AND issue = ? AND state = 'active' ORDER BY id").all(project, issue) as any[];

  const self: Knowledge = {
    read,
    docs: () => (db.prepare(`${latest} ORDER BY path`).all(project) as Doc[]).filter((d) => d.content),
    write(path, content, change) {
      const by = person(change);
      if (!by?.admin) throw new Refused('Only the project admin can change the instructions.');
      if (!PATH.test(path)) throw new Refused(`"${path}" isn't a place instructions can be kept.`);
      const text = content.trim() ? `${content.trim()}\n` : '';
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

    rules(chat) {
      const paths = ['guardrails.md', ...(chat ? [`interfaces/${chat}/rules.md`] : []), 'rules.md'];
      return paths.flatMap((path) => findRules(path, read(path) ?? ''));
    },
    playbooks: () => self.docs().filter((d) => /^playbooks\/[^/]+\/SKILL\.md$/.test(d.path)).map((d) => ({
      name: d.path.split('/')[1]!, path: d.path, description: d.content.match(/^description:\s*(.+)$/m)?.[1]?.trim() ?? '',
    })),
    timing: (name, chat) => (chat ? tableValue(read(`interfaces/${chat}/timings.md`), name) : undefined) ?? tableValue(read('timings.md'), name),

    lessons: (chat) => db.prepare("SELECT * FROM lessons WHERE project = ? AND state = 'active' AND (chat IS NULL OR chat = ?) ORDER BY id").all(project, chat ?? null).map(toLesson),
    lesson,
    learn(input, change) {
      teamOnly(change, 'teach the bot');
      if (!input.when.trim() || !input.do.trim()) throw new Refused('A lesson needs both a situation and what to do.');
      return db.transaction(() => {
        if (input.replaces !== undefined && lesson(input.replaces)?.state !== 'active') throw new Refused(`There is no active lesson ${input.replaces}.`);
        const { lastInsertRowid } = db.prepare("INSERT INTO lessons (project, whenText, doText, chat, source, change, state, at) VALUES (?, ?, ?, ?, ?, ?, 'active', ?)")
          .run(project, input.when.trim(), input.do.trim(), input.chat ?? null, change.source ?? 'dashboard', JSON.stringify(change), now());
        if (input.replaces !== undefined) db.prepare("UPDATE lessons SET state = 'archived', replacedBy = ? WHERE id = ?").run(lastInsertRowid, lessonNumber(input.replaces));
        return lesson(`L${lastInsertRowid}`)!;
      }).immediate();
    },
    forget(id, change) {
      teamOnly(change, 'remove a lesson');
      const { changes } = db.prepare("UPDATE lessons SET state = 'archived' WHERE project = ? AND id = ? AND state = 'active'").run(project, lessonNumber(id));
      if (changes === 0) throw new Refused(`There is no active lesson ${id}.`);
    },

    memory: (issue) => itemsOf(issue).map(toItem),
    remember(issue, { add = [], close = [] }, change) {
      if (!change.source) throw new Refused('Every memory item needs a source.');
      return db.transaction(() => {
        const active = new Map(itemsOf(issue).map((row) => [`i${row.id}`, row]));
        const closed: MemoryItem[] = [];
        const end = (row: any, replacedBy: number | null) => {
          db.prepare('UPDATE memory_items SET state = ?, replacedBy = ? WHERE row = ?').run(replacedBy === null ? 'closed' : 'replaced', replacedBy, row.row);
          active.delete(`i${row.id}`);
          closed.push(toItem(row));
        };
        for (const id of close) {
          const row = active.get(id);
          if (!row) throw new Refused(`#${issue} has no active memory item ${id}.`);
          end(row, null);
        }
        let next = (db.prepare('SELECT COALESCE(MAX(id), 0) AS id FROM memory_items WHERE project = ? AND issue = ?').get(project, issue) as { id: number }).id;
        const added = add.map((item) => {
          const key = item.key?.trim() || null;
          if (!MEMORY_KINDS.includes(item.kind)) throw new Refused(`"${item.kind}" is not a kind of memory item. Use one of: ${MEMORY_KINDS.join(', ')}.`);
          if (KEYED.includes(item.kind) && !key) throw new Refused(`A "${item.kind}" item needs a key.`);
          if (!item.text.trim()) throw new Refused('A memory item needs text.');
          const id = ++next;
          for (const row of [...active.values()]) {
            const sameKey = key !== null && row.key === key;
            if (sameKey && (row.kind === item.kind || (item.kind === 'have' && row.kind === 'need'))) end(row, id);
            // There is one next step at a time.
            else if (item.kind === 'next' && row.kind === 'next') end(row, id);
          }
          const { lastInsertRowid } = db.prepare(`INSERT INTO memory_items (project, issue, id, kind, key, text, source, claim, team, state, at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`).run(project, issue, id, item.kind, key, item.text.trim(), change.source, item.claim ? 1 : 0, item.team ? 1 : 0, now());
          db.prepare('INSERT INTO memory_text (rowid, text) VALUES (?, ?)').run(lastInsertRowid, `${(key ?? '').replaceAll('_', ' ')} ${item.text}`);
          const row = db.prepare('SELECT * FROM memory_items WHERE row = ?').get(lastInsertRowid) as any;
          active.set(`i${id}`, row);
          return row;
        });
        return { added: added.filter((row) => active.has(`i${row.id}`)).map(toItem), closed };
      }).immediate();
    },
    referring: (ref) => (db.prepare("SELECT DISTINCT issue FROM memory_items WHERE project = ? AND kind = 'ref' AND key = ? AND state = 'active' ORDER BY issue").all(project, ref) as { issue: number }[]).map((r) => r.issue),
    searchMemory(text, limit = 5) {
      const query = anyWord(text);
      if (!query) return [];
      const rows = db.prepare(`SELECT issue FROM memory_text JOIN memory_items AS m ON m.row = memory_text.rowid
        WHERE memory_text MATCH ? AND m.project = ? AND m.state = 'active' ORDER BY bm25(memory_text) LIMIT 200`).all(query, project) as { issue: number }[];
      return [...new Set(rows.map((r) => r.issue))].slice(0, limit);
    },
  };
  return self;
}
