const test = require('node:test');
const assert = require('node:assert');
require('../words.js');
const { DRIVE, WIN, drive } = globalThis.Words;

test('lines fit on a phone', () => {
  for (const t of [...DRIVE.map((l) => l.text), ...WIN]) assert.ok(t.length <= 125, `${t.length}: ${t}`);
});

test('edited quotes replace the ones of the app', () => {
  const { win, fresh } = globalThis.Words;
  const mine = { drive: [{ text: 'Go.' }, { text: 'Lift.', when: ['gym'] }], win: [{ text: 'Yes.' }] };
  for (let i = 0; i < 20; i++) { assert.equal(drive(['Read'], mine), 'Go.'); assert.equal(win(mine), 'Yes.'); }
  assert.ok(Array.from({ length: 20 }, () => drive(['Hit the GYM'], mine)).includes('Lift.'));
  assert.equal(drive(['Read'], { drive: [], win: [] }), '');
  assert.equal(globalThis.Words.lines(mine), mine.drive);
  assert.equal(globalThis.Words.lines(undefined).length, DRIVE.length);
  assert.equal(win({ drive: [], win: [] }), '');
  // Reset quotes are stored without lists
  const line = drive(['Read'], { at: 5 });
  assert.ok(DRIVE.some((l) => l.text === line));
  assert.equal(fresh().drive.length, DRIVE.length);
});

test('lines about a task only show while it is open', () => {
  const gym = DRIVE.filter((l) => l.when && l.when.test('Gym')).map((l) => l.text);
  assert.ok(gym.length);
  for (let i = 0; i < 300; i++) assert.ok(!gym.includes(drive(['Read a book'])));
  const seen = new Set(Array.from({ length: 100 }, () => drive(['Gym'])));
  assert.ok(gym.every((t) => seen.has(t)));
});
