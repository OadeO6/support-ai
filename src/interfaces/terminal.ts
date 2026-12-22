import type { Adapter, Incoming, IncomingFile } from './api.ts';

export const TERMINAL = 'terminal';
/** Each project has its own, so conversations about two projects never mix. */
export const terminalAddress = (project: string) => `owner-${project}`;

/** The admin's own line to the bot in each project. To the rest of the application it is a private chat like any other. */
export function openTerminal() {
  let receive: (event: Incoming) => Promise<void> = async () => {};
  const watching = new Map<string, (text: string) => void>();
  const id = () => `${Date.now()}-${crypto.randomUUID()}`;
  const adapter: Adapter = {
    id: TERMINAL, platform: TERMINAL, address: 'bot',
    // Without reactions the bot has to answer in words, which is what someone typing here expects.
    supports: { replies: false, tags: false, reactions: false, files: true },
    start: async (handler) => { receive = handler; }, stop: async () => {}, groups: async () => [],
    // With nobody watching, the message is still saved and is shown when the terminal is next opened.
    send: async (chat, message) => { watching.get(chat)?.(message.text); return { id: id() }; },
    react: async () => {},
  };
  return {
    adapter,
    watch: (project: string, show: (text: string) => void) => { watching.set(terminalAddress(project), show); },
    say: (project: string, name: string, text: string, files: IncomingFile[] = []) =>
      receive({ type: 'message', chat: terminalAddress(project), from: { address: terminalAddress(project), name }, id: id(), text, at: new Date().toISOString(), files }),
  };
}
