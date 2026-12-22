import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileLogins } from '../../src/accounts/logins.ts';

test('logins are kept privately, and two renewals at once never overlap', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'logins-'));
  const path = join(folder, 'private', 'logins.json');
  const [one, two] = [fileLogins(path), fileLogins(path)];
  assert.equal(await one.read('openai'), undefined);
  const renew = (store: typeof one) => store.modify('openai', async (current) => {
    await new Promise((r) => setTimeout(r, 20));
    return { type: 'oauth', access: 'a', refresh: 'r', expires: current?.type === 'oauth' ? current.expires + 1 : 1 };
  });
  await Promise.all([renew(one), renew(two), renew(one), renew(two)]);
  assert.equal((await two.read('openai') as { expires: number }).expires, 4);
  assert.equal(statSync(path).mode & 0o777, 0o600);
  await one.modify('other', async () => ({ type: 'api_key', key: 'k' }));
  await one.delete('openai');
  assert.deepEqual(await two.list(), [{ providerId: 'other', type: 'api_key' }]);
  rmSync(folder, { recursive: true });
});
