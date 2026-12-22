import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { fauxProvider, createModels } from '@earendil-works/pi-ai';
import { openApp } from '../../src/app.ts';
import { filesFor } from '../../src/cli/complete.ts';
import { withFirst } from '../../src/cli/settings.ts';

const HOME = mkdtempSync(join(tmpdir(), 'support-home-'));
test.after(() => rmSync(HOME, { recursive: true }));
const env = { PATH: process.env.PATH!, HOME, SUPPORT_DATA: join(HOME, 'data'), SUPPORT_PRIVATE: join(HOME, 'private') };
const support = (...args: string[]) => {
  const { stdout, stderr, status } = spawnSync(resolve('support'), args, { env, encoding: 'utf8', input: '' });
  return { out: stdout + stderr, status };
};
const completes = (...words: string[]) => support('__complete', ...words).out.trim().split('\n').filter(Boolean);

test('help, mistakes and a computer with nothing set up', () => {
  assert.match(support('help').out, /Talk to the bot:[\s\S]*projects[\s\S]*install/);
  assert.match(support('chat', '--help').out, /Examples:/);
  const typo = support('chatt');
  assert.match(typo.out, /unknown command 'chatt'[\s\S]*Did you mean chat\?/);
  assert.notEqual(typo.status, 0);
  assert.match(support('projects').out, /There are none yet/);
  const asked = support('what is open?');
  assert.match(asked.out, /No AI account is set up yet/);
  assert.notEqual(asked.status, 0);
});

test('projects are listed, chosen and completed, even while the chat is open elsewhere', async () => {
  const provider = fauxProvider({ provider: 'main', api: 'main' });
  const models = createModels(); models.setProvider(provider.provider);
  const app = openApp({ dataFolder: env.SUPPORT_DATA, models, modelOrder: [`main/${provider.getModel().id}`] });
  for (const name of ['Camp', 'Youth Conference']) app.projects.create({ name, botName: 'Helper' }, { name: 'Sam', about: '' });
  assert.match(support('projects').out, /★ Camp[\s\S]*Youth Conference/);
  assert.match(support('projects', 'default', 'youth conference').out, /Youth Conference now opens first/);
  assert.match(support('projects').out, /★ Youth Conference/);
  assert.match(support('projects', 'default', 'nope').out, /no project called "nope"\. You have: Camp, Youth Conference/);
  assert.deepEqual(completes('projects', 'default', ''), ['Camp', 'Youth\\ Conference']);
  assert.deepEqual(completes('chat', 'c'), ['Camp']);
  await app.close();
});

test('Tab completes commands and options', () => {
  assert.ok(completes('').includes('projects'));
  assert.deepEqual(completes('pro'), ['projects']);
  assert.deepEqual(completes('projects', 'n'), ['new']);
  assert.deepEqual(completes('try', '--d'), ['--details']);
  assert.deepEqual(completes('login', 'cla'), ['claude']);
});

test('installing works from any folder with real Tab completion, and never replaces something else', () => {
  assert.match(support('install').out, /Done/);
  const link = join(HOME, '.local/bin/support');
  assert.match(spawnSync(link, ['--version'], { env, cwd: '/', encoding: 'utf8' }).stdout, /\d+\.\d+/);
  const script = `source ${HOME}/.local/share/bash-completion/completions/support; COMP_WORDS=(${link} proj); COMP_CWORD=1; _support 2>/dev/null; echo "\${COMPREPLY[@]}"`;
  assert.equal(spawnSync('bash', ['-c', script], { env, encoding: 'utf8' }).stdout.trim(), 'projects');
  assert.match(support('install').out, /Done/);
  rmSync(link);
  writeFileSync(link, 'mine');
  assert.match(support('install').out, /Something else is already at/);
  assert.ok(existsSync(link));
});

test('files complete by kind, inside folders, and with spaces', () => {
  const folder = join(HOME, 'files');
  mkdirSync(join(folder, 'my photos'), { recursive: true });
  for (const name of ['receipt.pdf', 'program.exe', '.hidden.txt', 'my photos/shot.png']) writeFileSync(join(folder, name), 'x');
  assert.deepEqual(filesFor('', folder).map((f) => f.value), ['"my photos/', 'receipt.pdf']);
  assert.deepEqual(filesFor('"my photos/s', folder).map((f) => f.value), ['"my photos/shot.png"']);
  assert.deepEqual(filesFor('nowhere/', folder), []);
});

test('a chosen model goes first, with one model for each account behind it', () => {
  assert.deepEqual(withFirst(['a/one', 'b/two'], 'a/three'), ['a/three', 'b/two']);
  assert.deepEqual(withFirst(['a/one', 'b/two'], 'b/two'), ['b/two', 'a/one']);
});
