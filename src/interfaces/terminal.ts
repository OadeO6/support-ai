import type { Adapter, Incoming, IncomingFile } from './api.ts';

/** The address of whoever uses this machine's terminal. It is linked to the project's admin. */
export const OWNER = 'owner';

/** The owner's own line to the bot. To the rest of the application it is a private chat like any other. */
export function terminalChat(show: (text: string) => void) {
  let receive: (event: Incoming) => Promise<void> = async () => {};
  const id = () => `${Date.now()}-${crypto.randomUUID()}`;
  const adapter: Adapter = {
    id: 'terminal', platform: 'terminal', address: 'bot',
    // Without reactions the bot has to answer in words, which is what someone typing here expects.
    supports: { replies: false, tags: false, reactions: false, files: true },
    start: async (handler) => { receive = handler; }, stop: async () => {}, groups: async () => [],
    send: async (_chat, message) => { show(message.text); return { id: id() }; },
    react: async () => {},
  };
  return {
    adapter,
    say: (name: string, text: string, files: IncomingFile[] = []) =>
      receive({ type: 'message', chat: OWNER, from: { address: OWNER, name }, id: id(), text, at: new Date().toISOString(), files }),
  };
}
