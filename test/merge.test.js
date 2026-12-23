const test = require('node:test');
const assert = require('node:assert');
require('../logic.js');
const L = globalThis.Logic;

const at = (d, h = 9, m = 0) => new Date(2026, 11, d, h, m).getTime();
const key = (d) => L.dayKey(at(d));
const roll = () => 0.9;
const copy = structuredClone;
// Merges both ways, checks that the devices agree and that nothing is left to send.
function sync(a, b) {
  const m = L.merge(a, b);
  assert.deepEqual(L.merge(b, a), m);
  assert.deepEqual(L.merge(m, b), m);
  assert.deepEqual(L.merge(a, m), m);
  assert.equal(L.missing(L.merge(b, m), m, true), null);
  return m;
}

test('ticks made on two devices add up', () => {
  const a = L.freshState(at(22)), b = L.freshState(at(22));
  L.tick(a, at(22, 9), 'c0s0', roll);
  L.tick(b, at(22, 10), 'c0s1', roll);
  const m = sync(a, b);
  assert.deepEqual(Object.keys(L.ticksOf(m, key(22))).sort(), ['c0s0', 'c0s1']);
  assert.equal(m.days[key(22)].done, 2);
  assert.equal(L.stars(m), 20);
});

test('the same habit on both devices pays once', () => {
  const a = L.freshState(at(22)), b = copy(a);
  L.tick(a, at(22, 9), 'c0s0', roll);
  L.tick(b, at(22, 9, 5), 'c0s0', () => 0);
  assert.equal(L.stars(sync(a, b)), 200);
});

test('the newer of a tick and an undo wins', () => {
  const a = L.freshState(at(22));
  L.tick(a, at(22, 9), 'c0s0', roll);
  const b = copy(a);
  L.untick(b, key(22), 'c0s0', at(22, 10));
  const m = sync(a, b);
  assert.equal(m.days[key(22)].done, 0);
  L.tick(m, at(22, 11), 'c0s0', roll);
  assert.equal(sync(m, b).days[key(22)].done, 1);
});

test('two halves of a day make it golden', () => {
  const a = L.freshState(at(22)), b = copy(a);
  L.tasks(a, key(22)).forEach((t, i) => L.tick(i % 2 ? a : b, at(22, 9, i), t.id, roll));
  assert.equal(a.days[key(22)].gold || b.days[key(22)].gold, false);
  assert.equal(L.isGold(sync(a, b), key(22)), true);
});

test('a device that missed the evening does not take gold away, even after an edit', () => {
  const a = L.freshState(at(22));
  L.tick(a, at(22, 9), 'c0s0', roll);
  const stale = copy(a);
  L.open(a, key(22)).forEach((t) => L.tick(a, at(22, 20), t.id, roll));
  a.habits.push({ id: 'new', name: 'Read', week: L.ALL_WEEK, subs: [] });
  a.habitsAt = at(23, 8);
  const m = sync(a, stale);
  assert.equal(L.isGold(m, key(22)), true);
  assert.equal(m.habits.length, 5);
});

test('edited habits win over untouched ones and the last edit wins', () => {
  const a = L.freshState(at(22)), b = copy(a);
  b.habits[0].name = 'Dawn'; b.habitsAt = at(22, 9);
  assert.equal(sync(a, b).habits[0].name, 'Dawn');
  a.habits[0].name = 'Sunrise'; a.habitsAt = at(22, 10);
  assert.equal(sync(a, b).habits[0].name, 'Sunrise');
});

test('edited quotes reach the other device and the last edit wins', () => {
  const a = L.freshState(at(22)), b = copy(a);
  assert.equal('quotes' in sync(a, b), false);
  b.quotes = { drive: [{ text: 'Go.' }], win: [], at: at(22, 9) };
  assert.equal(sync(a, b).quotes.drive[0].text, 'Go.');
  a.quotes = { at: at(22, 10) }; // reset to the originals
  assert.deepEqual(sync(a, b).quotes, { at: at(22, 10) });
});

test('an old save without times still merges', () => {
  const a = L.freshState(at(22)), b = L.freshState(at(22));
  L.tick(a, at(22), 'c0s0', roll);
  const day = a.days[key(22)];
  delete day.at; delete day.mark; delete a.habitsAt;
  a.habits[0].name = 'Mine';
  const m = sync(L.upgrade(a, at(22)), b);
  assert.equal(m.habits[0].name, 'Mine');
  assert.equal(m.days[key(22)].done, 1);
});

test('a part of the days is enough for an update, and only the gaps go back', () => {
  const a = L.freshState(at(21));
  L.tick(a, at(21), 'c0s0', roll);
  const b = copy(a);
  L.tick(b, at(22), 'c0s1', roll);
  const part = { ...b, days: { [key(22)]: b.days[key(22)] } };
  const m = L.merge(a, part);
  assert.deepEqual(m.days, b.days);
  assert.equal(L.missing(m, part, false), null);
  assert.deepEqual(Object.keys(L.missing(m, part, true).days), [key(21)]);
});

test('random days on two devices always end up equal', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let run = 0; run < 150; run++) {
    let a = L.freshState(at(20)), b = copy(a);
    for (let i = 0; i < 30; i++) {
      const s = rnd() < .5 ? a : b, d = 20 + Math.floor(i / 10), when = at(d, 8, i * 2), list = L.tasks(s, key(d)), t = list[Math.floor(rnd() * list.length)];
      if (rnd() < .1) { s.habits[0].subs.push({ id: 'n' + run + i, name: 'x' }); s.habitsAt = when; L.settle(s, key(d), when); }
      else if (L.ticksOf(s, key(d))[t.id]) L.untick(s, key(d), t.id, when); else L.tick(s, when, t.id, rnd);
      if (rnd() < .15) { const m = sync(a, b); a = m; b = copy(m); }
    }
    sync(a, b);
  }
});
