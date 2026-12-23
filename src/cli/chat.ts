// The terminal: where a project's admin talks to the bot. This is the real system, and everything is kept between visits.
import {
  Container, Editor, fuzzyFilter, isKeyRelease, Loader, Markdown, matchesKey, Spacer, Text,
  type AutocompleteItem, type AutocompleteProvider,
} from '@earendil-works/pi-tui';
import { spawn } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, extname, join, resolve } from 'node:path';
import { openApp, type App } from '../app.ts';
import type { IncomingFile, Interface } from '../interfaces/index.ts';
import { advice, docTitle, draftText, type Draft } from '../knowledge/index.ts';
import type { Project } from '../projects/index.ts';
import { filesFor, home, TYPES } from './complete.ts';
import { DATA, loadModels, saveOrder } from './config.ts';
import { defaultOf, findProject, setDefault, shortModel, stateText, withFirst } from './settings.ts';
import { accent, bold, dim, editorTheme, good, safe, Screen, textTheme, warn } from './ui.ts';

const TEMPLATE = 'templates/camp';
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const adminOf = (app: App, project: string) => app.projects.people(project).list().find((p) => p.admin)!;
const terminalOf = (app: App, project: string) => app.interfaces.list(project).find((c) => c.builtIn)!;

async function start(): Promise<App> {
  const { models, order } = await loadModels();
  // Every line typed here is meant to be answered, so it doesn't wait for more.
  const app = openApp({ dataFolder: DATA, models, modelOrder: order, engine: { settleMs: 300, maxWaitMs: 2_000 } });
  // Technical trouble goes to a file, not into the conversation.
  console.error = (...parts: unknown[]) => appendFileSync(join(DATA, 'errors.log'), `${new Date().toISOString()} ${parts.map((p) => (p instanceof Error ? p.stack : String(p))).join(' ')}\n`, { mode: 0o600 });
  return app;
}
const stop = (app: App) => Promise.race([app.close(), pause(15_000)]);

/** Asks one thing and prints only the answer, so it can be used in scripts. */
export async function askOnce(question: string, project?: string): Promise<void> {
  const app = await start();
  try {
    const projects = app.projects.list();
    const chosen = project ? findProject(projects, project) : defaultOf(projects);
    if (!chosen) throw new Error(projects.length ? `There is no project called "${project}". You have: ${projects.map((p) => p.name).join(', ')}` : 'There is no project yet. Run "support" to make one.');
    let heard = 0;
    app.terminal.watch(chosen.id, (text) => { heard++; console.log(safe(text)); });
    app.engine.start();
    await app.terminal.say(chosen.id, adminOf(app, chosen.id).name, question);
    const here = terminalOf(app, chosen.id);
    for (let still = 0; app.engine.busy() && still < 12; still = app.engine.thinking(here) ? 0 : still + 1) await pause(150);
    if (heard === 0) throw new Error("The AI didn't answer. Your question is saved, and it will be answered next time you open the chat.");
  } finally { await stop(app); }
}

export async function openChat(options: { project?: string; makeNew?: boolean }): Promise<void> {
  const app = await start();
  const screen = new Screen();
  try { await conversation(app, screen, options); } finally {
    await screen.stop();
    await stop(app);
  }
}

/** Splits '"my receipt.pdf" is this ok?' into the file and the message. */
function readFile(rest: string): { file: IncomingFile; text: string } {
  const match = rest.match(/^(?:"([^"]+)"|'([^']+)'|((?:\\.|\S)+))\s*(.*)$/s);
  const path = home((match?.[1] ?? match?.[2] ?? match?.[3] ?? '').replace(/\\(.)/g, '$1'));
  if (!path) throw new Error('Say which file, such as /file receipt.pdf is this valid?');
  const full = resolve(process.env.SUPPORT_CWD ?? '.', path);
  const mime = TYPES[extname(full).toLowerCase()];
  if (!mime) throw new Error(`It can read ${Object.keys(TYPES).map((t) => t.slice(1)).join(', ')} files.`);
  let data: Buffer;
  try { data = readFileSync(full); } catch { throw new Error(`There is no file at ${full}`); }
  return { file: { name: basename(full), mime, read: async () => data }, text: match?.[4]?.trim() ?? '' };
}

