import { randomUUID } from 'node:crypto';
import { sameAddress, type Projects } from '../projects/index.ts';
import { Refused } from '../shared/change.ts';
import type { Db, ModuleSchema } from '../shared/db.ts';
import type { FileStore } from '../shared/files.ts';
import { anyWord } from '../shared/search.ts';
import { realClock, type Clock } from '../shared/time.ts';
import type { Adapter, ChatEvent, Contact, Incoming, Interface, Interfaces, Member, Message, StoredFile } from './api.ts';

import { lineAddress, OWN_LINES, type OwnLine } from './own-lines.ts';

export type * from './api.ts';

export const interfacesSchema: ModuleSchema = {
  module: 'interfaces',
  steps: [`
    CREATE TABLE interfaces (
      id INTEGER PRIMARY KEY, project TEXT NOT NULL, adapter TEXT NOT NULL, chat TEXT NOT NULL, kind TEXT NOT NULL,
      name TEXT NOT NULL, slug TEXT NOT NULL, removed INTEGER NOT NULL DEFAULT 0
    );
    CREATE UNIQUE INDEX interfaces_chat ON interfaces (adapter, chat) WHERE removed = 0;
    CREATE UNIQUE INDEX interfaces_slug ON interfaces (project, slug) WHERE removed = 0;
    CREATE TABLE contacts (
      id INTEGER PRIMARY KEY, project TEXT NOT NULL, platform TEXT NOT NULL, address TEXT NOT NULL, name TEXT NOT NULL,
      UNIQUE (project, platform, address)
    );
    CREATE TABLE messages (
      id INTEGER PRIMARY KEY, project TEXT NOT NULL, interface INTEGER NOT NULL REFERENCES interfaces (id), external TEXT NOT NULL,
      contact INTEGER REFERENCES contacts (id), text TEXT NOT NULL, replyTo INTEGER, taggedBot INTEGER NOT NULL, voice INTEGER NOT NULL,
      at TEXT NOT NULL, edited INTEGER NOT NULL DEFAULT 0, deleted INTEGER NOT NULL DEFAULT 0, UNIQUE (interface, external)
    );
    CREATE VIRTUAL TABLE messages_text USING fts5 (text);
    CREATE TABLE reactions (message INTEGER NOT NULL REFERENCES messages (id), contact INTEGER NOT NULL, emoji TEXT NOT NULL, PRIMARY KEY (message, contact));
    CREATE TABLE files (
      id INTEGER PRIMARY KEY, project TEXT NOT NULL, message INTEGER NOT NULL REFERENCES messages (id), store TEXT NOT NULL,
      name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL
    );
  `, `
    CREATE TABLE files_kept (id INTEGER PRIMARY KEY, project TEXT NOT NULL, message INTEGER REFERENCES messages (id), store TEXT NOT NULL, name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL);
    INSERT INTO files_kept SELECT id, project, message, store, name, mime, size FROM files;
    DROP TABLE files;
    ALTER TABLE files_kept RENAME TO files;
    CREATE INDEX files_message ON files (message);
  `],
};

const MAX_FILE = 20 * 1024 * 1024;
/** Stands for the bot in the reactions table, where a contact is required. */
const BOT = 0;
const idOf = (prefix: string, id: string) => (new RegExp(`^${prefix}[1-9]\\d*$`).test(id) ? Number(id.slice(prefix.length)) : -1);

