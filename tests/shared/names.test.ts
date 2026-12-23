import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alike, sameName, slugOf } from '../../src/shared/names.ts';

test('names are the same only when nothing that means something differs', () => {
  for (const [a, b] of [['Camp ID', 'camp_id'], ['Camp ID', ' camp  id '], ['Sign-in', 'sign in'], ['Payment ref.', 'payment ref'], ["Visitor's name", 'visitors name'], ['بطاقة المخيم', 'بطاقة_المخيم']]) assert.ok(sameName(a!, b!), `${a} = ${b}`);
  for (const [a, b] of [['Amount (₦)', 'Amount ($)'], ['C++', 'C#'], ['Grade A+', 'Grade A-'], ['Customs number', 'Custom number'], ['News', 'New'], ['Oko', 'Ọkọ̀'], ['दिन', 'दान'], ['Camp ID 1', 'Camp ID 2'], ['🔥', '🎉'], ['Camp IDs', 'Camp ID'], ['Room 1.2', 'Room 12'], ['12:30', '1230']]) assert.ok(!sameName(a!, b!), `${a} is not ${b}`);
  assert.equal(slugOf('?!'), '');
});

test('near names are pointed out, so someone can judge', () => {
  assert.deepEqual(alike('Camp IDs', ['Camp ID', 'Room']), ['Camp ID']);
  assert.deepEqual(alike('Payment ref', ['Payment reference']), ['Payment reference']);
  assert.deepEqual(alike('Oko', ['Ọkọ̀']), ['Ọkọ̀']);
  assert.deepEqual(alike('Amount ($)', ['Amount (₦)']), ['Amount (₦)']);
  assert.deepEqual(alike('दिन', ['दान']), []);
  assert.deepEqual(alike('camp id', ['Camp ID']), [], 'the same name needs no hint');
});
