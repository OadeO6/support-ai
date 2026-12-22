import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDb } from '../../src/shared/db.ts';
import { afterQuietHours, duration } from '../../src/shared/time.ts';
import { openWakeUps, wakeupsSchema } from '../../src/wakeups/index.ts';

function setup() {
  let time = Date.parse('2026-12-22T10:00:00Z');
  const wake = openWakeUps(openDb(':memory:', [wakeupsSchema]), { now: () => new Date(time) });
  const base = { project: 'camp', interfaceId: 'i1', issue: 42, reason: 'has anyone picked it up?', skipIf: 'assigned' as const };
  return { wake, base, later: (ms: number) => new Date(time + ms), pass: (ms: number) => { time += ms; } };
}

test('a wake-up is due once, at its time', () => {
  const { wake, base, later, pass } = setup();
  const w = wake.set({ ...base, due: later(60_000) });
  assert.equal(wake.due().length, 0);
  pass(60_000);
  assert.deepEqual(wake.due().map((x) => x.id), [w.id]);
  wake.finish(w.id, 'done');
  assert.equal(wake.due().length, 0);
});

test('a repeating one that was missed many times runs once, then continues', () => {
  const { wake, base, later, pass } = setup();
  const w = wake.set({ ...base, due: later(0), every: 3_600_000 });
  pass(5.5 * 3_600_000);
  assert.equal(wake.due().length, 1);
  wake.finish(w.id, 'done');
  assert.equal(wake.due().length, 0);
  assert.equal(wake.pending('camp')[0]!.due, '2026-12-22T16:00:00.000Z');
  assert.throws(() => wake.set({ ...base, due: later(0), every: 1000 }), /at least a minute/);
});

test('a cancelled one never fires, and only its own project can cancel it', () => {
  const { wake, base, later } = setup();
  const w = wake.set({ ...base, due: later(0) });
  assert.throws(() => wake.cancel('other', w.id), /no wake-up/);
  wake.cancel('camp', w.id);
  assert.equal(wake.due().length, 0);
});

test('lengths of time and quiet hours are read from plain words', () => {
  assert.equal(duration('10 minutes before asking the lead again'), 600_000);
  assert.equal(duration('Every 30 minutes'), 1_800_000);
  assert.equal(duration('soon'), undefined);
  const at = (iso: string) => afterQuietHours(new Date(iso), '10pm to 7am', 'Africa/Lagos').toISOString();
  assert.equal(at('2026-12-22T22:30:00Z'), '2026-12-23T06:00:00.000Z');
  assert.equal(at('2026-12-22T21:00:10Z'), '2026-12-23T06:00:00.000Z');
  assert.equal(at('2026-12-22T06:00:00Z'), '2026-12-22T06:00:00.000Z');
  assert.equal(at('2026-12-22T12:00:00Z'), '2026-12-22T12:00:00.000Z');
});
