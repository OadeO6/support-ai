// The look of the terminal, and the questions it can ask. Only this file and chat.ts know which library draws it.
import {
  Container, type EditorTheme, fuzzyFilter, Input, type Component, type Focusable, type MarkdownTheme, matchesKey, ProcessTerminal, type SelectItem, SelectList,
  type SelectListTheme, Spacer, type Terminal, Text, TuiMainScreen,
} from '@earendil-works/pi-tui';

const code = (on: number, off: number) => (text: string) => (process.env.NO_COLOR ? text : `\x1b[${on}m${text}\x1b[${off}m`);
export const bold = code(1, 22), dim = code(2, 22), italic = code(3, 23), accent = code(36, 39), good = code(32, 39), warn = code(33, 39);
/** Text from people and the AI can't move the cursor, change colours or set the clipboard. */
export const safe = (text: string) => text.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '');

export const listTheme: SelectListTheme = { selectedPrefix: accent, selectedText: (t) => bold(accent(t)), description: dim, scrollInfo: dim, noMatch: dim };
export const editorTheme: EditorTheme = { borderColor: dim, selectList: listTheme };
export const textTheme: MarkdownTheme = {
  heading: (t) => bold(accent(t)), link: accent, linkUrl: dim, code: warn, codeBlock: (t) => t, codeBlockBorder: dim, quote: italic, quoteBorder: dim, hr: dim,
  listBullet: accent, bold, italic, strikethrough: code(9, 29), underline: code(4, 24),
};

export type Choice<T> = { value: T; label: string; about?: string };

/** A list to pick from with the arrow keys. Typing narrows it down. */
class Picker<T> extends Container implements Focusable {
  focused = false;
  private readonly search = new Input({ prompt: '  › ', placeholder: 'Type to search', placeholderStyle: dim });
  private readonly choices: Choice<T>[];
  private readonly done: (choice: Choice<T> | undefined) => void;
  private list!: SelectList;

  constructor(title: string, choices: Choice<T>[], start: number, done: (choice: Choice<T> | undefined) => void) {
    super();
    this.choices = choices;
    this.done = done;
    this.addChild(new Text(bold(title), 1, 0));
    if (choices.length > 7) this.addChild(this.search);
    this.show(choices, start);
  }
  private show(choices: Choice<T>[], selected: number) {
    if (this.list) this.removeChild(this.list);
    const items = choices.map((c): SelectItem => ({ value: String(this.choices.indexOf(c)), label: c.label, ...(c.about && { description: c.about }) }));
    this.list = new SelectList(items, 9, { ...listTheme, noMatch: () => dim('  Nothing matches') }, { minPrimaryColumnWidth: 18, maxPrimaryColumnWidth: 44 });
    this.list.setSelectedIndex(selected);
    this.list.onSelect = (item) => this.done(this.choices[Number(item.value)]);
    this.list.onCancel = () => this.done(undefined);
    this.addChild(this.list);
  }
  handleInput(data: string) {
    const moves = ['up', 'down', 'pageUp', 'pageDown', 'enter', 'escape', 'ctrl+c'] as const;
    if (moves.some((key) => matchesKey(data, key)) || this.choices.length <= 7) { this.list.handleInput(data); return; }
    this.search.focused = true;
    this.search.handleInput(data);
    this.show(fuzzyFilter(this.choices, this.search.getValue(), (c) => `${c.label} ${c.about ?? ''}`), 0);
  }
}

/** The conversation above, and one thing at the bottom that takes what is typed: the message box, or a question. */
export class Screen {
  readonly tui: TuiMainScreen;
  readonly said = new Container();
  readonly status = new Container();
  private readonly bottom = new Container();
  private readonly terminal: Terminal;
  private home: Component | undefined;

  constructor(terminal: Terminal = new ProcessTerminal()) {
    this.terminal = terminal;
    this.tui = new TuiMainScreen(terminal);
    for (const part of [this.said, this.status, this.bottom]) this.tui.addChild(part);
    this.tui.start();
  }
  /** What is shown at the bottom when nothing is being asked. */
  setHome(home: Component, focus: Component) {
    this.home = home;
    this.swap(home, focus);
  }
  private homeFocus: Component | undefined;
  private swap(component: Component | undefined, focus = component) {
    if (component === this.home) this.homeFocus = focus;
    this.bottom.clear();
    if (component) this.bottom.addChild(component);
    this.tui.setFocus(focus ?? null);
    this.tui.requestRender();
  }
  private back() { this.asking = false; this.swap(this.home, this.homeFocus); }
  /** True while a question is open. */
  asking = false;

  add(component: Component) { this.said.addChild(component); this.said.addChild(new Spacer(1)); this.tui.requestRender(); }
  note(text: string) { this.add(new Text(text, 1, 0)); }
  clear() { this.said.clear(); this.tui.requestRender(true); }
  /** Too narrow for two columns, such as on a phone. */
  get narrow() { return this.terminal.columns < 72; }
  title(text: string) { this.terminal.setTitle(safe(text)); }

  choose<T>(title: string, choices: Choice<T>[], start = 0): Promise<T | undefined> {
    return new Promise((resolve) => {
      const picker = new Picker(title, choices, start, (choice) => { this.back(); resolve(choice?.value); });
      const box = new Container();
      this.asking = true;
      for (const part of [picker, new Text(dim('↑↓ move · Enter choose · Esc cancel'), 1, 0)]) box.addChild(part);
      this.swap(box, picker);
    });
  }
  /** `check` returns what is wrong with an answer, if anything. */
  ask(title: string, usual = '', check: (answer: string) => string | undefined = () => undefined): Promise<string | undefined> {
    return new Promise((resolve) => {
      const box = new Container();
      const input = new Input({ prompt: accent('› '), placeholder: usual, placeholderStyle: dim });
      const hint = new Text(dim(`${usual ? `Enter keeps "${usual}"` : 'Enter to continue'} · Esc cancel`), 1, 0);
      const finish = (answer: string | undefined) => { this.back(); resolve(answer); };
      input.onSubmit = (typed) => {
        const answer = typed.trim() || usual;
        const wrong = answer ? check(answer) : 'This is needed.';
        if (wrong) { hint.setText(warn(wrong)); this.tui.requestRender(); return; }
        this.said.addChild(new Text(`${good('✔')} ${dim(title)}  ${safe(answer)}`, 1, 0));
        finish(answer);
      };
      input.onEscape = () => finish(undefined);
      this.asking = true;
      for (const part of [new Text(bold(title), 1, 0), input, hint]) box.addChild(part);
      this.swap(box, input);
    });
  }
  /** Hands the whole window to another program, such as a text editor, and takes it back afterwards. */
  async lend(use: () => Promise<void>) {
    this.tui.stop();
    try { await use(); } finally { this.tui.start(); this.tui.requestRender(true); }
  }
  async stop() {
    this.bottom.clear(); this.status.clear();
    this.tui.requestRender();
    await new Promise((done) => setTimeout(done, 30));
    await this.terminal.drainInput(200, 20);
    this.tui.stop();
  }
}