export function openInterfaces(db: Db, { projects, files, clock = realClock }: { projects: Projects; files: FileStore; clock?: Clock }): Interfaces {
  const adapters = new Map<string, Adapter>();
  const listeners = new Set<(event: ChatEvent) => void>();
  /** Events in one chat are saved one after another, so a slow download can't put them out of order. */
  const queues = new Map<string, Promise<void>>();

  const toInterface = (row: any): Interface => ({ id: `i${row.id}`, project: row.project, adapter: row.adapter, platform: adapters.get(row.adapter)?.platform ?? row.adapter, chat: row.chat, kind: row.kind, name: row.name, slug: row.slug, builtIn: row.adapter in OWN_LINES });
  const byId = (project: string, id: string) => {
    const row = db.prepare('SELECT * FROM interfaces WHERE project = ? AND id = ? AND removed = 0').get(project, idOf('i', id));
    return row ? toInterface(row) : undefined;
  };
  const adapterOf = (id: string) => {
    const adapter = adapters.get(id);
    if (!adapter) throw new Refused('That chat connection is not running.');
    return adapter;
  };
  /** On their own lines, the admin can teach the bot before publishing, and ask it what happened while the project is paused. */
  const live = (chat: Interface) => {
    const state = projects.get(chat.project)?.state;
    return state === 'published' || (chat.builtIn && (state === 'draft' || state === 'paused'));
  };

  const toContact = (project: string, row: any): Contact => {
    const person = projects.people(project).byAccount({ platform: row.platform, address: row.address });
    return { id: `c${row.id}`, name: person?.name ?? row.name, platform: row.platform, address: row.address, ...(person && { person }) };
  };
  const contactById = (project: string, id: number) => {
    const row = db.prepare('SELECT * FROM contacts WHERE project = ? AND id = ?').get(project, id);
    return row ? toContact(project, row) : undefined;
  };
  /** Saves someone the first time they are seen. A name given by the app replaces an older one. */
  const seen = (project: string, platform: string, member: Member): Contact => {
    const { address } = sameAddress({ platform, address: member.address });
    db.prepare(`INSERT INTO contacts (project, platform, address, name) VALUES (?, ?, ?, ?)
      ON CONFLICT (project, platform, address) DO UPDATE SET name = excluded.name WHERE excluded.name != excluded.address`).run(project, platform, address, member.name.trim() || address);
    return toContact(project, db.prepare('SELECT * FROM contacts WHERE project = ? AND platform = ? AND address = ?').get(project, platform, address));
  };

  const toFile = (row: any): StoredFile => ({ id: `f${row.id}`, name: row.name, mime: row.mime, size: row.size });
  const fileRow = (project: string, id: string) => db.prepare('SELECT * FROM files WHERE project = ? AND id = ?').get(project, idOf('f', id)) as any;
  const toMessage = (row: any): Message => ({
    id: `m${row.id}`, interfaceId: `i${row.interface}`,
    from: row.contact === null ? null : contactById(row.project, row.contact)!,
    text: row.deleted ? '' : row.text, replyTo: row.replyTo === null ? null : `m${row.replyTo}`,
    taggedBot: row.taggedBot === 1, voice: row.voice === 1,
    files: row.deleted ? [] : db.prepare('SELECT * FROM files WHERE message = ? ORDER BY id').all(row.id).map(toFile),
    reactions: (db.prepare('SELECT * FROM reactions WHERE message = ?').all(row.id) as any[])
      .map((r) => ({ by: r.contact === BOT ? null : contactById(row.project, r.contact)!, emoji: r.emoji })),
    at: row.at, edited: row.edited === 1, deleted: row.deleted === 1,
  });
  const messageById = (project: string, id: number) => {
    const row = db.prepare('SELECT * FROM messages WHERE project = ? AND id = ?').get(project, id);
    return row ? toMessage(row) : undefined;
  };
  const byExternal = (chat: Interface, external: string) =>
    db.prepare('SELECT * FROM messages WHERE interface = ? AND external = ?').get(idOf('i', chat.id), external) as any;
  const index = (id: number, text: string) => {
    db.prepare('DELETE FROM messages_text WHERE rowid = ?').run(id);
    if (text) db.prepare('INSERT INTO messages_text (rowid, text) VALUES (?, ?)').run(id, text);
  };

  /** Replaces '@<address>' with '@c17', or with the bot's name, so the text means the same on every app. */
  const readTags = (chat: Interface, adapter: Adapter, text: string, tags: string[]) => {
    const botName = projects.get(chat.project)!.botName;
    // Longest first, so one number that starts with another isn't replaced halfway.
    return [...tags].sort((a, b) => b.length - a.length).reduce((result, address) => {
      const name = address === adapter.address ? botName : seen(chat.project, adapter.platform, { address, name: '' }).id;
      return result.replaceAll(`@${address}`, `@${name}`);
    }, text);
  };

  const save = async (chat: Interface, adapter: Adapter, event: Incoming): Promise<ChatEvent | undefined> => {
    const interfaceId = idOf('i', chat.id);
    if (event.type === 'message') {
      if (byExternal(chat, event.id)) return undefined;
      const stored: { store: string; name: string; mime: string; size: number }[] = [];
      let missed = '';
      for (const file of event.files ?? []) {
        try {
          const data = await file.read();
          if (data.byteLength > MAX_FILE) { missed += `\n[${file.name} was too large to save]`; continue; }
          const store = randomUUID();
          await files.put(store, data);
          stored.push({ store, name: file.name, mime: file.mime, size: data.byteLength });
        } catch (error) {
          console.error('file could not be saved', error);
          missed += `\n[${file.name} could not be downloaded]`;
        }
      }
      return db.transaction((): ChatEvent | undefined => {
        // The same one may have come again while its files were being saved.
        if (byExternal(chat, event.id)) return undefined;
        const by = seen(chat.project, adapter.platform, event.from);
        const reply = event.replyTo === undefined ? undefined : byExternal(chat, event.replyTo);
        const tagged = event.tags?.includes(adapter.address) === true || reply?.contact === null;
        const text = readTags(chat, adapter, event.text, event.tags ?? []) + missed;
        const { lastInsertRowid } = db.prepare(`INSERT INTO messages (project, interface, external, contact, text, replyTo, taggedBot, voice, at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(chat.project, interfaceId, event.id, idOf('c', by.id), text, reply?.id ?? null, tagged ? 1 : 0, event.voice ? 1 : 0, event.at);
        const id = Number(lastInsertRowid);
        index(id, text);
        for (const f of stored) db.prepare('INSERT INTO files (project, message, store, name, mime, size) VALUES (?, ?, ?, ?, ?, ?)').run(chat.project, id, f.store, f.name, f.mime, f.size);
        return { type: 'message', interface: chat, message: messageById(chat.project, id)!, by };
      }).immediate();
    }

    const row = byExternal(chat, event.type === 'reaction' ? event.to : event.id);
    if (!row) return undefined;
    return db.transaction((): ChatEvent | undefined => {
      const by = seen(chat.project, adapter.platform, event.from);
      if (event.type === 'reaction') {
        db.prepare('DELETE FROM reactions WHERE message = ? AND contact = ?').run(row.id, idOf('c', by.id));
        if (event.emoji) db.prepare('INSERT INTO reactions VALUES (?, ?, ?)').run(row.id, idOf('c', by.id), event.emoji);
        return { type: 'reaction', interface: chat, message: messageById(chat.project, row.id)!, by, emoji: event.emoji };
      }
      if (event.type === 'edit') {
        if (row.contact !== idOf('c', by.id)) return undefined;
        const text = readTags(chat, adapter, event.text, []);
        db.prepare('UPDATE messages SET text = ?, edited = 1 WHERE id = ?').run(text, row.id);
        index(row.id, text);
      } else {
        db.prepare('UPDATE messages SET deleted = 1 WHERE id = ?').run(row.id);
        index(row.id, '');
      }
      return { type: event.type, interface: chat, message: messageById(chat.project, row.id)!, by };
    }).immediate();
  };

  /** The only way in. Anything from a chat that isn't registered, or a project that isn't live, stops here unsaved. */
  const receive = (adapter: Adapter, event: Incoming): Promise<void> => {
    const { address: chatId } = sameAddress({ platform: adapter.platform, address: event.chat });
    const find = () => {
      const row = db.prepare('SELECT * FROM interfaces WHERE adapter = ? AND chat = ? AND removed = 0').get(adapter.id, chatId);
      if (!row) return undefined;
      const chat = toInterface(row);
      return live(chat) ? chat : undefined;
    };
    if (event.from.address === adapter.address || !find()) return Promise.resolve();
    const key = `${adapter.id}|${chatId}`;
    const work = (queues.get(key) ?? Promise.resolve()).then(async () => {
      const chat = find();
      const saved = chat && await save(chat, adapter, event);
      if (!saved) return;
      for (const listener of listeners) {
        try { listener(saved); } catch (error) { console.error('chat listener failed', error); }
      }
    });
    const settled = work.catch((error) => console.error('chat event could not be saved', error));
    queues.set(key, settled);
    void settled.then(() => { if (queues.get(key) === settled) queues.delete(key); });
    return work;
  };

  /** The only way out. */
  const speakable = (project: string, interfaceId: string) => {
    const chat = byId(project, interfaceId);
    if (!chat) throw new Refused('That chat is not registered in this project, so nothing can be sent there.');
    if (!live(chat)) throw new Refused(`This project is ${projects.get(project)?.state ?? 'gone'}, so nothing can be sent to ${chat.name} until the admin publishes it.`);
    return { chat, adapter: adapterOf(chat.adapter) };
  };

  const self: Interfaces = {
    async addAdapter(adapter) {
      if (adapters.has(adapter.id)) throw new Error(`Adapter ${adapter.id} is already added.`);
      adapters.set(adapter.id, adapter);
      await adapter.start((event) => receive(adapter, event));
    },
    adapters: () => [...adapters.values()],

    async availableGroups(adapterId) {
      const used = new Set((db.prepare('SELECT chat FROM interfaces WHERE adapter = ? AND removed = 0').all(adapterId) as { chat: string }[]).map((r) => r.chat));
      return (await adapterOf(adapterId).groups()).filter((g) => !used.has(g.id)).map((g) => ({ id: g.id, name: g.name, members: g.members.length }));
    },

    register({ project, adapter: adapterId, kind, chat, name }) {
      const adapter = adapterOf(adapterId);
      if (!projects.get(project)) throw new Refused('There is no such project.');
      if (!name.trim()) throw new Refused('Give the interface a name.');
      const { address } = sameAddress({ platform: adapter.platform, address: chat });
      if (kind === 'direct' && !projects.people(project).byAccount({ platform: adapter.platform, address })) {
        throw new Refused('Add this number to someone in the project first, so the bot knows who it is talking to.');
      }
      const base = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || kind;
      return db.transaction(() => {
        if (db.prepare('SELECT 1 FROM interfaces WHERE adapter = ? AND chat = ? AND removed = 0').get(adapterId, address)) {
          throw new Refused('That chat is already registered.');
        }
        let slug = base;
        for (let n = 2; db.prepare('SELECT 1 FROM interfaces WHERE project = ? AND slug = ? AND removed = 0').get(project, slug); n++) slug = `${base}-${n}`;
        const { lastInsertRowid } = db.prepare('INSERT INTO interfaces (project, adapter, chat, kind, name, slug) VALUES (?, ?, ?, ?, ?, ?)').run(project, adapterId, address, kind, name.trim(), slug);
        return byId(project, `i${lastInsertRowid}`)!;
      }).immediate();
    },
    addOwnLines(project) {
      const people = projects.people(project);
      const address = lineAddress(project);
      const there = new Set(self.list(project).map((c) => c.adapter));
      for (const line of Object.keys(OWN_LINES) as OwnLine[]) {
        if (there.has(line)) continue;
        people.link(people.list().find((p) => p.admin)!.id, { platform: line, address });
        self.register({ project, adapter: line, kind: 'direct', chat: address, name: OWN_LINES[line] });
      }
    },
    remove(project, id) {
      const chat = byId(project, id);
      if (chat?.builtIn) throw new Refused(`${chat.name} comes with the project and can't be removed.`);
      const others = self.list(project).filter((c) => !c.builtIn);
      if (projects.get(project)?.state === 'published' && chat && others.length === 1) throw new Refused('A published project needs at least one interface. Pause the project first.');
      db.prepare('UPDATE interfaces SET removed = 1 WHERE project = ? AND id = ?').run(project, idOf('i', id));
    },
    list: (project) => db.prepare('SELECT * FROM interfaces WHERE project = ? AND removed = 0 ORDER BY id').all(project).map(toInterface),
    get: byId,
    live,

    message: (project, id) => messageById(project, idOf('m', id)),
    history(project, interfaceId, { limit = 50, after, before } = {}) {
      const order = after === undefined ? 'DESC' : 'ASC';
      const rows = db.prepare(`SELECT * FROM (SELECT * FROM messages WHERE project = ? AND interface = ? AND id > ? AND id < ? ORDER BY id ${order} LIMIT ?) ORDER BY id`)
        .all(project, idOf('i', interfaceId), after ? idOf('m', after) : 0, before ? idOf('m', before) : Number.MAX_SAFE_INTEGER, limit);
      return rows.map(toMessage);
    },
    search(project, text, { limit = 20, interfaceId } = {}) {
      const query = anyWord(text);
      if (!query) return [];
      return db.prepare(`SELECT messages.* FROM messages_text JOIN messages ON messages.id = messages_text.rowid
        WHERE messages_text MATCH ? AND messages.project = ? AND (? IS NULL OR messages.interface = ?) ORDER BY bm25(messages_text) LIMIT ?`)
        .all(query, project, ...Array(2).fill(interfaceId === undefined ? null : idOf('i', interfaceId)), limit).map(toMessage);
    },
    contact: (project, id) => contactById(project, idOf('c', id)),
    contacts(project, interfaceId) {
      const rows = interfaceId === undefined
        ? db.prepare('SELECT * FROM contacts WHERE project = ? ORDER BY id').all(project)
        : db.prepare('SELECT * FROM contacts WHERE project = ? AND id IN (SELECT contact FROM messages WHERE interface = ?) ORDER BY id').all(project, idOf('i', interfaceId));
      return rows.map((row) => toContact(project, row));
    },
    saidBy(project, source) {
      const [id, reactor] = source.split('/') as [string, string | undefined];
      const message = messageById(project, idOf('m', id));
      if (!message || reactor === undefined) return message?.from;
      return message.reactions.find((r) => r.by && (r.by.id === reactor || r.by.person?.id === reactor))?.by ?? undefined;
    },
    sentWith: (project, fileId) => { const row = fileRow(project, fileId); return row?.message ? messageById(project, row.message) : undefined; },
    file: (project, fileId) => { const row = fileRow(project, fileId); return row && toFile(row); },
    async saveFile(project, { name, mime, data }) {
      if (data.byteLength > MAX_FILE) throw new Refused('That file is too large. The most is 20 MB.');
      const store = randomUUID();
      await files.put(store, data);
      const { lastInsertRowid } = db.prepare('INSERT INTO files (project, message, store, name, mime, size) VALUES (?, NULL, ?, ?, ?, ?)').run(project, store, name, mime, data.byteLength);
      return { id: `f${lastInsertRowid}`, name, mime, size: data.byteLength };
    },
    async readFile(project, fileId) {
      const row = fileRow(project, fileId);
      const data = row && await files.get(row.store);
      return data ? { file: toFile(row), data } : undefined;
    },

    async send(project, interfaceId, { text, replyTo }) {
      const { chat, adapter } = speakable(project, interfaceId);
      if (!text.trim()) throw new Refused('The message is empty.');
      const reply = replyTo === undefined ? undefined : db.prepare('SELECT * FROM messages WHERE project = ? AND id = ?').get(project, idOf('m', replyTo)) as any;
      if (replyTo !== undefined && reply?.interface !== idOf('i', chat.id)) throw new Refused(`${replyTo} is not a message in this chat, so it can't be replied to here.`);

      const tags: Member[] = [];
      let kept = text.trim();
      const shown = kept.replace(/@([pc][1-9]\d*)\b/g, (token, id: string) => {
        const contact = id.startsWith('c') ? contactById(project, idOf('c', id)) : undefined;
        const person = id.startsWith('p') ? projects.people(project).get(id) : contact?.person;
        const address = contact?.address ?? person?.accounts?.find((a) => a.platform === adapter.platform)?.address;
        const name = person?.name ?? contact?.name;
        if (!name) throw new Refused(`Nobody in this project has the ID ${id}.`);
        if (!address || !adapter.supports.tags) return name;
        tags.push({ address, name });
        kept = kept.replace(token, `@${seen(project, adapter.platform, { address, name: '' }).id}`);
        return `@${address}`;
      });
      const sent = await adapter.send(chat.chat, { text: shown, tags, ...(reply && adapter.supports.replies && { replyTo: reply.external }) });
      return db.transaction(() => {
        const { lastInsertRowid } = db.prepare(`INSERT INTO messages (project, interface, external, contact, text, replyTo, taggedBot, voice, at)
          VALUES (?, ?, ?, NULL, ?, ?, 0, 0, ?)`).run(project, idOf('i', chat.id), sent.id, kept, reply?.id ?? null, clock.now().toISOString());
        index(Number(lastInsertRowid), kept);
        return messageById(project, Number(lastInsertRowid))!;
      }).immediate();
    },
    async react(project, messageId, emoji) {
      const row = db.prepare('SELECT * FROM messages WHERE project = ? AND id = ?').get(project, idOf('m', messageId)) as any;
      if (!row) throw new Refused(`There is no message ${messageId} in this project.`);
      const { chat, adapter } = speakable(project, `i${row.interface}`);
      if (!adapter.supports.reactions) throw new Refused("This chat app doesn't support reactions. Send a short message instead, if one is needed.");
      await adapter.react(chat.chat, row.external, emoji);
      db.prepare('DELETE FROM reactions WHERE message = ? AND contact = ?').run(row.id, BOT);
      if (emoji) db.prepare('INSERT INTO reactions VALUES (?, ?, ?)').run(row.id, BOT, emoji);
    },

    on(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return self;
}
