// Day, streak and star rules. No DOM in here, so Node can test it.
// A category holds subtasks. A category without subtasks is one task itself.
// `stars` is the stored name for what the screen calls halos.
(function (root) {
  const HEAD_START = 0.05;
  const WORTH = 10;
  const WORTH_MAX = 999;
  const CATEGORY_BONUS = 25;
  const GOLD_BONUS = 100;
  const COMBO_MS = 36e5;
  const COMBO_MAX = 5;
  const ALL_WEEK = [0, 1, 2, 3, 4, 5, 6];
  const DEFAULTS = [
    ['Routines', ['Morning make bed', 'Morning teeth brush', 'Evening teeth brush', 'Evening winddown']],
    ['Exercise', ['10k steps', 'Hit the gym']],
    ['Nutrition', ['Fruit till noon', 'Cook with leftovers', 'Protein shake', 'Creatine']],
    ['Maintenance', ['Do dishes', 'Do laundry', 'Do ironing', 'Take the trash out']],
  ];
  const FIRST_VERSION = 'Morning routine,Gym,Cook,Dishes,Clean,Evening routine';

  const pad = (n) => String(n).padStart(2, '0');
  const dayKey = (ms) => {
    const d = new Date(ms);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  // Noon avoids landing on the wrong date when the clocks change.
  const keyDate = (key) => {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d, 12);
  };
  const addDays = (key, n) => {
    const d = keyDate(key);
    d.setDate(d.getDate() + n);
    return dayKey(d.getTime());
  };
  const daysBetween = (a, b) => Math.round((keyDate(b) - keyDate(a)) / 864e5);

  function freshState(now) {
    const today = dayKey(now);
    return {
      habits: DEFAULTS.map(([name, subs], i) => ({
        id: 'c' + i, name, week: ALL_WEEK.slice(), subs: subs.map((s, j) => ({ id: `c${i}s${j}`, name: s })),
      })),
      habitsAt: 0, days: {}, combo: { n: 0, until: 0 }, start: today, lastSeen: today,
    };
  }

  // The first prototype had flat habits. Untouched ones get the new defaults, edited ones stay.
  function upgrade(s, now) {
    s = flat(s, now);
    // Edited habits from before the sync beat untouched defaults on the other device.
    for (const day of Object.values(s.days)) { day.at = day.at || {}; day.mark = day.mark || 0; }
    if (s.habitsAt === undefined) s.habitsAt = same(s.habits, freshState(now).habits) ? 0 : 1;
    return s;
  }
  function flat(s, now) {
    if (s.combo && s.habits.every((h) => h.subs)) return s;
    if (!Object.keys(s.days).length && s.habits.map((h) => h.name).join() === FIRST_VERSION) return freshState(now);
    s.habits.forEach((h) => { h.subs = h.subs || []; });
    s.combo = { n: 0, until: 0 };
    for (const [key, day] of Object.entries(s.days)) {
      day.rolls = {};
      day.cats = {};
      day.done = Object.keys(day.ticks).length;
      day.total = day.gold ? day.done : Math.max(day.done + 1, tasks(s, key).length);
    }
    return s;
  }

  const NUMERALS = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  function roman(n) {
    let out = '';
    for (const [v, c] of NUMERALS) while (n >= v) { out += c; n -= v; }
    return out;
  }

  // One pool of categories fills two tablets. The cut goes where the taller one is as short as possible.
  function split(list) {
    const size = (part) => part.reduce((n, h) => n + leaves(h).length + (h.subs.length ? .72 : 0), 0);
    let best = 0, tallest = Infinity;
    for (let i = 0; i <= list.length; i++) {
      const tall = Math.max(size(list.slice(0, i)), size(list.slice(i)));
      if (tall < tallest || (tall === tallest && i === 1)) { tallest = tall; best = i; }
    }
    return [list.slice(0, best), list.slice(best)];
  }

  const due = (s, key) => s.habits.filter((h) => h.week.includes(keyDate(key).getDay()));
  const leaves = (h) => (h.subs.length ? h.subs : [h]);
  // The score of a task before combos and crits.
  const worth = (t) => { const n = Math.round(Number(t.worth)); return n >= 1 ? Math.min(WORTH_MAX, n) : WORTH; };
  const tasks = (s, key) => due(s, key).flatMap((h) => leaves(h).map((t) => ({ id: t.id, name: t.name, worth: worth(t), cat: h })));
  const ticksOf = (s, key) => (s.days[key] && s.days[key].ticks) || {};
  const open = (s, key) => tasks(s, key).filter((t) => !ticksOf(s, key)[t.id]);
  const catDone = (s, key, h) => leaves(h).every((t) => ticksOf(s, key)[t.id]);

  function progress(s, key) {
    const total = tasks(s, key).length;
    if (!total) return 1;
    return (total - open(s, key).length) / total;
  }
  // How high the fire stands in the vial. It never goes out, so an empty day still shows a little.
  const level = (p) => HEAD_START + (1 - HEAD_START) * p;

  function rollMultiplier(r) {
    if (r < 0.01) return 20;
    if (r < 0.07) return 5;
    if (r < 0.27) return 2;
    return 1;
  }

  // What the next tick pays: 2x within an hour of the last one, then 3x, up to 5x. It stays at 5x for as long as each tick comes within the hour.
  const nextCombo = (s, now) => (now < s.combo.until ? Math.min(COMBO_MAX, s.combo.n + 1) : 1);

  // Whole numbers up to 9,999, so even a small score still moves the counter. Then 12.3K, 1.23M. Never rounded up.
  function short(n) {
    if (n < 1e4) return n.toLocaleString('en-US');
    const [size, unit] = n < 1e6 ? [1e3, 'K'] : n < 1e9 ? [1e6, 'M'] : [1e9, 'B'];
    const v = n / size, places = v < 10 ? 2 : v < 100 ? 1 : 0;
    return Number((Math.floor(v * 10 ** places + 1e-9) / 10 ** places).toFixed(places)) + unit;
  }

  // What the Android bubble and reminders need while the app is closed.
  // `quotes` are the lines a reminder can use.
  const brief = (s, now, quotes = []) => {
    const key = dayKey(now);
    return {
      day: key, open: open(s, key).map((t) => t.name), total: tasks(s, key).length, streak: streak(s, key), dread: dread(s, now),
      combo: { n: s.combo.n, until: s.combo.until }, quotes,
      week: ALL_WEEK.map((d) => s.habits.filter((h) => h.week.includes(d)).flatMap((h) => leaves(h).map((t) => t.name))),
    };
  };

  // The two devices' clocks differ a little. A change always counts as later than the one it replaces.
  const after = (now, last) => Math.max(now, (last || 0) + 1);

  // The first crit is kept for the day, so undoing and ticking again cannot fish for a better one.
  // The multiplier counts every tick, also of a habit that was undone before.
  function tick(s, now, id, random) {
    const key = dayKey(now);
    const day = (s.days[key] = s.days[key] || { ticks: {}, at: {}, rolls: {}, cats: {}, gold: false });
    if (day.ticks[id]) return null;
    const task = tasks(s, key).find((t) => t.id === id);
    if (!task) return null;
    s.combo = { n: nextCombo(s, now), until: now + COMBO_MS };
    if (!day.rolls[id]) day.rolls[id] = { crit: rollMultiplier(random()), combo: s.combo.n };
    const { crit } = day.rolls[id], combo = s.combo.n;
    const stars = task.worth * combo * crit;
    const hadCat = day.cats[task.cat.id];
    day.ticks[id] = { stars, crit };
    day.at = day.at || {};
    day.at[id] = after(now, day.at[id]);
    settle(s, key, now);
    return { stars, crit, combo, gold: day.gold, cleared: !hadCat && day.cats[task.cat.id] ? task.cat : null };
  }

  function untick(s, key, id, now = Date.now()) {
    if (!ticksOf(s, key)[id]) return;
    const day = s.days[key];
    delete day.ticks[id];
    // An undo ends the multiplier. `until` still moves on, because `merge` keeps the later one on both devices.
    s.combo = { n: 0, until: after(now + COMBO_MS, s.combo.until) };
    day.at = day.at || {};
    day.at[id] = after(now, day.at[id]);
    settle(s, key, now);
  }

  // Results are stored per day, so editing habits later never rewrites the past.
  function settle(s, key, now = Date.now()) {
    const day = s.days[key];
    if (!day) return;
    day.mark = after(now, day.mark);
    day.total = tasks(s, key).length;
    day.done = day.total - open(s, key).length;
    day.gold = day.total > 0 && day.done === day.total;
    day.cats = {};
    for (const h of due(s, key)) if (h.subs.length > 1 && catDone(s, key, h)) day.cats[h.id] = true;
  }

  // ---- Two devices ----
  const plain = (v) => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x)
    ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
  const same = (a, b) => plain(a) === plain(b);
  // Any fixed choice works, as long as both devices make the same one.
  const either = (a, b) => (plain(a) > plain(b) ? a : b);

  // Every tick and undo has its time in `at`, and the newer one wins. `mark` is when the day's result was last counted.
  function mergeDay(a, b, habits, key) {
    const day = { ticks: {}, at: {}, rolls: { ...a.rolls, ...b.rolls } };
    for (const id of new Set([a, b].flatMap((d) => [...Object.keys(d.ticks), ...Object.keys(d.at || {})]))) {
      const ta = (a.at || {})[id] || 0, tb = (b.at || {})[id] || 0;
      const win = ta > tb ? a.ticks[id] : tb > ta ? b.ticks[id] : a.ticks[id] && b.ticks[id] ? either(a.ticks[id], b.ticks[id]) : a.ticks[id] || b.ticks[id];
      if (win) day.ticks[id] = win;
      if (ta || tb) day.at[id] = Math.max(ta, tb);
    }
    for (const id of Object.keys(day.rolls)) if ((a.rolls || {})[id] && (b.rolls || {})[id]) day.rolls[id] = either(a.rolls[id], b.rolls[id]);
    const ma = a.mark || 0, mb = b.mark || 0, last = ma > mb ? a : mb > ma ? b : either(a, b);
    // The newer count holds when it knew every tick. That way habits edited later do not rewrite an old day.
    if (same(last.ticks, day.ticks)) return { ...day, done: last.done, total: last.total, gold: last.gold, cats: last.cats || {}, mark: last.mark || 0 };
    settle({ habits, days: { [key]: day } }, key, Math.max(ma, mb) + 1);
    return day;
  }

  // Both devices get the same result, whatever the order. `b` may hold only some of the days.
  function merge(a, b) {
    const newer = a.habitsAt > b.habitsAt ? a : b.habitsAt > a.habitsAt ? b : { habits: either(a.habits, b.habits) };
    // Only there once someone edited the quotes. The last edit wins.
    const qa = a.quotes, qb = b.quotes, quotes = !qa || !qb ? qa || qb : qa.at > qb.at ? qa : qb.at > qa.at ? qb : either(qa, qb);
    const days = { ...a.days };
    for (const [key, day] of Object.entries(b.days)) days[key] = days[key] ? mergeDay(days[key], day, newer.habits, key) : day;
    const [ca, cb] = [a.combo, b.combo];
    return structuredClone({
      habits: newer.habits, habitsAt: Math.max(a.habitsAt, b.habitsAt), days, ...(quotes && { quotes }),
      combo: ca.until > cb.until ? ca : cb.until > ca.until ? cb : ca.n > cb.n ? ca : cb,
      start: a.start < b.start ? a.start : b.start, lastSeen: a.lastSeen > b.lastSeen ? a.lastSeen : b.lastSeen,
    });
  }

  // What the other device still misses after its message, or null. Days it did not send count only when it sent all.
  function missing(merged, theirs, all) {
    const days = {};
    for (const [key, day] of Object.entries(merged.days)) {
      if (theirs.days[key] ? !same(day, theirs.days[key]) : all) days[key] = day;
    }
    const { days: _, ...rest } = merged, { days: __, ...old } = theirs;
    return Object.keys(days).length || !same(rest, old) ? { ...rest, days } : null;
  }

  function stars(s) {
    let sum = 0;
    for (const day of Object.values(s.days)) {
      for (const t of Object.values(day.ticks)) sum += t.stars;
      sum += Object.keys(day.cats || {}).length * CATEGORY_BONUS;
      if (day.gold) sum += GOLD_BONUS;
    }
    return sum;
  }

  const isGold = (s, key) => !!(s.days[key] && s.days[key].gold);
  const isRest = (s, key) => due(s, key).length === 0;

  // One square of the year chart.
  function heat(s, key, today) {
    if (key > today) return 'future';
    if (key < s.start) return 'before';
    const day = s.days[key];
    if (day && day.gold) return 'gold';
    if (day && day.done) return 'l' + Math.min(3, 1 + Math.floor((day.done / day.total) * 3));
    if (key === today) return 'l0';
    return isRest(s, key) ? 'rest' : 'miss';
  }

  // Today counts once it is gold. An unfinished today does not break the streak yet.
  function streak(s, today) {
    let n = isGold(s, today) ? 1 : 0;
    for (let k = addDays(today, -1); k >= s.start; k = addDays(k, -1)) {
      if (isGold(s, k)) n++;
      else if (!isRest(s, k)) break;
    }
    return n;
  }

  // Call when the date may have changed. Returns what was lost, or null.
  function rollover(s, today) {
    const last = s.lastSeen;
    if (today <= last) return null;
    s.lastSeen = today;
    const missedDays = [];
    for (let k = last; k < today; k = addDays(k, 1)) {
      if (!isGold(s, k) && !isRest(s, k)) missedDays.push(k);
    }
    if (!missedDays.length) return null;
    const first = missedDays[0];
    return {
      streak: streak(s, last),
      missedDays: missedDays.length,
      missed: due(s, first).filter((h) => !catDone(s, first, h)).map((h) => h.name),
    };
  }

  function msLeft(now) {
    const d = new Date(now);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) - now;
  }

  // 0 is calm, 1 is the last minutes of a day with everything open.
  function dread(s, now) {
    const key = dayKey(now);
    const total = tasks(s, key).length;
    const left = open(s, key).length;
    if (!left) return 0;
    const hour = 24 - msLeft(now) / 36e5;
    const t = Math.min(1, Math.max(0, (hour - 5) / 18.5));
    return Math.min(1, 0.08 + 0.92 * Math.pow(t, 1.7) * (0.55 + 0.45 * (left / total)));
  }

  function missesInWeek(s, task, today) {
    let n = 0;
    for (let i = 1; i <= 7; i++) {
      const k = addDays(today, -i);
      if (k < s.start) break;
      if (task.cat.week.includes(keyDate(k).getDay()) && !ticksOf(s, k)[task.id]) n++;
    }
    return n;
  }

  root.Logic = {
    after, HEAD_START, CATEGORY_BONUS, GOLD_BONUS, COMBO_MS, ALL_WEEK, dayKey, keyDate, addDays, daysBetween, freshState, upgrade,
    roman, short, brief, split, due, leaves, worth, tasks, open, ticksOf, catDone, progress, level, rollMultiplier, nextCombo, tick, untick, settle, merge, missing, same, stars, isGold,
    isRest, heat, streak, rollover, msLeft, dread, missesInWeek,
  };
})(globalThis);
