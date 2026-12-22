import assert from 'node:assert/strict';
import { test } from 'node:test';
import { failureKind, pace } from '../../src/accounts/index.ts';

test('calls are spread out to stay under a limit', async () => {
  const turn = pace(1200);
  const started = Date.now();
  await Promise.all([turn(), turn(), turn(), turn()]);
  assert.ok(Date.now() - started >= 145);
});

test('failures are told apart, so the team gets the right message', () => {
  assert.equal(failureKind('429 Too Many Requests'), 'limit');
  assert.equal(failureKind('You have reached your usage limit'), 'limit');
  assert.equal(failureKind('401 invalid api key'), 'login');
  assert.equal(failureKind('fetch failed'), 'temporary');
});
