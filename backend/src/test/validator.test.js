const assert = require('node:assert/strict');
const test = require('node:test');

process.env.TZ = 'Asia/Dhaka';

const { isDateStr } = require('../src/validators');

test('accepts a valid date in a UTC+ timezone', () => {
  assert.equal(isDateStr('2026-11-28'), true);
});

test('rejects invalid calendar dates', () => {
  assert.equal(isDateStr('2026-02-29'), false);
  assert.equal(isDateStr('2026-11-31'), false);
});