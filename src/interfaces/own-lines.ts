import { realClock, type Clock } from '../shared/time.ts';
import type { Adapter, Incoming, IncomingFile } from './api.ts';

/** The admin's own lines to the bot, by the adapter they use. Every project has both from the start, and each is a conversation of its own. */
export const OWN_LINES = { terminal: 'Terminal', web: 'Web' } as const;
export type OwnLine = keyof typeof OWN_LINES;
/** Each project has its own, so conversations about two projects never mix. */
export const lineAddress = (project: string) => `owner-${project}`;

/** To the rest of the application it is a private chat like any other. */
export function openLine(line: OwnLine, clock: Clock = realClock) {
  let receive: (event: Incoming) => Promise<void> = async () => {};
  const watching = new Map<string, Set<(text: string) => void>>();
  const id = () => `${Date.now()}-${crypto.randomUUID()}`;
  const adapter: Adapter = {
    id: line, platform: line, address: 'bot',
    // Without reactions the bot has to answer in words, which is what someone writing here expects.
    supports: { replies: false, tags: false, reactions: false, files: true },
    start: async (handler) => { receive = handler; }, stop: async () => {}, groups: async () => [],
    // With nobody watching, the message is still saved and is shown when the line is next opened.
    send: async (chat, message) => { for (const show of watching.get(chat) ?? []) show(message.text); return { id: id() }; },
    react: async () => {},
  };
  return {
    adapter,
    /** Returns how to stop watching. */
    watch(project: string, show: (text: string) => void) {
      const watchers = watching.get(lineAddress(project)) ?? new Set();
      watching.set(lineAddress(project), watchers.add(show));
      return () => { watchers.delete(show); };
    },
    /** Said twice with the same `key`, it is saved once. */
    say: (project: string, name: string, text: string, files: IncomingFile[] = [], key = id()) =>
      receive({ type: 'message', chat: lineAddress(project), from: { address: lineAddress(project), name }, id: key, text, at: clock.now().toISOString(), files }),
  };
}
