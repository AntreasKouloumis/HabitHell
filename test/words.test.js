const test = require('node:test');
const assert = require('node:assert');
require('../words.js');
const { DRIVE, WIN, drive } = globalThis.Words;

test('lines fit on a phone', () => {
  for (const t of [...DRIVE.map((l) => l.text), ...WIN]) assert.ok(t.length <= 125, `${t.length}: ${t}`);
});

test('lines about a task only show while it is open', () => {
  const gym = DRIVE.filter((l) => l.when && l.when.test('Gym')).map((l) => l.text);
  assert.ok(gym.length);
  for (let i = 0; i < 300; i++) assert.ok(!gym.includes(drive(['Read a book'])));
  const seen = new Set(Array.from({ length: 100 }, () => drive(['Gym'])));
  assert.ok(gym.every((t) => seen.has(t)));
});