/** Whoever makes a project becomes its admin, and its terminal comes with it. */
async function makeProject(app: App, screen: Screen, wanted = ''): Promise<{ project: Project; together: boolean } | undefined> {
  const others = app.projects.list();
  const me = others[0] && adminOf(app, others[0].id);
  const taken = (title: string) => (findProject(others, title) ? 'There is already a project with that name.' : undefined);
  const name = me?.name ?? await screen.ask('What is your name?');
  if (!name) return undefined;
  const title = wanted && !taken(wanted) ? wanted : await screen.ask('What is the project called?', others.length ? '' : 'Camp', taken);
  if (!title) return undefined;
  const botName = await screen.ask('What should the bot be called?', `${title} Helper`);
  if (!botName) return undefined;
  const from = await screen.choose('What should its instructions start from?', [
    { value: 'camp', label: "The camp's draft", about: 'Ticket support for a camp, ready to adjust' },
    { value: 'together', label: 'Work them out together', about: 'It asks what you need, then writes a draft' },
    { value: 'empty', label: 'Nothing for now', about: 'It learns from what you tell it' },
  ], others.length ? 1 : 0);
  if (!from) return undefined;
  const project = app.projects.create({ name: title, botName }, { name, about: me?.about ?? 'Owner of the project', ...(me?.userId && { id: me.userId }) });
  if (from === 'camp') {
    const files = (readdirSync(TEMPLATE, { recursive: true }) as string[]).filter((file) => file.endsWith('.md'));
    app.knowledge(project.id).load(Object.fromEntries(files.map((file) => [file, readFileSync(join(TEMPLATE, file), 'utf8')])), { actor: { kind: 'person', personId: adminOf(app, project.id).id }, source: 'terminal' });
  }
  return { project, together: from === 'together' };
}

const PARTED = /^=====\s*(.+?)\s*=====$/m;
/** All of a draft as one text, to change by hand, and back. */
export const toEdit = (docs: Draft['docs']) => `Change anything below, then save and close. Keep the lines with =====. Emptying a part removes that text.\n\n${Object.keys(docs).sort().map((path) => `===== ${path} =====\n${docs[path]}`).join('\n')}`;
export function fromEdit(text: string): Draft['docs'] {
  const [, ...parts] = text.replace(/\r/g, '').split(new RegExp(PARTED, 'm'));
  return Object.fromEntries(Array.from({ length: parts.length / 2 }, (_, i) => [parts[i * 2]!, parts[i * 2 + 1]!]));
}
/** Opens the person's own text editor. */
async function editByHand(text: string): Promise<string> {
  const folder = mkdtempSync(join(tmpdir(), 'support-draft-'));
  const file = join(folder, 'draft.md');
  try {
    writeFileSync(file, text, { mode: 0o600 });
    const [program = 'nano', ...args] = (process.env.VISUAL || process.env.EDITOR || 'nano').split(/\s+/);
    await new Promise<void>((done, fail) => {
      const child = spawn(program, [...args, file], { stdio: 'inherit' });
      child.on('error', () => fail(new Error(`The text editor "${program}" could not be opened. Set EDITOR to the one you use.`)));
      child.on('exit', (code) => (code === 0 ? done() : fail(new Error('The editor was closed with a problem, so nothing was changed.'))));
    });
    return readFileSync(file, 'utf8');
  } finally { rmSync(folder, { recursive: true, force: true }); }
}

const TOGETHER = 'Help me work out your instructions.';

type Command = {
  name: string; about: string; group: 'This project' | 'Projects' | 'Chat';
  /** What can follow it, such as '[name]'. */
  hint?: string;
  aliases?: string[];
  run: (rest: string) => unknown;
  complete?: (typed: string) => AutocompleteItem[] | Promise<AutocompleteItem[]>;
};

