// Connects any AI account Pi supports, by signing in to a plan or with a key.
//   ./support login            choose from the list
//   ./support login openai     go straight to one
import type { AuthInteraction } from '@earendil-works/pi-ai';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { choices, type Choice } from './accounts-list.ts';
import { allModels, PRIVATE, readOrder, saveOrder, SUGGESTED } from './config.ts';

let hidden = false;
const output = new Writable({ write(chunk, _encoding, done) { if (!hidden) process.stdout.write(chunk); done(); } });
const terminal = createInterface({ input: process.stdin, output, terminal: true });
const ask = async (question: string, options: { secret?: boolean; signal?: AbortSignal | undefined } = {}) => {
  const answer = terminal.question(question, options.signal ? { signal: options.signal } : {});
  // Keys are not shown while they are pasted.
  hidden = options.secret === true;
  try { return (await answer).trim(); } finally { if (hidden) process.stdout.write('\n'); hidden = false; }
};
const pick = async <T>(items: T[], show: (item: T) => string, question: string, preferred?: T): Promise<T> => {
  items.forEach((item, i) => console.log(`${String(i + 1).padStart(3)}. ${show(item)}${item === preferred ? '  (suggested)' : ''}`));
  for (;;) {
    const answer = await ask(`\n${question}${preferred === undefined ? '' : ' Press Enter for the suggested one.'}\n> `);
    if (!answer && preferred !== undefined) return preferred;
    const byNumber = items[Number(answer) - 1];
    if (byNumber !== undefined) return byNumber;
    const matches = items.filter((item) => answer && show(item).toLowerCase().includes(answer.toLowerCase()));
    if (matches.length === 1) return matches[0]!;
    console.log(matches.length ? `That fits ${matches.length} of them. Use the number.` : 'Type one of the numbers.');
  }
};

/** Some providers ask for an ID of this installation. It is random and says nothing about the machine. */
function deviceId(): string {
  const path = join(PRIVATE, 'device-id');
  if (!existsSync(path)) { mkdirSync(PRIVATE, { recursive: true, mode: 0o700 }); writeFileSync(path, randomUUID(), { mode: 0o600 }); }
  return readFileSync(path, 'utf8').trim();
}

const interaction: AuthInteraction = {
  async prompt(prompt) {
    if (prompt.type === 'select') return (await pick([...prompt.options], (o) => o.label, prompt.message)).id;
    if (prompt.type === 'manual_code') {
      return ask("\nIf the browser ends on a page that doesn't load, that's normal. Copy the whole address from the address bar, paste it here and press Enter:\n> ", { signal: prompt.signal });
    }
    return ask(`\n${prompt.message}${prompt.type === 'secret' ? ' (it stays hidden)' : ''}\n> `, { secret: prompt.type === 'secret', signal: prompt.signal });
  },
  notify(event) {
    if (event.type === 'auth_url') console.log(`\nOpen this link in your browser and sign in:\n\n${event.url}\n`);
    else if (event.type === 'device_code') console.log(`\nOpen ${event.verificationUri} in your browser and enter this code: ${event.userCode}\n`);
    else console.log(event.message);
  },
};

const args = process.argv.slice(2);
const wanted = args.find((a) => !a.startsWith('--'));
const models = allModels();
try {
  const all = choices(models);
  const listed = wanted ? all.filter((c) => c.provider === wanted) : all;
  if (listed.length === 0) throw new Error(`"${wanted}" isn't an account that can be connected here. Run ./support login to see them.`);
  const chosen = listed.length === 1 ? listed[0]! : await pick(listed, (c: Choice) => `${c.name.padEnd(42)} ${c.how === 'oauth' ? 'sign in' : 'key'}`, 'Which account? Type its number, or part of its name.');
  await models.login(chosen.provider, chosen.how, interaction, { getDeviceId: deviceId });
  console.log('\nConnected. Which model should the bot use?\n');

  const available = [...await models.getAvailable(chosen.provider)];
  if (available.length === 0) throw new Error('This account has no models the bot can use.');
  const model = await pick(available, (m) => `${m.id.padEnd(40)} ${m.input.includes('image') ? 'reads images' : 'text only'}`, 'Type its number.', available.find((m) => m.id === SUGGESTED[chosen.provider]));
  const name = `${chosen.provider}/${model.id}`;
  const order = [...readOrder().filter((n) => n !== name), name];
  if (!args.includes('--no-check')) {
    console.log('\nChecking that it answers...');
    const answer = await models.completeSimple(model, { messages: [{ role: 'user', content: 'Reply with the word: ready', timestamp: Date.now() }] });
    if (answer.stopReason === 'error') throw new Error(`the account was saved, but the model didn't answer: ${answer.errorMessage}`);
  }
  saveOrder(order);
  console.log(`\nIt works. The bot will try these in order:\n${order.map((n, i) => `  ${i + 1}. ${n}`).join('\n')}\nChange the order with ./support accounts, or add another with ./support login`);
} catch (error) {
  console.error(`\nNot finished: ${(error as Error).message}`);
  process.exitCode = 1;
} finally {
  terminal.close();
}
