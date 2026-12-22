import type { Terminal } from '@earendil-works/pi-tui';
import xterm from '@xterm/headless';

export const KEYS = { enter: '\r', tab: '\t', esc: '\x1b', down: '\x1b[B', up: '\x1b[A', ctrlC: '\x03', ctrlU: '\x15' };

/** A terminal that exists only in memory. `type` presses keys, and `see` returns what a person would see. */
export function fakeTerminal(columns = 100, rows = 40) {
  const screen = new xterm.Terminal({ cols: columns, rows, disableStdin: true, allowProposedApi: true, scrollback: 500 });
  let input = (_: string) => {};
  const write = (data: string) => { screen.write(data); };
  const terminal: Terminal = {
    start: (onInput) => { input = onInput; }, stop: () => {}, drainInput: async () => {}, write, columns, rows, kittyProtocolActive: false,
    moveBy: (n) => { if (n) write(n > 0 ? `\x1b[${n}B` : `\x1b[${-n}A`); }, hideCursor: () => write('\x1b[?25l'), showCursor: () => write('\x1b[?25h'),
    clearLine: () => write('\x1b[K'), clearFromCursor: () => write('\x1b[J'), clearScreen: () => write('\x1b[2J\x1b[H'), setTitle: () => {}, setProgress: () => {}, setProgramStatus: () => {},
  };
  const see = async () => {
    await new Promise<void>((done) => { screen.write('', done); });
    const { active } = screen.buffer;
    return Array.from({ length: active.length }, (_, i) => active.getLine(i)?.translateToString(true) ?? '').join('\n');
  };
  return {
    terminal, see,
    async type(...keys: string[]) { for (const key of keys) { input(key); await new Promise((r) => setTimeout(r, 25)); } },
    async until(pattern: RegExp) {
      for (let i = 0; i < 150; i++) { if (pattern.test(await see())) return; await new Promise((r) => setTimeout(r, 20)); }
      throw new Error(`Never saw ${pattern}. The screen shows:\n${await see()}`);
    },
  };
}
