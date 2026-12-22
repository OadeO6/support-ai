// Talk to the bot in a project's terminal, as its admin. This is the real system, and everything is kept between visits.
//   ./support chat                            a conversation
//   ./support chat camp                       in the project called Camp, when there are several
//   ./support chat camp "what is still open?"  one question
//   ./support new                             make another project
import { appendFileSync, readFileSync, readdirSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { openApp, type App } from '../app.ts';
import type { IncomingFile, Interface } from '../interfaces/index.ts';
import type { Project } from '../projects/index.ts';
import { DATA, loadModels } from './config.ts';

const HELP = `
  Just type. Ask how things stand, why it did something, or what it would suggest. Tell it to do
  something, remember something or stop doing something.

  /board                 the open issues
  /memory                what it has learned
  /file receipt.pdf ...  send it a picture, PDF or text file, with a message if you like
  /help   /quit
`;
const TEMPLATE = 'templates/camp';
const TYPES: Record<string, string> = { '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.txt': 'text/plain', '.md': 'text/plain', '.csv': 'text/csv' };
const dim = (text: string) => `\x1b[2m${text}\x1b[0m`;
const green = (text: string) => `\x1b[32m${text}\x1b[0m`;
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

const args = process.argv.slice(2);
const makeNew = args[0] === '--new';
let app: App;
try {
  const { models, order } = await loadModels();
  // Every line typed here is meant to be answered, so it doesn't wait for more.
  app = openApp({ dataFolder: DATA, models, modelOrder: order, engine: { settleMs: 300, maxWaitMs: 2_000 } });
} catch (error) {
  console.log((error as Error).message);
  process.exit(1);
}
/** The first word can name the project. A question is quoted, so it is one word here. */
const named = args.length <= 2 ? app.projects.list().find((p) => p.name.toLowerCase() === args[0]?.trim().toLowerCase()) : undefined;
/** Asked in the command itself, or sent in from another command. */
const question = makeNew ? '' : (args.slice(named ? 1 : 0).join(' ') || (process.stdin.isTTY ? '' : readFileSync(0, 'utf8'))).trim();
// Technical trouble goes to a file, not into the conversation.
console.error = (...parts: unknown[]) => appendFileSync(join(DATA, 'errors.log'), `${new Date().toISOString()} ${parts.map((p) => (p instanceof Error ? p.stack : String(p))).join(' ')}\n`, { mode: 0o600 });

const terminal = createInterface({ input: process.stdin, output: process.stdout });
let closed = false;
const left = new Promise<void>((done) => { terminal.on('close', () => { closed = true; done(); }); });
let waiting = false;
let heard = 0;
let botName = '';
/** Prints without spoiling what is being typed. */
const print = (text: string) => {
  if (process.stdout.isTTY) process.stdout.write('\r\x1b[K');
  console.log(text);
  if (process.stdout.isTTY && !question && !waiting && !closed) terminal.prompt(true);
};
const ask = async (text: string, usual = '') => (await terminal.question(`${text}${usual ? ` [${usual}]` : ''}: `)).trim() || usual;

/** Whoever makes a project becomes its admin, and its terminal comes with it. */
async function setUp(): Promise<Project> {
  const others = app.projects.list();
  const me = others[0] && app.projects.people(others[0].id).list().find((p) => p.admin);
  console.log(`\n${others.length ? 'A new project.' : 'This is the first time, so a few quick questions.'} You can talk to the bot here at once. It works in other chats only after you connect one and publish.\n`);
  let name = '';
  while (!name) name = await ask('Your name', me?.name);
  let title = '';
  while (!title) {
    title = await ask('What is the project called?', others.length ? '' : 'Camp');
    if (others.some((p) => p.name.toLowerCase() === title.toLowerCase())) { console.log('  There is already a project with that name.'); title = ''; }
  }
  const botName = await ask('What should the bot be called?', `${title} Helper`);
  const fromCamp = /^y/i.test(await ask("Start from the camp's draft instructions? yes or no", others.length ? 'no' : 'yes'));
  const project = app.projects.create({ name: title, botName }, { name, about: 'Owner of the project', ...(me?.userId && { id: me.userId }) });
  if (fromCamp) {
    const files = (readdirSync(TEMPLATE, { recursive: true }) as string[]).filter((file) => file.endsWith('.md'));
    const admin = app.projects.people(project.id).list().find((p) => p.admin)!;
    app.knowledge(project.id).load(Object.fromEntries(files.map((file) => [file, readFileSync(join(TEMPLATE, file), 'utf8')])), { actor: { kind: 'person', personId: admin.id }, source: 'terminal' });
  }
  return project;
}

async function chooseProject(): Promise<Project> {
  const projects = app.projects.list().filter((p) => p.state !== 'archived');
  if (named) return named;
  if (makeNew || (projects.length === 0 && !question)) return setUp();
  if (projects.length === 0) throw new Error('Nothing is set up yet. Run ./support chat first.');
  if (projects.length === 1) return projects[0]!;
  const names = projects.map((p) => p.name).join(', ');
  if (question) throw new Error(`Say which project, such as: ./support chat "${projects[0]!.name}" "${question}"\nYour projects: ${names}`);
  for (;;) {
    const typed = (await ask(`Which project? ${names}`)).toLowerCase();
    const found = projects.find((p) => p.name.toLowerCase() === typed);
    if (found) return found;
  }
}

/** Shows that it is thinking until it answers. If the AI can't be reached the engine keeps trying, so this doesn't wait. */
async function answer(project: string, here: Interface) {
  if (waiting) return;
  const before = heard;
  waiting = true;
  let still = 0;
  // A single question waits for everything it has to say. In a conversation, more can arrive while you type.
  for (let i = 0; app.engine.busy() && still < 12 && (question || heard === before); i++) {
    if (process.stdout.isTTY && !question) process.stdout.write(`\r${dim(`${'·'.repeat(1 + (i % 3))}`)}\x1b[K`);
    await pause(150);
    still = app.engine.thinking() ? 0 : still + 1;
  }
  waiting = false;
  if (process.stdout.isTTY && !question) process.stdout.write('\r\x1b[K');
  if (heard > before) { if (!question && !closed) terminal.prompt(true); return; }
  const run = app.engine.runs(project, here.id, 1)[0];
  print(dim(run?.error || !run ? "The AI can't be reached right now. It will keep trying while this stays open." : `(No answer sent. Its own note: ${run.note})`));
}

function showBoard(project: string) {
  const people = app.projects.people(project);
  const issues = app.board(project).list({ status: ['new', 'in_progress'] });
  for (const i of issues) console.log(`  #${i.number} ${i.title}. From ${i.submitter.name}, ${i.assignee ? `with ${people.get(i.assignee)?.name}` : 'nobody assigned'}${i.waitingFor ? `, waiting for ${i.waitingFor}` : ''}${i.approval === 'needed' ? ', needs approval' : ''}${i.urgent ? ', urgent' : ''}`);
  console.log(issues.length ? '' : '  Nothing is open.\n');
}
function showMemory(project: string) {
  const knowledge = app.knowledge(project);
  const groups: [string, { text: string }[]][] = [
    ['Everywhere', knowledge.items('project')],
    ...knowledge.playbooks().map((b): [string, { text: string }[]] => [`Playbook: ${b.name.replaceAll('_', ' ')}`, knowledge.items(`playbook:${b.name}`)]),
    ...app.interfaces.list(project).map((c): [string, { text: string }[]] => [`In ${c.name}`, knowledge.items(`chat:${c.id}`)]),
    ...app.projects.people(project).list().map((p): [string, { text: string }[]] => [`About ${p.name}`, knowledge.items(`person:${p.id}`)]),
    ['Waiting for your yes', knowledge.waiting()],
  ];
  const kept = groups.filter(([, items]) => items.length > 0);
  for (const [title, items] of kept) console.log(`  ${title}\n${items.map((i) => `    - ${i.text}`).join('\n')}`);
  console.log(kept.length ? '' : '  Nothing yet.\n');
}

/** Splits '/file "my receipt.pdf" is this ok?' into the file and the message. */
function readFile(rest: string): { file: IncomingFile; text: string } {
  const match = rest.match(/^(?:"([^"]+)"|'([^']+)'|((?:\\.|\S)+))\s*(.*)$/s);
  const path = (match?.[1] ?? match?.[2] ?? match?.[3])?.replace(/\\(.)/g, '$1').replace(/^~/, process.env.HOME ?? '~');
  if (!path) throw new Error('Say which file, such as: /file receipt.pdf is this valid?');
  const full = resolve(process.env.SUPPORT_CWD ?? '.', path);
  const mime = TYPES[extname(full).toLowerCase()];
  if (!mime) throw new Error(`It can read ${Object.keys(TYPES).map((t) => t.slice(1)).join(', ')} files.`);
  let data: Buffer;
  try { data = readFileSync(full); } catch { throw new Error(`There is no file at ${full}`); }
  return { file: { name: basename(full), mime, read: async () => data }, text: match?.[4]?.trim() ?? '' };
}

async function close(code = 0): Promise<never> {
  terminal.close();
  await Promise.race([app.close(), pause(15_000)]);
  process.exit(code);
}

try {
  const chosen = await chooseProject();
  const project = chosen.id;
  const here = app.interfaces.list(project).find((c) => c.builtIn)!;
  const name = app.projects.people(project).list().find((p) => p.admin)!.name;
  botName = chosen.botName;
  app.terminal.watch(project, (text) => { heard++; print(question ? text : `${green(`${botName}:`)} ${text}\n`); });
  app.engine.start();
  if (question) {
    await app.terminal.say(project, name, question);
    await answer(project, here);
    await close();
  }
  const only = chosen.state === 'published' ? '' : ` · ${chosen.state === 'paused' ? 'paused' : 'not published yet'}, so it works only here`;
  console.log(`\n${green(botName)}${dim(` · ${chosen.name}${only} · /help for more, /quit to leave`)}\n`);
  // What was said last, and anything it wrote since you were last here.
  const history = app.interfaces.history(project, here.id, { limit: 30 });
  const mine = history.findLastIndex((m) => m.from);
  history.slice(Math.max(0, Math.min(mine, history.length - 4))).forEach((m) => console.log(m.from ? dim(`${name}: ${m.text}`) : `${green(`${botName}:`)} ${m.text}`));
  if (history.length) console.log();
  terminal.setPrompt(`${name}: `);
  terminal.prompt();
  let answering = Promise.resolve();
  const handle = async (typed: string) => {
    const line = typed.trim();
    const [command, rest] = line.startsWith('/') ? [line.split(/\s/, 1)[0]!, line.slice(line.split(/\s/, 1)[0]!.length).trim()] : ['', line];
    try {
      if (command === '/quit' || command === '/exit') { terminal.close(); return; }
      else if (command === '/help') console.log(HELP);
      else if (command === '/board') showBoard(project);
      else if (command === '/memory') showMemory(project);
      else if (command === '/file') { const { file, text } = readFile(rest); await app.terminal.say(project, name, text, [file]); answering = answer(project, here); return; }
      else if (command) console.log('  There is no such command. Type /help\n');
      // Not waited for, so lines pasted together are read together.
      else if (line) { await app.terminal.say(project, name, line); answering = answer(project, here); return; }
    } catch (error) { console.log(`  ${(error as Error).message}\n`); }
    if (!closed && !waiting) terminal.prompt();
  };
  let lines = Promise.resolve();
  terminal.on('line', (typed) => { lines = lines.then(() => handle(typed)); });
  await left;
  await lines;
  await answering;
} catch (error) {
  console.log((error as Error).message);
  await close(1);
}
await close();
