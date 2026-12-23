// What one run may see of its project. Everything the AI reads goes through here, so what was said or learned in one chat
// can't come out in another, whatever someone talks the AI into. Issues are the same in every chat, with their notes and files.
import type { Board, LogEntry } from '../board/index.ts';
import type { Interface, Interfaces, Message, StoredFile } from '../interfaces/index.ts';
import type { Knowledge, MemoryItem, Place } from '../knowledge/index.ts';
import type { ProjectPeople } from '../projects/index.ts';
import { personIn } from './places.ts';

export type Sight = ReturnType<typeof sightOf>;

export function sightOf({ project, chat, interfaces, knowledge, board, people, toldIn, lookingBack }: {
  project: string; chat: Interface; interfaces: Interfaces; knowledge: Knowledge; board: Board; people: ProjectPeople;
  /** The messages that told people about something learned, or asked a yes for it. */
  toldIn: (item: string) => string[];
  lookingBack: boolean;
}) {
  /** The admin may see everything in their project, where they are alone with the bot. */
  const withAdmin = !lookingBack && personIn(chat, people)?.admin === true;
  const mayHear = (interfaceId: string | undefined) => withAdmin || interfaceId === chat.id;
  /** 'm870', or 'm870/c17' for a reaction to it. */
  const said = (source: string) => interfaces.message(project, source.split('/')[0]!);
  const saidHere = (source: string) => mayHear(said(source)?.interfaceId);
  const mayRead = (place: Place) => withAdmin || !place.startsWith('chat:') || place === `chat:${chat.id}`;
  /** What waits for a yes matters where it was said and where it is asked. Elsewhere it isn't in effect, so there is nothing to know. */
  const known = (item: MemoryItem) => mayRead(item.place) && (item.state !== 'proposed' || saidHere(item.source) || toldIn(item.id).some(saidHere));
  const visible = (items: MemoryItem[]) => items.filter(known);

  const self = {
    withAdmin,
    /** The chats it may look into. */
    chats: () => interfaces.list(project).filter((c) => mayHear(c.id)),
    message: (source: string): Message | undefined => (saidHere(source) ? said(source) : undefined),
    history: (interfaceId: string, options: Parameters<Interfaces['history']>[2]): Message[] => (mayHear(interfaceId) ? interfaces.history(project, interfaceId, options) : []),
    search: (words: string, limit: number) => interfaces.search(project, words, { limit, interfaceId: withAdmin ? undefined : chat.id }),
    /** A file is seen where it was sent. Once it is on an issue it belongs to the issue. */
    file: (id: string): StoredFile | undefined => (mayHear(interfaces.sentWith(project, id)?.interfaceId) || board.hasFile(id) ? interfaces.file(project, id) : undefined),
    readFile: async (id: string) => (self.file(id) ? interfaces.readFile(project, id) : undefined),
    items: (place: Place) => (mayRead(place) ? knowledge.items(place) : []),
    item: (id: string) => visible([knowledge.item(id)].filter((i) => i !== undefined))[0],
    searchItems: (words: string, limit: number) => visible(knowledge.searchItems(words, limit)),
    waiting: () => visible(knowledge.waiting()),
    /** The project's texts and those of this chat. What the admin wrote for another chat can be about the people in it. */
    text: (path: string) => { const place = path.match(/^interfaces\/([^/]+)\//)?.[1]; return withAdmin || place === undefined || place === chat.slug ? knowledge.read(path) : undefined; },
    /** What happened to an issue. That it said something elsewhere is shown, but not the words. */
    log: (issue: number): LogEntry[] => board.log(issue).filter((e) => e.action !== 'memory').map((entry) => {
      const { text, ...rest } = (entry.action === 'said' ? entry.after : {}) as { text?: string; message?: string };
      return text === undefined || (rest.message && saidHere(rest.message)) ? entry : { ...entry, after: rest };
    }),
  };
  return self;
}
