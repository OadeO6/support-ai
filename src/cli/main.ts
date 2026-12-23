// The `support` command. Help, "did you mean" and Tab completion all come from the list below.
import { Command } from 'commander';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

/** Some commands are scripts of their own, read from the command line as if run directly. */
const script = async (file: string, args: string[]) => { process.argv = [process.argv[0]!, file, ...args]; await import(file); };
const interactive = () => process.stdin.isTTY && process.stdout.isTTY;

const program = new Command('support')
  .description('Your team\'s support assistant.\n\nRun "support" on its own to talk to the bot in your default project.')
  .version(JSON.parse(readFileSync('package.json', 'utf8')).version, '-v, --version', 'show the version')
  .helpOption('-h, --help', 'show help')
  .helpCommand('help [command]', 'show help for a command')
  .showHelpAfterError('Run "support help" to see what you can do.')
  .configureHelp({ subcommandTerm: (c) => `${c.name()} ${c.usage().replace('[options]', '').trim()}`.trim() });
const examples = (...lines: [string, string][]) => `\nExamples:\n${lines.map(([line, about]) => `  ${line.padEnd(Math.max(...lines.map(([l]) => l.length)) + 2)} ${about}`).join('\n')}`;

program.commandsGroup('Talk to the bot:');
program.command('chat').usage('[project] ["question"]').argument('[words...]').description('open the chat, or ask one thing')
  .addHelpText('after', examples(['support', 'open your default project'], ['support chat camp', 'open the project called Camp'], ['support chat "what is still open?"', 'ask one thing'], ['support chat camp "what is still open?"', 'ask it in Camp']))
  .action(async (words: string[]) => {
    const { savedProjects, findProject } = await import('./settings.ts');
    const { askOnce, openChat } = await import('./chat.ts');
    // The first word can name the project. A question is quoted, so it is one word here.
    const project = words.length <= 2 ? findProject(savedProjects(), words[0])?.name : undefined;
    const question = (words.slice(project ? 1 : 0).join(' ') || (process.stdin.isTTY ? '' : readFileSync(0, 'utf8'))).trim();
    if (question) await askOnce(question, project);
    else if (!interactive()) throw new Error('The chat needs a terminal. To ask one thing, use: support chat "your question"');
    else await openChat({ ...(project && { project }) });
  });

program.command('web').description('open the pages in a browser, with the bot running')
  .option('--port <number>', 'where to find them', '4747').option('--host <address>', 'who can reach them: this computer only, unless you change it', '127.0.0.1')
  .option('--link', 'print a new link for the owner, such as for a forgotten password')
  .addHelpText('after', examples(['support web', 'start the pages and the bot'], ['support web --link', 'and print a link to set a new password']))
  .action(async (options: { port: string; host: string; link?: boolean }) => {
    const port = Number(options.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`"${options.port}" is not a port. Use a number such as 4747.`);
    await (await import('./web.ts')).openWeb({ port, host: options.host, link: options.link === true });
  });

program.commandsGroup('Projects:');
const projects = program.command('projects').description('see, make and choose projects').helpCommand(false)
  .addHelpText('after', examples(['support projects', 'list them'], ['support projects new Conference', 'make one and open it'], ['support projects default Camp', 'open Camp first from now on']))
  .action(async () => {
    const { savedProjects, defaultOf, stateText } = await import('./settings.ts');
    const list = savedProjects();
    const first = defaultOf(list);
    const wide = Math.max(0, ...list.map((p) => p.name.length));
    console.log(list.map((p) => `${p.id === first?.id ? '★' : ' '} ${p.name.padEnd(wide)}  ${stateText(p)}, bot: ${p.botName}${p.id === first?.id ? '  (default)' : ''}`).join('\n') || 'There are none yet. Run "support" to make one.');
  });
projects.command('new').argument('[name]').description('make a project and open it')
  .action(async (name?: string) => {
    if (!interactive()) throw new Error('Making a project asks a few questions, so it needs a terminal.');
    await (await import('./chat.ts')).openChat({ makeNew: true, ...(name && { project: name }) });
  });
projects.command('default').argument('<name>').description('choose which project opens first')
  .action(async (name: string) => {
    const { savedProjects, findProject, setDefault } = await import('./settings.ts');
    const list = savedProjects();
    const project = findProject(list, name);
    if (!project) throw new Error(`There is no project called "${name}".${list.length ? ` You have: ${list.map((p) => p.name).join(', ')}` : ''}`);
    setDefault(project);
    console.log(`${project.name} now opens first.`);
  });

program.commandsGroup('AI accounts:');
program.command('models').argument('[model]').description('choose the AI model')
  .addHelpText('after', examples(['support models', 'pick from a list'], ['support models anthropic/claude-sonnet-5-6', 'choose directly']))
  .action(async (name?: string) => {
    const { allModels, readOrder, saveOrder } = await import('./config.ts');
    const { withFirst } = await import('./settings.ts');
    const available = [...await allModels().getAvailable()];
    if (available.length === 0) throw new Error('No AI account is connected yet. Run: support login');
    const names = available.map((m) => `${m.provider}/${m.id}`);
    const now = readOrder()[0];
    let chosen = name;
    if (!name && !interactive()) { console.log(names.map((n) => `${n === now ? '★' : ' '} ${n}`).join('\n')); return; }
    if (!name) {
      const { Screen } = await import('./ui.ts');
      const screen = new Screen();
      chosen = await screen.choose('Which model should the bot use?', available.map((m, i) => ({ value: names[i]!, label: m.name || m.id, about: names[i]! })), Math.max(0, names.indexOf(now ?? '')));
      await screen.stop();
      if (!chosen) return;
    }
    if (!names.includes(chosen!)) throw new Error(`"${chosen}" isn't one of your models. Run "support models" to see them.`);
    saveOrder(withFirst(readOrder(), chosen!));
    console.log(`The bot uses ${readOrder().join(', then ')}.`);
  });
