// Talk to the bot. This is the owner's private chat with the real system, and it is kept between visits.
//   ./support chat                       a conversation
//   ./support chat "what is still open?" one question
import { appendFileSync, readFileSync, readdirSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { openApp, type App } from '../app.ts';
import { OWNER, terminalChat } from '../interfaces/terminal.ts';
import type { IncomingFile, Interface } from '../interfaces/index.ts';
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

/** Asked in the command itself, or sent in from another command. */
const question = (process.argv.slice(2).join(' ') || (process.stdin.isTTY ? '' : readFileSync(0, 'utf8'))).trim();
let app: App;
try {
  const { models, order } = await loadModels();
  // Every line typed here is meant to be answered, so it doesn't wait for more.
  app = openApp({ dataFolder: DATA, models, modelOrder: order, engine: { settleMs: 300, maxWaitMs: 2_000 } });
} catch (error) {
  console.log((error as Error).message);
  process.exit(1);
}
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
const chat = terminalChat((text) => { heard++; print(question ? text : `${green(`${botName}:`)} ${text}\n`); });
await app.interfaces.addAdapter(chat.adapter);

/** The first time, the owner names the project and becomes its admin. */
async function setUp(): Promise<string> {
  const ask = async (text: string, usual = '') => (await terminal.question(`${text}${usual ? ` [${usual}]` : ''}: `)).trim() || usual;
  console.log('\nThis is the first time, so three quick questions. Nothing is connected to WhatsApp yet.\n');
  let name = '';
  while (!name) name = await ask('Your name');
  const project = app.projects.create({ name: await ask('What is the project called?', 'Camp'), botName: await ask('What should the bot be called?', 'Camp Helper') }, { name, about: 'Owner of the project' });
  const files = (readdirSync(TEMPLATE, { recursive: true }) as string[]).filter((file) => file.endsWith('.md'));
  const admin = app.projects.people(project.id).list()[0]!;
  app.knowledge(project.id).load(Object.fromEntries(files.map((file) => [file, readFileSync(join(TEMPLATE, file), 'utf8')])), { actor: { kind: 'person', personId: admin.id }, source: 'terminal' });
  return project.id;
}

async function openChat(): Promise<{ project: string; here: Interface; name: string }> {
  const projects = app.projects.list();
  if (projects.length === 0 && question) throw new Error('Nothing is set up yet. Run ./support chat first.');
  const project = projects[0]?.id ?? await setUp();
  const people = app.projects.people(project);
  const admin = people.list().find((p) => p.admin)!;
  people.link(admin.id, { platform: 'terminal', address: OWNER });
  const here = app.interfaces.list(project).find((c) => c.adapter === 'terminal') ?? app.interfaces.register({ project, adapter: 'terminal', kind: 'direct', chat: OWNER, name: 'Admin chat' });
  const { state, alertsTo } = app.projects.get(project)!;
  if (!alertsTo) app.projects.update(project, { alertsTo: here.id });
  if (state === 'draft') app.projects.setState(project, 'published');
  return { project, here, name: admin.name };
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
  const { project, here, name } = await openChat();
  botName = app.projects.get(project)!.botName;
  app.engine.start();
  if (question) {
    await chat.say(name, question);
    await answer(project, here);
    await close();
  }
  const earlier = app.interfaces.history(project, here.id, { limit: 4 });
  console.log(`\n${green(botName)}${dim(` · ${app.projects.get(project)!.name} · /help for more, /quit to leave`)}\n`);
  for (const m of earlier) console.log(dim(`${m.from ? name : botName}: ${m.text}`));
  if (earlier.length) console.log();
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
      else if (command === '/file') { const { file, text } = readFile(rest); await chat.say(name, text, [file]); answering = answer(project, here); return; }
      else if (command) console.log('  There is no such command. Type /help\n');
      // Not waited for, so lines pasted together are read together.
      else if (line) { await chat.say(name, line); answering = answer(project, here); return; }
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
