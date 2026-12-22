// Signs in to ChatGPT, so the bot can use a plan you already pay for.
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { allModels, PRIVATE } from './config.ts';

/** OpenAI asks for an ID of this installation. It is random and says nothing about the machine. */
function deviceId(): string {
  const path = join(PRIVATE, 'device-id');
  if (!existsSync(path)) { mkdirSync(PRIVATE, { recursive: true, mode: 0o700 }); writeFileSync(path, randomUUID(), { mode: 0o600 }); }
  return readFileSync(path, 'utf8').trim();
}

const models = allModels();
const terminal = createInterface({ input: process.stdin, output: process.stdout });
try {
  await models.login('openai', 'oauth', {
    async prompt(prompt) {
      if (prompt.type === 'select') return prompt.default ?? prompt.options[0]!.id;
      return terminal.question('3. Paste the full address here and press Enter:\n> ', prompt.signal ? { signal: prompt.signal } : {});
    },
    notify(event) {
      if (event.type === 'auth_url') {
        console.log(`\n1. Open this link in your browser and sign in to ChatGPT:\n\n${event.url}\n`);
        console.log("2. Your browser will then go to an address starting with http://127.0.0.1:1455. If the page doesn't load, that's normal.\n   Copy the whole address from the address bar.\n");
      } else if (event.type === 'progress' || event.type === 'info') console.log(event.message);
    },
  }, { getDeviceId: deviceId });
  console.log('\nSigned in. Checking that the plan can be used...');
  const answer = await models.completeSimple(models.getModel('openai', 'gpt-6-luna')!, { messages: [{ role: 'user', content: 'Reply with the word: ready', timestamp: Date.now() }] });
  if (answer.stopReason === 'error') { console.log(`Signed in, but the first call failed: ${answer.errorMessage}`); process.exitCode = 1; }
  else console.log('It works. You can close this.');
} catch (error) {
  console.error(`\nSign-in didn't finish: ${(error as Error).message}`);
  process.exitCode = 1;
} finally {
  terminal.close();
}