program.command('login').argument('[account]').description('connect an AI account')
  .addHelpText('after', examples(['support login', 'choose from every account'], ['support login claude', 'connect Claude']))
  .action((account?: string) => script('./login.ts', account ? [account] : []));
program.command('accounts').argument('[models...]').option('--sign-out <account>', 'forget a login').description('see the models in use, or set their order')
  .action((names: string[], options: { signOut?: string }) => script('./accounts.ts', options.signOut ? ['--sign-out', options.signOut] : names));

program.commandsGroup('Testing:');
program.command('practice').description('play anyone in a made-up camp').action(() => script('../../tests/live/practice.ts', []));
program.command('try').usage('[learn | owner | interviews | corrections | numbers] [options]').argument('[what...]').description('play the test stories with a real AI')
  .option('--times <n>', 'play each several times').option('--model <name>', 'use another model').option('--details', 'show every step')
  .action((what: string[], o: { times?: string; model?: string; details?: boolean }) => script('./try.ts', [...what, ...(o.times ? ['--times', o.times] : []), ...(o.model ? ['--model', o.model] : []), ...(o.details ? ['--details'] : [])]));
program.command('test').description('check the code').action(() => {
  process.exitCode = spawnSync(process.execPath, ['--test', '--test-force-exit', '--test-timeout=20000', '--test-concurrency=4', 'tests/**/*.test.ts'], { stdio: 'inherit' }).status ?? 1;
});

program.commandsGroup('This computer:');
const COMPLETION = `# Tab completion for the support command. Made by: support install
_support() {
  local cur="\${COMP_WORDS[COMP_CWORD]}" line
  COMPREPLY=()
  while IFS= read -r line; do COMPREPLY+=("$line"); done < <("\${COMP_WORDS[0]}" __complete "\${COMP_WORDS[@]:1:COMP_CWORD}" 2>/dev/null)
  type __ltrimcolon_completions &>/dev/null && __ltrimcolon_completions "$cur"
}
complete -o nosort -F _support support
`;
program.command('install').description('use "support" from any folder, with Tab completion')
  .action(() => {
    const target = join(import.meta.dirname, '..', '..', 'support');
    const link = join(homedir(), '.local', 'bin', 'support');
    const completion = join(process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), 'bash-completion', 'completions', 'support');
    const there = lstatSync(link, { throwIfNoEntry: false });
    if (there && !(there.isSymbolicLink() && (!existsSync(link) || realpathSync(link) === realpathSync(target)))) throw new Error(`Something else is already at ${link}${there.isSymbolicLink() ? `, pointing to ${readlinkSync(link)}` : ''}. Nothing was changed.`);
    mkdirSync(dirname(link), { recursive: true });
    if (there) rmSync(link);
    symlinkSync(target, link);
    chmodSync(target, 0o755);
    mkdirSync(dirname(completion), { recursive: true });
    writeFileSync(completion, COMPLETION);
    console.log(`Done. Type "support" in any folder, and press Tab to complete.\n  ${link}\n  ${completion}`);
    if (!(process.env.PATH ?? '').split(':').includes(dirname(link))) console.log(`Add ${dirname(link)} to your PATH first.`);
  });

/** What could come next. The last word is the one being typed. */
async function complete(words: string[]): Promise<string[]> {
  const typed = words.at(-1) ?? '';
  const quoted = /^["']/.test(typed);
  const start = typed.replace(/^["']/, '').replace(/\\(.)/g, '$1').toLowerCase();
  let command: Command = program;
  let place = 0;
  for (const word of words.slice(0, -1)) {
    const next = command.commands.find((c) => c.name() === word);
    if (next) command = next; else if (!word.startsWith('-')) place++;
  }
  const names = async () => (await import('./settings.ts')).savedProjects().map((p) => p.name);
  const models = async () => [...await (await import('./config.ts')).allModels().getAvailable()].map((m) => `${m.provider}/${m.id}`);
  const values: Record<string, () => Promise<string[]> | string[]> = {
    support: names, chat: names, default: names, models, accounts: models, try: () => ['learn', 'owner'], help: () => program.commands.map((c) => c.name()),
    login: async () => ['claude', 'copilot', ...(await import('./config.ts')).allModels().getProviders().map((p) => p.id)],
  };
  const options = [...command.options.map((o) => o.long!), '--help'];
  const list = start.startsWith('-') ? options : place > 0 && !['accounts', 'try'].includes(command.name()) ? [] : [...command.commands.map((c) => c.name()), ...(command === program ? ['help'] : await values[command.name()]?.() ?? [])];
  return [...new Set(list)].filter((v) => v.toLowerCase().startsWith(start)).map((v) => (quoted ? v : v.replace(/([\s'"()&])/g, '\\$1')));
}

const args = process.argv.slice(2);
try {
  if (args[0] === '__complete') console.log((await complete(args.slice(1))).join('\n'));
  // Nothing opens the chat, and a sentence is a question for the bot.
  else if (args.length === 0 || /\s/.test(args[0]!)) await program.parseAsync(['chat', ...args], { from: 'user' });
  else await program.parseAsync(args, { from: 'user' });
} catch (error) {
  console.log((error as Error).message);
  process.exitCode = 1;
}
if (['chat', 'projects', 'models'].includes(args[0] ?? 'chat') || /\s/.test(args[0] ?? '')) process.exit();
