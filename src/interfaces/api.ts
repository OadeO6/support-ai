// What a chat app must provide, and what the rest of the application gets in return.
// Nothing outside an adapter knows which app a message came from.
import type { Person } from '../projects/api.ts';

// ---- Adapters

export type Supports = { replies: boolean; tags: boolean; reactions: boolean; files: boolean };
export type Member = { address: string; name: string };
export type Group = { id: string; name: string; members: Member[] };
export type IncomingFile = { name: string; mime: string; read: () => Promise<Uint8Array> };

/** `chat` is the group's ID, or the other person's address in a direct chat. `at` is ISO time. */
export type Incoming = { chat: string; from: Member; at: string } & (
  | { type: 'message'; id: string; text: string; replyTo?: string; tags?: string[]; files?: IncomingFile[]; voice?: boolean }
  | { type: 'reaction'; to: string; emoji: string | null }
  | { type: 'edit'; id: string; text: string }
  | { type: 'delete'; id: string }
);

export type Outgoing = {
  /** Tags appear in the text as @<address>, and are listed in `tags`. */
  text: string;
  tags: Member[];
  replyTo?: string;
  file?: { name: string; mime: string; data: Uint8Array };
};

/** One login on one chat app. Two numbers on the same app are two adapters. */
export interface Adapter {
  readonly id: string;
  /** How accounts are matched to people. The simulator also uses 'whatsapp', so nothing downstream differs. */
  readonly platform: string;
  readonly supports: Supports;
  /** The bot's own address. */
  readonly address: string;
  start(receive: (event: Incoming) => Promise<void>): Promise<void>;
  stop(): Promise<void>;
  /** Groups the bot has been added to. Used only to let an admin pick one. */
  groups(): Promise<Group[]>;
  send(chat: string, message: Outgoing): Promise<{ id: string }>;
  react(chat: string, messageId: string, emoji: string | null): Promise<void>;
}

// ---- Interfaces

export type Interface = {
  id: string;
  project: string;
  adapter: string;
  /** The app the chat is on, as people's accounts name it. */
  platform: string;
  chat: string;
  kind: 'group' | 'direct';
  name: string;
  /** Used for file and instruction folder names, such as 'support-group'. Unique in the project. */
  slug: string;
  /** One of the admin's own lines, the web or the terminal. It comes with the project, can't be removed, and works before publishing and while paused. */
  builtIn: boolean;
};

/** Someone seen in a chat. `id` never changes; `person` appears once their number is linked to someone in the project. */
export type Contact = { id: string; name: string; platform: string; address: string; person?: Person };

export type StoredFile = { id: string; name: string; mime: string; size: number };

export type Message = {
  /** Short ID such as 'm870', used by the AI, the log and the issue memory. */
  id: string;
  interfaceId: string;
  /** Null when the bot sent it. */
  from: Contact | null;
  text: string;
  replyTo: string | null;
  taggedBot: boolean;
  voice: boolean;
  files: StoredFile[];
  reactions: { by: Contact | null; emoji: string }[];
  at: string;
  edited: boolean;
  deleted: boolean;
};

export type ChatEvent =
  | { type: 'message' | 'edit' | 'delete'; interface: Interface; message: Message; by: Contact }
  | { type: 'reaction'; interface: Interface; message: Message; by: Contact; emoji: string | null };

export interface Interfaces {
  addAdapter(adapter: Adapter): Promise<void>;
  adapters(): Adapter[];
  /** Groups the bot is in that no project uses yet. */
  availableGroups(adapterId: string): Promise<{ id: string; name: string; members: number }[]>;

  register(input: { project: string; adapter: string; kind: 'group' | 'direct'; chat: string; name: string }): Interface;
  /** Gives a project the lines only its admin uses, if it doesn't have them yet. */
  addOwnLines(project: string): void;
  remove(project: string, id: string): void;
  list(project: string): Interface[];
  get(project: string, id: string): Interface | undefined;
  /** Whether the bot may listen and speak there now, given the project's state. */
  live(chat: Interface): boolean;

  message(project: string, id: string): Message | undefined;
  /** Oldest first. The latest ones, or with `after`, the ones that came right after it. */
  history(project: string, interfaceId: string, options?: { limit?: number; after?: string; before?: string }): Message[];
  search(project: string, text: string, options?: { limit?: number; /** Only what was said in this chat. */ interfaceId?: string | undefined }): Message[];
  contact(project: string, id: string): Contact | undefined;
  contacts(project: string, interfaceId?: string): Contact[];
  /** Who stands behind a source: whoever wrote 'm870', or for 'm870/c17' whoever reacted to it. Null for the bot. */
  saidBy(project: string, source: string): Contact | null | undefined;
  file(project: string, fileId: string): StoredFile | undefined;
  /** The message a file came with. A file added on a page has none. */
  sentWith(project: string, fileId: string): Message | undefined;
  /** Keeps a file someone added on a page, which has no message. */
  saveFile(project: string, file: { name: string; mime: string; data: Uint8Array }): Promise<StoredFile>;
  readFile(project: string, fileId: string): Promise<{ file: StoredFile; data: Uint8Array } | undefined>;

  /** `text` may tag people as @p2 or @c17. Refused unless the interface is registered and live. */
  send(project: string, interfaceId: string, message: { text: string; replyTo?: string }): Promise<Message>;
  react(project: string, messageId: string, emoji: string | null): Promise<void>;

  /** Called after an event in a live chat is saved. */
  on(listener: (event: ChatEvent) => void): () => void;
}