/** The whole visit, until the person leaves. The folder and saving are given, so it can be tested. */
export async function conversation(app: App, screen: Screen, options: { project?: string; makeNew?: boolean }, folder = DATA, saveModels = saveOrder, edit = editByHand): Promise<void> {
  let here!: { project: Project; chat: Interface; name: string };
  let heard = 0;
  let waiting: { since: number; heard: number; still: number } | undefined;
  let spinner: Loader | undefined;
  let leaving = false;
  let leave = () => {};
  const left = new Promise<void>((done) => { leave = done; });
  const elsewhere = new Map<string, number>();
  const projects = () => app.projects.list().filter((p) => p.state !== 'archived');

  const editor = new Editor(screen.tui, editorTheme, { paddingX: 1 });
  editor.setAutocompleteMaxVisible(9);
  const footer = new Text('', 1, 0);
  const box = new Container();
  for (const part of [editor, footer]) box.addChild(part);

  const showFooter = (instead?: string) => {
    if (!here) return;
    const { project } = here;
    const unread = [...elsewhere].flatMap(([id, n]) => (n ? [`${app.projects.get(id)?.name}: ${n} new`] : []));
    const parts = [bold(project.name), ...(projects().length > 1 && defaultOf(projects(), folder)?.id === project.id ? ['default'] : []), stateText(project), shortModel(app.accounts.order()[0]!), ...(Object.keys(app.knowledge(project.id).draft()?.docs ?? {}).length ? [warn('draft: /draft')] : []), ...unread.map(warn)];
    footer.setText(instead ?? dim(`${parts.join(' · ')} · / for commands`));
    screen.tui.requestRender();
  };
  const showMine = (text: string) => screen.add(new Text(`${accent('❯')} ${safe(text)}`, 1, 0));
  const showBot = (text: string) => {
    const part = new Container();
    for (const line of [new Text(`${good('●')} ${bold(safe(here.project.botName))}`, 1, 0), new Markdown(safe(text), 3, 0, textTheme)]) part.addChild(line);
    screen.add(part);
  };
  const watch = (project: Project) => app.terminal.watch(project.id, (text) => {
    if (here?.project.id === project.id) { heard++; showBot(text); showFooter(); return; }
    elsewhere.set(project.id, (elsewhere.get(project.id) ?? 0) + 1);
    showFooter();
  });

  const go = (project: Project) => {
    here = { project, chat: terminalOf(app, project.id), name: adminOf(app, project.id).name };
    elsewhere.delete(project.id);
    waiting = undefined;
    screen.title(`${project.name} · ${project.botName}`);
    const only = { draft: 'It works only here until you publish the project.', paused: 'The project is paused, so it works only here.' }[project.state as string];
    screen.note(`${accent('◆')} ${bold(safe(project.botName))} ${dim(`in ${safe(project.name)}`)}\n${dim(`  ${only ? `${only} ` : ''}Ask it anything, or type / for commands.`)}${app.knowledge(project.id).docs().length ? '' : `\n${dim('  It has no instructions yet.')} ${accent('/instructions')} ${dim('works them out with you.')}`}`);
    const history = app.interfaces.history(project.id, here.chat.id, { limit: 100 });
    for (const m of history) if (m.from && m.text) editor.addToHistory(m.text);
    // What was said last, and anything it wrote since.
    const mine = history.findLastIndex((m) => m.from);
    for (const m of history.slice(Math.max(0, Math.min(mine, history.length - 4)))) if (m.from) showMine(m.text || m.files.map((f) => f.name).join(', ')); else showBot(m.text);
    showFooter();
  };

  const say = async (text: string, files: IncomingFile[] = []) => {
    showMine([...files.map((f) => `[${f.name}]`), text].filter(Boolean).join(' '));
    waiting = { since: Date.now(), heard, still: 0 };
    await app.terminal.say(here.project.id, here.name, text, files);
  };
  /** Shows that it is thinking until it answers. If the AI can't be reached the engine keeps trying, so this stops waiting. */
  const look = () => {
    if (!waiting) { if (spinner) { spinner.stop(); spinner = undefined; screen.status.clear(); screen.tui.requestRender(); } return; }
    waiting.still = app.engine.thinking(here.chat) ? 0 : waiting.still + 1;
    if (heard > waiting.heard) { waiting = undefined; return look(); }
    if (waiting.still > 15) {
      const run = app.engine.runs(here.project.id, here.chat.id, 1)[0];
      screen.note(dim(!run || run.error ? "The AI can't be reached right now. It keeps trying while this is open." : `It had nothing to say. Its own note: ${safe(run.note)}`));
      waiting = undefined;
      return look();
    }
    if (!spinner) { spinner = new Loader(screen.tui, accent, dim, ''); screen.status.addChild(spinner); screen.status.addChild(new Spacer(1)); }
    const seconds = Math.floor((Date.now() - waiting.since) / 1000);
    spinner.setMessage(`Thinking…${seconds > 2 ? ` ${seconds}s` : ''}`);
  };

  // ---- Commands

  const named = (name: string) => {
    const project = findProject(projects(), name);
    if (!project) throw new Error(`There is no project called "${name}". You have: ${projects().map((p) => p.name).join(', ')}`);
    return project;
  };
  const projectItems = () => projects().map((p) => ({ value: p.name, label: p.name, description: `${stateText(p)}${defaultOf(projects(), folder)?.id === p.id ? ' · default' : ''}` }));
  const create = async (name: string) => {
    const made = await makeProject(app, screen, name);
    if (!made) return;
    if (projects().length === 1) setDefault(made.project, folder);
    watch(made.project);
    go(made.project);
    if (made.together) await say(TOGETHER);
  };
  /** Shows the draft and lets the person decide. What they accept is what is on the screen. */
  const decide = async (): Promise<void> => {
    const { project } = here;
    const knowledge = app.knowledge(project.id);
    const draft = knowledge.draft();
    const paths = Object.keys(draft?.docs ?? {});
    if (!draft || paths.length === 0) { screen.note(`${draft ? 'Nothing is written yet. Keep talking, or ask it for a draft.' : 'There is no draft.'} ${dim('Say what you would like to change, or use')} ${accent('/instructions')}`); return; }
    const chats = app.interfaces.list(project.id);
    const nameOf = (slug: string) => chats.find((c) => c.slug === slug)?.name;
    screen.add(new Markdown(safe(draftText(draft, knowledge.read, nameOf)), 1, 0, textTheme));
    const problems = advice(paths, (path) => draft.docs[path] ?? knowledge.read(path));
    if (problems.length) screen.note(`${bold('Worth a look')}\n${problems.map((p) => `  ${accent('•')} ${safe(p)}`).join('\n')}`);
    const choice = await screen.choose('This is the draft. What would you like to do?', [
      { value: 'accept', label: 'Accept it', about: 'It takes effect now' },
      { value: 'talk', label: 'Leave it for now', about: 'It is kept. Say what to change, or come back later' },
      { value: 'edit', label: 'Edit it by hand', about: 'Opens your text editor' },
      { value: 'without', label: 'Leave out one change', about: 'The rest stays in the draft' },
      { value: 'drop', label: 'Throw it away', about: 'Your instructions stay as they are' },
    ], 1);
    if (!choice || choice === 'talk') return;
    const mine = { actor: { kind: 'person' as const, personId: adminOf(app, project.id).id }, source: 'terminal' };
    const same = () => knowledge.draft()?.stamp === draft.stamp;
    if (choice === 'without') {
      const list = knowledge.draftChanges();
      const words = (parts: string[]) => safe(parts.join(' ').replace(/\s+/g, ' ').slice(0, 90));
      const picked = await screen.choose('Which change should be left out?', list.map((c) => ({ value: c, label: c.now.length ? words(c.now) : `Taking out: ${words(c.was)}`, about: docTitle(c.path, nameOf) })));
      if (picked) knowledge.leaveOut(picked.path, picked.index, mine, draft.stamp);
      return decide();
    }
    if (choice === 'edit') {
      const text = toEdit(draft.docs);
      let changed = text;
      await screen.lend(async () => { changed = await edit(text); });
      if (changed === text) { screen.note(dim('Nothing was changed.')); return decide(); }
      if (!same()) throw new Error('The draft changed while you were editing, so yours was not saved. Look at it again with /draft.');
      const docs = fromEdit(changed);
      if (Object.keys(docs).length === 0) throw new Error('The lines with ===== are gone, so nothing was saved.');
      knowledge.saveDraft({ docs });
      return decide();
    }
    if (choice === 'drop') {
      if (await screen.choose('Throw the draft away? This can\'t be undone.', [{ value: false, label: 'Keep it' }, { value: true, label: 'Throw it away' }])) { knowledge.dropDraft(mine); screen.note('The draft is gone. Your instructions are as they were.'); }
    } else {
      if (!same()) throw new Error('The draft changed while you were reading. Look at it again with /draft.');
      knowledge.acceptDraft(mine, draft.stamp);
      screen.note(`${good('✔')} In effect now. ${dim('The older versions are kept.')}`);
    }
    showFooter();
  };
  const modelChoices = async () => {
    const names = new Map(app.accounts.models.getProviders().map((p) => [p.id, p.name]));
    return [...await app.accounts.models.getAvailable()].map((m) => ({ value: `${m.provider}/${m.id}`, label: m.name || m.id, about: `${names.get(m.provider) ?? m.provider} · ${m.id}` }));
  };
  const commands: Command[] = [
    { name: 'board', group: 'This project', about: 'The open issues', run: () => {
      const people = app.projects.people(here.project.id);
      const issues = app.board(here.project.id).list({ status: ['new', 'in_progress'] });
      screen.note(issues.map((i) => `${accent(`#${i.number}`)} ${bold(safe(i.title))}${i.urgent ? ` ${warn('urgent')}` : ''}\n${dim(`   from ${safe(i.submitter.name)} · ${i.assignee ? `with ${people.get(i.assignee)?.name}` : 'nobody assigned'}${i.waitingFor ? ` · waiting for ${safe(i.waitingFor)}` : ''}${i.approval === 'needed' ? ' · needs approval' : ''}`)}`).join('\n') || dim('Nothing is open.'));
    } },
    { name: 'memory', group: 'This project', about: 'What it has learned', run: () => {
      const knowledge = app.knowledge(here.project.id);
      const groups: [string, { text: string }[]][] = [
        ['Everywhere', knowledge.items('project')],
        ...knowledge.playbooks().map((b): [string, { text: string }[]] => [`Playbook: ${b.name.replaceAll('_', ' ')}`, knowledge.items(`playbook:${b.name}`)]),
        ...app.interfaces.list(here.project.id).map((c): [string, { text: string }[]] => [`In ${c.name}`, knowledge.items(`chat:${c.id}`)]),
        ...app.projects.people(here.project.id).list().map((p): [string, { text: string }[]] => [`About ${p.name}`, knowledge.items(`person:${p.id}`)]),
        ['Waiting for your yes', knowledge.waiting()],
      ];
      screen.note(groups.filter(([, items]) => items.length).map(([title, items]) => `${bold(safe(title))}\n${items.map((i) => `  ${accent('•')} ${safe(i.text)}`).join('\n')}`).join('\n') || dim('Nothing yet.'));
    } },
    { name: 'instructions', group: 'This project', hint: '[what to change]', about: 'Work out together how it should behave', run: (rest) => say(rest ? `About your instructions: ${rest}` : TOGETHER) },
    { name: 'draft', group: 'This project', about: 'See, accept or edit the draft of its instructions', run: decide },
    { name: 'file', group: 'This project', hint: '<file> [message]', about: 'Send a picture, PDF or text file', complete: (typed) => filesFor(typed, process.env.SUPPORT_CWD ?? '.'), run: (rest) => { const { file, text } = readFile(rest); return say(text, [file]); } },
    { name: 'project', group: 'Projects', hint: '[name]', aliases: ['projects', 'switch'], about: 'Switch to another project', complete: (typed) => fuzzyFilter(projectItems(), typed, (p) => p.label), run: async (rest) => {
      if (rest) return go(named(rest));
      const list = projects();
      const chosen = await screen.choose<Project | 'new'>('Switch to', [...list.map((p) => ({ value: p, label: p.name, about: projectItems().find((i) => i.value === p.name)!.description })), { value: 'new', label: '+ New project' }], list.findIndex((p) => p.id === here.project.id));
      if (chosen === 'new') await create(''); else if (chosen && chosen.id !== here.project.id) go(chosen);
    } },
    { name: 'new', group: 'Projects', hint: '[name]', about: 'Make another project', run: create },
    { name: 'default', group: 'Projects', hint: '[name]', about: 'Choose which project opens first', complete: (typed) => fuzzyFilter(projectItems(), typed, (p) => p.label), run: (rest) => {
      const project = rest ? named(rest) : here.project;
      setDefault(project, folder);
      screen.note(`${good('✔')} ${bold(safe(project.name))} now opens first.`);
      showFooter();
    } },
    { name: 'model', group: 'Chat', hint: '[name]', about: 'Choose the AI model', complete: async (typed) => fuzzyFilter(await modelChoices(), typed, (m) => `${m.label} ${m.value}`).slice(0, 50).map((m) => ({ value: m.value, label: m.label, description: m.about })), run: async (rest) => {
      const choices = await modelChoices();
      const now = app.accounts.order()[0];
      const chosen = rest ? choices.find((m) => [m.value, shortModel(m.value), m.label].some((n) => n.toLowerCase() === rest.toLowerCase()))?.value : await screen.choose('Which model?', choices, Math.max(0, choices.findIndex((m) => m.value === now)));
      if (rest && !chosen) throw new Error(`"${rest}" isn't one of your models. Type /model to see them.`);
      if (!chosen || chosen === now) return;
      app.accounts.use(withFirst(app.accounts.order(), chosen));
      saveModels(app.accounts.order());
      screen.note(`${good('✔')} Now using ${bold(shortModel(chosen))}.${app.accounts.order().length > 1 ? dim(` If it fails: ${app.accounts.order().slice(1).map(shortModel).join(', ')}.`) : ''}`);
      showFooter();
    } },
    { name: 'clear', group: 'Chat', about: 'Clear the screen. Nothing is forgotten', run: () => { screen.clear(); showFooter(); } },
    { name: 'help', group: 'Chat', about: 'Everything you can do here', run: () => {
      const wide = Math.max(...commands.map((c) => `/${c.name} ${c.hint ?? ''}`.length)) + 2;
      const row = (name: string, hint: string, about: string) => (screen.narrow ? `  ${accent(name)}${dim(` ${hint}`)}\n    ${about}` : `  ${accent(name)}${dim(` ${hint}`.padEnd(wide - name.length + 1))}${about}`);
      const groups = [...new Set(commands.map((c) => c.group))];
      const keys = [['Tab', 'complete a command, file, project or model'], ['# or @', 'pick an issue or a person'], ['↑ ↓', 'what you typed before'], ['Shift+Enter', 'a new line (or Alt+Enter)'], ['Ctrl+C', 'clear the line, or twice to leave']];
      screen.note([
        'Just type. Ask how things stand or why it did something, or tell it to do, remember or stop doing something.',
        ...groups.map((g) => `\n${bold(g)}\n${commands.filter((c) => c.group === g).map((c) => row(`/${c.name}`, c.hint ?? '', c.about)).join('\n')}`),
        `\n${bold('Keys')}\n${keys.map(([key, what]) => row(key!, '', what!)).join('\n')}`,
      ].join('\n'));
    } },
    { name: 'quit', group: 'Chat', aliases: ['exit', 'q'], about: 'Leave', run: () => leave() },
  ];

  const handle = async (line: string) => {
    const [first = ''] = line.split(/\s/, 1);
    const command = first.startsWith('/') ? commands.find((c) => [c.name, ...(c.aliases ?? [])].includes(first.slice(1).toLowerCase())) : undefined;
    try {
      if (command) await command.run(line.slice(first.length).trim());
      // A file dragged into the window arrives as its path.
      else if (/^["']?(~?\/|\.\.?\/)\S*\.\w+/.test(line)) { const { file, text } = readFile(line); await say(text, [file]); }
      else if (first.startsWith('/')) {
        const near = fuzzyFilter(commands, first.slice(1), (c) => c.name)[0] ?? commands.find((c) => c.name.startsWith(first.slice(1, 3)));
        throw new Error(`There is no ${first}.${near ? ` Did you mean /${near.name}?` : ''} Type / to see them all.`);
      } else await say(line);
    } catch (error) { screen.note(warn(safe((error as Error).message))); }
  };
  editor.onSubmit = (typed) => {
    const line = typed.trim();
    if (!line) return;
    editor.addToHistory(line);
    void handle(line);
  };

  // ---- Tab and menus

  const provider: AutocompleteProvider = {
    triggerCharacters: ['#', '@'],
    async getSuggestions(lines, row, col, { force }) {
      const before = (lines[row] ?? '').slice(0, col);
      const all = (typed: string) => fuzzyFilter(commands, typed, (c) => c.name).map((c) => ({ value: `/${c.name} `, label: `/${c.name}${c.hint && !screen.narrow ? ` ${c.hint}` : ''}`, description: c.about }));
      const result = (items: AutocompleteItem[], prefix: string) => (items.length ? { items, prefix } : null);
      if (row === 0 && before.startsWith('/')) {
        const space = before.indexOf(' ');
        if (space < 0) return result(all(before.slice(1)), before);
        const typed = before.slice(space + 1);
        const command = commands.find((c) => [c.name, ...(c.aliases ?? [])].includes(before.slice(1, space)));
        const items = await command?.complete?.(typed) ?? [];
        // Once it is typed in full, the menu closes, so Enter runs it.
        return result(items.length === 1 && items[0]!.value.toLowerCase() === typed.toLowerCase() ? [] : items, typed);
      }
      const token = before.match(/(?:^|\s)([#@][^\s#@]*)$/)?.[1];
      if (token?.startsWith('#')) {
        const issues = app.board(here.project.id).list({ status: ['new', 'in_progress'] }).map((i) => ({ value: `#${i.number} `, label: `#${i.number}`, description: safe(`${i.title}, from ${i.submitter.name}`) }));
        return result(fuzzyFilter(issues, token.slice(1), (i) => `${i.label} ${i.description}`), token);
      }
      if (token) return result(fuzzyFilter(app.projects.people(here.project.id).list(), token.slice(1), (p) => p.name).map((p) => ({ value: `${p.name} `, label: p.name, ...(p.about && { description: p.about }) })), token);
      return force && !before.trim() ? result(all(''), before) : null;
    },
    applyCompletion(lines, row, col, item, prefix) {
      const line = lines[row] ?? '';
      const changed = [...lines];
      changed[row] = line.slice(0, col - prefix.length) + item.value + line.slice(col);
      return { lines: changed, cursorLine: row, cursorCol: col - prefix.length + item.value.length };
    },
  };
  editor.setAutocompleteProvider(provider);
  let before = '';
  // After a command that takes a name or file, its choices open by themselves.
  editor.onChange = (text) => {
    const grew = text.length > before.length;
    before = text;
    if (grew && commands.some((c) => c.complete && text === `/${c.name} `)) queueMicrotask(() => editor.handleInput('\t'));
  };

  let pressed = 0;
  screen.tui.addInputListener((data) => {
    if (isKeyRelease(data) || screen.asking) return undefined;
    if (matchesKey(data, 'ctrl+d') && !editor.getText()) { leave(); return { consume: true }; }
    if (!matchesKey(data, 'ctrl+c')) return undefined;
    if (editor.getText()) { editor.setText(''); screen.tui.requestRender(); }
    else if (Date.now() - pressed < 2_000) leave();
    else { pressed = Date.now(); showFooter(dim('Press Ctrl+C again to leave')); setTimeout(() => { if (!leaving) showFooter(); }, 2_000).unref(); }
    return { consume: true };
  });

  // ---- The visit

  for (const project of projects()) watch(project);
  let together = false;
  let first = options.makeNew ? undefined : options.project ? named(options.project) : defaultOf(projects(), folder);
  if (!first) {
    screen.note(projects().length ? bold('A new project') : `${bold('Welcome.')} A few questions, and you can start talking to the bot.`);
    const made = await makeProject(app, screen, options.makeNew ? options.project : '');
    if (!made) return;
    first = made.project;
    together = made.together;
    if (projects().length === 1) setDefault(first, folder);
    watch(first);
  }
  screen.setHome(box, editor);
  app.engine.start();
  go(first);
  if (together) await say(TOGETHER);
  const looking = setInterval(look, 100);
  await left;
  leaving = true;
  clearInterval(looking);
  spinner?.stop();
}
