import { createHash } from 'node:crypto';
import type { People } from '../projects/index.ts';
import { Refused, wordOf, type Change } from '../shared/change.ts';
import type { Db, ModuleSchema } from '../shared/db.ts';
import { anyWord } from '../shared/search.ts';
import { realClock, type Clock } from '../shared/time.ts';
import { KINDS, levelOf, LIMITS, type Doc, type Draft, type Kind, type Knowledge, type Level, type MemoryItem, type NewItem, type Paragraph, type Place, type Playbook, type Rule } from './api.ts';
import { changesIn, parts, together, without } from './draft.ts';
import { checkSettings, fit, fitSettings, isHeading, numbered, paragraphsOf, rulesOf, settingIn, settled } from './texts.ts';

export * from './api.ts';
export { advice, docTitle, draftText, notAdded, sinceSeen, unknownNames, type TextChange } from './draft.ts';
export { isHeading, paragraphsOf, type Clash, type Setting } from './texts.ts';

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
  `, `
    ALTER TABLE drafts ADD COLUMN clashes TEXT NOT NULL DEFAULT '[]';
    ALTER TABLE drafts ADD COLUMN leftOut TEXT NOT NULL DEFAULT '[]';
  `, `
    CREATE TABLE marks (project TEXT NOT NULL, n INTEGER NOT NULL, path TEXT NOT NULL, text TEXT NOT NULL, PRIMARY KEY (project, n), UNIQUE (project, path, text));
  `, `
    CREATE TABLE draft_decisions (id INTEGER PRIMARY KEY, project TEXT NOT NULL, at TEXT NOT NULL, accepted INTEGER NOT NULL, changes INTEGER NOT NULL);
  `, `
    ALTER TABLE draft_decisions ADD COLUMN shownIn TEXT;
  `],
};

const PATH = /^(instructions|rules|settings)\.md$|^interfaces\/[a-z0-9-]+\/(instructions|rules|settings)\.md$|^reference\/[a-z0-9_-]+\.md$|^playbooks\/[^/\s.][^/\s]*\/SKILL\.md$/;
const isRules = (path: string) => /(^|\/)rules\.md$/.test(path);
const isSettings = (path: string) => /(^|\/)settings\.md$/.test(path);
/** Kinds where there is only ever one item in a place. */
const SINGLE: Kind[] = ['next', 'when'];
const NEEDS_KEY: Kind[] = ['ref'];
/** What may rest on a finished issue instead of on someone's words. The rest needs a team member to have said it. */
const OBSERVABLE: Kind[] = ['when', 'check', 'cause', 'handler', 'avoid', 'habit'];
const MAX_TEXT = 300;
/** The most a chat remembers about one person outside the project, in characters. */
const STRANGER_LIMIT = 400;

export function openKnowledge(db: Db, project: string, people: People, clock: Clock = realClock): Knowledge {
  const now = () => clock.now().toISOString();
  const person = (change: Change) => { const id = wordOf(change); return id === undefined ? undefined : people.get(id); };

  const latest = 'SELECT path, content, version, at, by FROM docs AS d WHERE project = ? AND version = (SELECT MAX(version) FROM docs WHERE project = d.project AND path = d.path)';
  const doc = (path: string) => db.prepare(`${latest} AND path = ?`).get(project, path) as Doc | undefined;
  const read = (path: string) => doc(path)?.content || undefined;
  const checkPath = (path: string) => { if (!PATH.test(path)) throw new Refused(`"${path}" isn't a place instructions can be kept. There are "instructions.md", "rules.md" and "settings.md", the same under "interfaces/<short name>/", and "reference/<name>.md".`); };
  const tidyText = (path: string, content: string) => {
    const text = isSettings(path) ? checkSettings(content, path.includes('/')) : content.replace(/^(\s*\n)+/, '').trimEnd();
    return text ? `${text}\n` : '';
  };
  /**
   * A number means one rule for good. It stays with a rule that is rewritten in place, comes back only with the same words, and
   * is never given to another rule, not even after the first is gone. A draft's new rules get theirs once it is accepted.
   */
  const withNumbers = (path: string, content: string, isDraft = false) => {
    if (!isRules(path) || !content) return content;
    const ever = (db.prepare("SELECT path, content FROM docs WHERE project = ? AND (path = 'rules.md' OR path LIKE 'interfaces/%/rules.md') ORDER BY version DESC").all(project) as { path: string; content: string }[])
      .flatMap((d) => rulesOf(d.content).flatMap((r) => ('number' in r && r.number !== null ? [{ path: d.path, number: r.number, text: r.text }] : [])));
    const here = ever.filter((e) => e.path === path);
    const now = new Set(rulesOf(read(path) ?? '').flatMap((r) => ('number' in r && r.number !== null ? [r.number] : [])));
    let last = Math.max(0, ...ever.map((e) => e.number));
    return `${numbered(content, {
      holds: (number, text) => now.has(number) || here.some((e) => e.number === number && e.text === text),
      known: (text) => here.find((e) => e.text === text)?.number,
      ...(!isDraft && { next: () => ++last }),
    })}\n`;
  };
  /** What the admin sees: the draft, and what is in effect now where it would change something. */
  const picture = ({ docs, assumed, clashes }: Pick<Draft, 'docs' | 'assumed' | 'clashes'>): string => JSON.stringify({ docs: Object.fromEntries(Object.keys(docs).sort().map((path) => [path, docs[path]])), assumed, clashes, over: Object.fromEntries(Object.keys(docs).sort().map((path) => [path, read(path) ?? ''])) });

  /** The draft is over, one way or the other. The conversation goes on saying which. */
  const decided = (accepted: boolean) => {
    const changes = self.draftChanges().length;
    if (changes > 0) db.prepare('INSERT INTO draft_decisions (project, at, accepted, changes, shownIn) SELECT project, ?, ?, ?, shownIn FROM drafts WHERE project = ?').run(now(), accepted ? 1 : 0, changes, project);
    db.prepare('DELETE FROM drafts WHERE project = ?').run(project);
  };
  const keep = (draft: Pick<Draft, 'docs' | 'assumed' | 'notes' | 'clashes' | 'leftOut'>) => db.prepare(`INSERT INTO drafts (project, docs, assumed, notes, clashes, leftOut, at) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (project) DO UPDATE SET docs = excluded.docs, assumed = excluded.assumed, notes = excluded.notes, clashes = excluded.clashes, leftOut = excluded.leftOut, at = excluded.at`)
    .run(project, JSON.stringify(draft.docs), JSON.stringify(draft.assumed), draft.notes, JSON.stringify(draft.clashes), JSON.stringify(draft.leftOut), now());
  const sameText = (path: string, a: string, b: string) => changesIn(path, a, b).length === 0;
  const checkStamp = (draft: Draft, stamp: string | undefined) => { if (stamp !== undefined && stamp !== draft.stamp) throw new Refused('The draft has changed since this was shown. Look at it again.'); };
  /** The admin changed a text that the draft changes too. Without this, accepting the draft would bring the old words back over theirs. */
  const refit = (path: string, before: string, after: string) => {
    const draft = self.draft();
    const content = draft?.docs[path];
    if (!draft || content === undefined) return;
    if (content === '') return;
    const { text, clashes } = (isSettings(path) ? fitSettings : fit)(parts(path, before), parts(path, content), parts(path, after));
    const fitted = withNumbers(path, tidyText(path, together(path, text)), true);
    const docs = { ...draft.docs, [path]: fitted };
    if (sameText(path, after, fitted)) delete docs[path];
    keep({ ...draft, docs, clashes: [...draft.clashes, ...clashes.map((c) => ({ path, ...c }))] });
  };

  /** Writing a text again settles a clash in it only when it changes the admin's paragraph, or brings back what they took out. */
  const settles = (path: string, text: string, { hand, draft }: Draft['clashes'][number]) => {
    const has = new Set(parts(path, text));
    return hand.length > 0 ? !hand.every((part) => has.has(part)) : draft.some((part) => has.has(part));
  };

  /** A paragraph keeps its mark for as long as its words stay, so a mark in an older conversation never points to other words. */
  const mark = (path: string, text: string): string => {
    const find = () => (db.prepare('SELECT n FROM marks WHERE project = ? AND path = ? AND text = ?').get(project, path, text) as { n: number } | undefined)?.n;
    const known = find();
    if (known !== undefined) return `§${known}`;
    db.prepare('INSERT OR IGNORE INTO marks SELECT ?, COALESCE(MAX(n), 0) + 1, ?, ? FROM marks WHERE project = ?').run(project, path, text, project);
    return `§${find()}`;
  };

  const toItem = (row: any): MemoryItem => {
    const use = db.prepare('SELECT COUNT(*) AS used, COALESCE(SUM(worked), 0) AS worked FROM memory_use WHERE project = ? AND item = ?').get(project, row.id) as { used: number; worked: number };
    return {
      id: row.id, place: row.place, kind: row.kind, key: row.key, text: row.text, source: row.source, claim: row.claim === 1, team: row.team === 1,
      until: row.until, state: row.state, replacedBy: row.replacedBy, at: row.at, used: row.id.startsWith('k') ? use.used : 0, worked: row.id.startsWith('k') ? use.worked : 0,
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
  /** What was never in effect is refused, not closed: it was only known where it was said and asked. */
  const end = (row: any, state: 'closed' | 'replaced' | 'agreed', by: string | null, change: Change) =>
    db.prepare('UPDATE memory_items SET state = ?, replacedBy = ?, endedBy = ? WHERE row = ?').run(row.state === 'proposed' && state === 'closed' ? 'refused' : state, by, change.source ?? null, row.row);
  /** Old messages stay searchable, so without this the bot could learn again what it was told to forget. */
  const checkNewest = (place: Place, item: NewItem, key: string | null, change: Change) => {
    const said = (source: string | null | undefined) => (/^m\d+/.test(source ?? '') ? Number.parseInt(source!.slice(1), 10) : undefined);
    const now = said(change.source);
    if (levelOf(place) === 'issue' || now === undefined) return;
    const ended = db.prepare("SELECT * FROM memory_items WHERE project = ? AND place = ? AND kind = ? AND state IN ('closed', 'refused', 'replaced') AND endedBy IS NOT NULL ORDER BY row DESC").all(project, place, item.kind) as any[];
    const newer = ended.find((row) => (said(row.endedBy) ?? 0) > now && (said(row.source) === now || (row.state !== 'refused' && key !== null && row.key === key)));
    if (newer) throw new Refused(`${change.source} was overtaken by ${newer.endedBy}, where "${newer.text}" was ${newer.state === 'replaced' ? 'changed' : 'dropped'}. The newest word wins, so leave it as it is now.`);
  };

  const self: Knowledge = {
    read,
    docs: () => (db.prepare(`${latest} ORDER BY path`).all(project) as Doc[]).filter((d) => d.content),
    write(path, content, change) {
      const by = person(change);
      if (!by?.admin) throw new Refused('Only the project admin can change the instructions.');
      checkPath(path);
      return db.transaction(() => {
        const text = withNumbers(path, tidyText(path, content));
        const current = doc(path);
        if (current?.content === text) return current;
        const saved: Doc = { path, content: text, version: (current?.version ?? 0) + 1, at: now(), by: by.id };
        db.prepare('INSERT INTO docs (project, path, version, content, by, at) VALUES (?, ?, ?, ?, ?, ?)').run(project, path, saved.version, text, by.id, saved.at);
        refit(path, current?.content ?? '', text);
        return saved;
      })();
    },
    versions: (path) => db.prepare('SELECT path, content, version, at, by FROM docs WHERE project = ? AND path = ? ORDER BY version DESC').all(project, path) as Doc[],
    load(files, change) {
      // The project's own first, so its rules get the lowest numbers.
      const paths = Object.keys(files).sort((a, b) => Number(a.includes('/')) - Number(b.includes('/')) || a.localeCompare(b));
      db.transaction(() => { for (const path of paths) self.write(path, files[path]!, change); })();
    },
    export: () => Object.fromEntries(self.docs().map((d) => [d.path, d.content])),

    draft() {
      const row = db.prepare('SELECT * FROM drafts WHERE project = ?').get(project) as any;
      if (!row) return undefined;
      const docs = JSON.parse(row.docs) as Draft['docs'];
      const assumed = JSON.parse(row.assumed) as string[];
      const clashes = JSON.parse(row.clashes) as Draft['clashes'];
      const shown = row.shown ? JSON.parse(row.shown) as Pick<Draft, 'docs' | 'assumed'> & { clashes?: Draft['clashes']; over: Record<string, string> } : null;
      const stands = shown !== null && Object.entries(shown.over).every(([path, content]) => (read(path) ?? '') === content);
      const exactly = picture({ docs, assumed, clashes });
      return {
        docs, assumed, notes: row.notes, clashes, leftOut: JSON.parse(row.leftOut), at: row.at,
        shownIn: row.shown === exactly ? row.shownIn : null, lastShownIn: row.shownIn, seen: stands ? { docs: shown.docs, assumed: shown.assumed, clashes: shown.clashes ?? [] } : null,
        stamp: createHash('sha256').update(exactly).digest('hex').slice(0, 16),
      };
    },
    saveDraft({ docs = {}, assumed, notes }) {
      const current = self.draft();
      const all = { ...current?.docs };
      let clashes = current?.clashes ?? [];
      for (const [path, content] of Object.entries(docs)) {
        checkPath(path);
        const text = content === null ? null : withNumbers(path, tidyText(path, content), true);
        if (text === null || sameText(path, read(path) ?? '', text)) delete all[path]; else all[path] = text;
        clashes = clashes.filter((c) => c.path !== path || (text !== null && !settles(path, text, c)));
      }
      keep({ docs: all, assumed: assumed ?? current?.assumed ?? [], notes: notes?.trim() ?? current?.notes ?? '', clashes, leftOut: current?.leftOut ?? [] });
      return self.draft()!;
    },
    draftShown(message, stamp) {
      const draft = self.draft();
      if (!draft || draft.stamp !== stamp) return false;
      db.prepare('UPDATE drafts SET shown = ?, shownIn = ? WHERE project = ?').run(picture(draft), message, project);
      return true;
    },
    acceptDraft(change, stamp) {
      const draft = self.draft();
      if (!person(change)?.admin) throw new Refused('Only the project admin can accept a draft.');
      if (!draft || Object.keys(draft.docs).length === 0) throw new Refused('There is nothing in the draft to accept.');
      if (stamp === undefined) {
        const [, said, reacted] = change.source?.match(/^m(\d+)(\/[pc]\d+)?$/) ?? [];
        if (!said) throw new Refused("Accepting a draft needs the admin's own answer to it.");
        if (draft.shownIn === null) throw new Refused("They haven't seen the draft as it is now. Show it first, then ask.");
        const shown = Number(draft.shownIn.slice(1));
        if (reacted ? Number(said) !== shown : Number(said) <= shown) throw new Refused(reacted ? "That reaction isn't on the message that showed the draft. Wait for their answer to it." : 'That was said before they saw the draft. Wait for their answer to it.');
      }
      checkStamp(draft, stamp);
      db.transaction(() => {
        decided(true);
        self.load(draft.docs, change);
        // So what they took out isn't proposed to them again next time.
        if (draft.leftOut.length > 0) keep({ docs: {}, assumed: [], notes: '', clashes: [], leftOut: draft.leftOut });
      }).immediate();
      return Object.keys(draft.docs).sort();
    },
    draftChanges: () => Object.entries(self.draft()?.docs ?? {}).sort(([a], [b]) => Number(a.includes('/')) - Number(b.includes('/')) || a.localeCompare(b)).flatMap(([path, content]) => changesIn(path, read(path) ?? '', content)),
    leaveOut(path, index, change, stamp) {
      const draft = self.draft();
      if (!person(change)?.admin) throw new Refused('Only the project admin can change what is in the draft.');
      const content = draft?.docs[path];
      if (!draft || content === undefined) throw new Refused('That is no longer in the draft.');
      checkStamp(draft, stamp);
      const now = read(path) ?? '';
      const left = changesIn(path, now, content)[index];
      const text = without(path, now, content, index);
      if (!left || text === undefined) throw new Refused('That is no longer in the draft.');
      const tidy = withNumbers(path, tidyText(path, text), true);
      const docs = { ...draft.docs, [path]: tidy };
      if (sameText(path, now, tidy)) delete docs[path];
      const earlier = draft.leftOut.slice(-9).map(({ back: _, ...rest }) => rest);
      keep({ ...draft, docs, leftOut: [...earlier, { path, was: left.was, now: left.now, back: { content, over: doc(path)?.version ?? 0 } }] });
    },
    putBack(change, stamp) {
      const draft = self.draft();
      if (!person(change)?.admin) throw new Refused('Only the project admin can change what is in the draft.');
      const last = draft?.leftOut.at(-1);
      if (!draft || !last?.back || last.back.over !== (doc(last.path)?.version ?? 0)) throw new Refused('That can\'t be put back any more. Ask for it again.');
      checkStamp(draft, stamp);
      keep({ ...draft, docs: { ...draft.docs, [last.path]: last.back.content }, leftOut: draft.leftOut.slice(0, -1) });
    },
    dropDraft(change) {
      if (!person(change)?.admin) throw new Refused('Only the project admin can throw a draft away.');
      decided(false);
    },
    decisions: () => (db.prepare('SELECT accepted, changes, shownIn FROM draft_decisions WHERE project = ? ORDER BY id').all(project) as { accepted: number; changes: number; shownIn: string | null }[]).map((d) => ({ ...d, accepted: d.accepted === 1 })),
    everWritten() {
      const now = new Set<string>();
      const { paragraphs, rules } = self.words();
      for (const { path, text } of [...paragraphs, ...rules]) now.add(`${path}\n${text}`);
      const all = new Map<string, { path: string; text: string; still: boolean }>();
      for (const { path, content } of db.prepare("SELECT path, content FROM docs WHERE project = ? AND (path LIKE '%instructions.md' OR path LIKE '%rules.md') ORDER BY version DESC").all(project) as { path: string; content: string }[]) {
        const texts = isRules(path) ? rulesOf(content).flatMap((r) => ('text' in r ? [r.text] : [])) : paragraphsOf(content).filter((t) => !isHeading(t));
        for (const text of texts) { const key = `${path}\n${text}`; if (!all.has(key)) all.set(key, { path, text, still: now.has(key) }); }
      }
      return [...all.values()].sort((a, b) => Number(b.still) - Number(a.still));
    },

    words(slugs) {
      const docs = self.docs().filter((d) => /(^|\/)(instructions|rules)\.md$/.test(d.path)).sort((a, b) => Number(a.path.includes('/')) - Number(b.path.includes('/')) || a.path.localeCompare(b.path));
      const holds = ({ path }: { path: string }) => slugs === undefined || !path.includes('/') || slugs.some((slug) => path.startsWith(`interfaces/${slug}/`));
      return {
        paragraphs: docs.filter((d) => !isRules(d.path)).flatMap(({ path, content }) => paragraphsOf(content).filter((text) => !isHeading(text))// Marked over the whole project, so a mark means the same words in every interface.
          .map((text): Paragraph => ({ id: mark(path, text), path, text }))).filter(holds),
        rules: docs.filter((d) => isRules(d.path) && holds(d)).flatMap(({ path, content }) => rulesOf(content).flatMap((r): Rule[] => ('text' in r ? [{ id: `R${r.number}`, text: r.text, path }] : []))),
      };
    },
    setting: (name, slug) => settled([slug ? settingIn(read(`interfaces/${slug}/settings.md`), name) : undefined, settingIn(read('settings.md'), name)], name),

    items: (place) => rowsOf(place).map(toItem),
    item: (id) => { const row = rowById(id); return row && toItem(row); },
    whole: (work) => db.transaction(work)(),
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
                : key !== null && row.key === key && row.kind === item.kind && !(levelOf(place) === 'chat' && item.kind === 'person');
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
        end(row, yes ? 'agreed' : 'closed', null, change);
        if (!yes) return toItem(rowById(id));
        const old = (JSON.parse(row.replaces) as string[]).filter((other) => rowById(other)?.state === 'active');
        const { added } = self.remember(row.place, { close: old, add: [{ kind: row.kind, key: row.key, text: row.text, claim: row.claim === 1, team: row.team === 1, until: row.until }] }, change);
        db.prepare('UPDATE memory_items SET replacedBy = ? WHERE row = ?').run(added[0]!.id, row.row);
        // So what held before is back when this is undone.
        for (const other of old) end(rowById(other), 'replaced', added[0]!.id, change);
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
    dropped: (place) => (db.prepare("SELECT * FROM memory_items WHERE project = ? AND place = ? AND state IN ('closed', 'refused') AND replacedBy IS NULL AND until IS NULL AND endedBy IS NOT NULL ORDER BY row DESC LIMIT 5").all(project, place) as any[]).map(toItem),
    history(id) {
      const older: MemoryItem[] = [];
      for (let row = db.prepare("SELECT * FROM memory_items WHERE project = ? AND replacedBy = ? AND state != 'agreed' ORDER BY row DESC").get(project, id) as any; row && older.length < 20;
        row = db.prepare("SELECT * FROM memory_items WHERE project = ? AND replacedBy = ? AND state != 'agreed' ORDER BY row DESC").get(project, row.id)) older.push(toItem(row));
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
