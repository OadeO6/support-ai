// Play anyone in a made-up camp, to see how the bot treats them. Nothing is kept.
// The real chat with the bot is ./support chat. The simulator will replace this.
//   ./support practice
import { createInterface } from 'node:readline/promises';
import { cast, openWorld, type Actor } from './world.ts';
import { loadModels } from '../../src/cli/config.ts';

const HELP = `
This is a made-up camp for trying things out. Nothing here reaches real people or is kept.

  ada: I paid but no camp ID     write as Ada. Also: bola, grace, chief, tunde (team), lead (group lead), sam (admin)
  hello??                        write again as the same person
  /team  /support  /lead-dm      move to the team group, the support group or the lead's private chat
  /reply 3 @Tunde                reply to message 3. Tag people with @Name
  /react 3 👍                    react to message 3
  /wait 1                        let 1 minute pass, or /wait 2h
  /board                         show the issues
  /memory                        show what it has learned
  /why                           show what the bot did last, and why
  /help   /quit`;

const { models, order, perMinute: _ } = await loadModels();
const world = await openWorld(models, order);
const terminal = createInterface({ input: process.stdin, output: process.stdout });
let who: Actor = 'ada';
let where: 'support' | 'team' | 'lead-dm' = 'support';
const messages: string[] = [];
let shown = 0;
const person = (id: string | null) => (id ? world.app.projects.people(world.project).get(id)?.name ?? id : 'nobody');

function show() {
  for (const line of world.story.slice(shown)) if (line.includes(' BOT')) console.log(`\x1b[32m${line}\x1b[0m`);
  shown = world.story.length;
}
async function say(text: string, replyTo?: string) {
  const tag = (Object.keys(cast) as Actor[]).filter((a) => text.toLowerCase().includes(`@${cast[a].name.toLowerCase()}`));
  const tidy = tag.reduce((t, a) => t.replace(new RegExp(`@${cast[a].name}`, 'gi'), `@${cast[a].name}`), text);
  const number = messages.length + 1;
  console.log(`\x1b[2m  message ${number}\x1b[0m`);
  messages.push(await world.say(who, tidy, { chat: where, ...(replyTo && { replyTo }), ...(tag.length && { tag }) }));
}
const message = (n: string | undefined) => { const id = messages[Number(n) - 1]; if (!id) throw new Error(`There is no message ${n}.`); return id; };

console.log(`Using ${order[0]}.${HELP}\n`);
for (;;) {
  let line: string;
  try { line = (await terminal.question(`${where} · ${cast[who].name} > `)).trim(); } catch { break; }
  if (!line) continue;
  const [command, first, ...rest] = line.split(/\s+/);
  try {
    if (command === '/quit' || command === '/exit') break;
    else if (command === '/help') console.log(HELP);
    else if (command === '/team' || command === '/support' || command === '/lead-dm') where = command.slice(1) as typeof where;
    else if (command === '/reply') await say(rest.join(' '), message(first));
    else if (command === '/react') await world.react(who, message(first), rest[0] ?? '👍');
    else if (command === '/wait') await world.wait(Number.parseFloat(first ?? '1') * (first?.endsWith('h') ? 60 : 1));
    else if (command === '/board') {
      for (const i of world.issues()) console.log(`  #${i.number} ${i.title} | ${i.status} | ${i.submitter.name} | with ${person(i.assignee)}${i.waiting.length ? ` | waiting for ${i.waiting.map((w) => w.what).join(', ')}` : ''}${i.approval === 'none' ? '' : ` | approval ${i.approval}`}`);
      if (world.issues().length === 0) console.log('  No issues yet.');
    } else if (command === '/memory') {
      console.log(world.memory().join('\n') || '  Nothing learned yet.');
    } else if (command === '/why') {
      const run = world.runs().at(-1);
      for (const s of run?.steps ?? []) console.log(`  ${s.tool} ${JSON.stringify(s.args)}${s.refused ? `\n    refused: ${s.result}` : ''}`);
      console.log(`  Note: ${run?.note ?? 'it has done nothing yet'}`);
    } else if (command!.startsWith('/')) console.log('Unknown command. Type /help');
    else {
      const named = line.match(/^(ada|bola|grace|chief|tunde|lead|sam):\s*(.+)$/i);
      if (named) who = named[1]!.toLowerCase() as Actor;
      await say(named ? named[2]! : line);
    }
  } catch (error) { console.log(`  ${(error as Error).message}`); }
  show();
}
terminal.close();
await world.app.close();
process.exit();
