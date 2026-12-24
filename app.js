(function () {
  const L = Logic, KEY = 'habithell.v1', HOLD_MS = 650;
  // In the Windows app an open pane lives in a window of its own, see openPane.
  let away = null;
  const $ = (id) => document.getElementById(id) || (away && away.document.getElementById(id));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // The Android and Windows apps put this object in the page. A browser does not have it.
  const phone = window.HabitHellApp, onPc = !!phone && phone.kind() === 'pc';
  const buzz = (p) => { if (phone) phone.buzz([p].flat().join()); else if (navigator.vibrate) navigator.vibrate(p); };

  let lab = false, offset = 0;
  const now = () => Date.now() + offset;
  const today = () => L.dayKey(now());

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && Array.isArray(s.habits) && s.days) return L.upgrade(s, now());
    } catch { /* unreadable storage starts fresh */ }
    return L.freshState(now());
  }
  function save() {
    if (lab) return;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage is off or full */ }
    tellShell();
    if (sync) sync.push();
  }

  const tellShell = () => { if (phone) phone.day(JSON.stringify(L.brief(state, now(), Words.lines(state.quotes)))); };
  // What the other device did. A newer save here is never lost, because both are merged.
  function absorb(other) {
    const mine = lab ? load() : state, merged = L.merge(mine, other);
    if (L.same(mine, merged)) return;
    if (lab) { try { localStorage.setItem(KEY, JSON.stringify(merged)); } catch { /* storage is off */ } return; }
    state = merged; save(); paint();
  }
  function paint() {
    if (hold) setTimeout(paint, 300); else if (!sceneOpen) drawAll();
  }

  let sync = null, linkOn = false, heard = 0, shownAt = Date.now();
  let state = load();
  let hold = null, downTimer = 0, sceneOpen = false;
  let shown = { fill: 0, v: 0, target: 0 };
  let shownStars = L.stars(state);
  const rows = new Map(), heads = new Map();
  let dread = 0, dreadSet = '', wasFill = '', wasPercent = '';
  let layout = '', clockText = '', lastBeat = 0, holy = 0;
  // An animation that already ran starts again one frame later. Forcing that at once would lay out the page in the middle of a tick.
  const replayAll = (list, name) => {
    const again = list.filter((el) => el.classList.contains(name));
    for (const el of list) if (!again.includes(el)) el.classList.add(name);
    if (!again.length) return;
    for (const el of again) el.classList.remove(name);
    requestAnimationFrame(() => { void getComputedStyle(again[0]).animationName; again.forEach((el) => el.classList.add(name)); });
  };
  const replay = (el, name) => replayAll([el], name);
  const write = (el, text) => { if (el.textContent !== String(text)) el.textContent = text; };
  // Words slam in one after the other.
  function say(text) {
    $('line').classList.toggle('long', text.length > 62);
    $('line').replaceChildren(...text.split(' ').flatMap((w, i) => {
      const el = document.createElement('span');
      el.textContent = w; el.style.animationDelay = i * 55 + 'ms';
      return [el, ' '];
    }));
  }

  // ---- Words ----
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
  function timeLeft() {
    const m = Math.ceil(L.msLeft(now()) / 6e4);
    return m >= 120 ? `${Math.floor(m / 60)} hours` : m === 1 ? '1 minute' : `${m} minutes`;
  }
  function guilt() {
    const key = today(), list = L.open(state, key);
    if (!L.due(state, key).length) return 'Nothing due today. Finally, a list you can handle.';
    if (!list.length) return 'All done. By you? Any witnesses?';
    const h = pick(list), n = L.missesInWeek(state, h, key), days = L.streak(state, key);
    const lines = [
      `${h.name} is still sitting there. So is your ass.`,
      `${timeLeft()} left. ${h.name} is betting against you.`,
      'You said later. This is later, genius.',
      `${list.length} open. Impressive, if the goal was nothing.`,
    ];
    if (n) lines.push(`You skipped ${lower(h.name)} ${n === 1 ? 'once this past week. It noticed.' : n + ' times this past week. Very consistent.'}`);
    if (days) lines.push(`${days} golden ${days === 1 ? 'day' : 'days'}. Blown on a nap?`);
    if (list.length === 1) return `One left. ${h.name}. Even you cannot screw this up. Probably.`;
    return Math.random() < .3 ? pick(lines) : Words.drive(list.flatMap((t) => [t.name, t.cat.name]), state.quotes, now()) || pick(lines);
  }

  // ---- Drawing ----
  function build() {
    const list = L.due(state, today());
    const wanted = JSON.stringify(list.map((h) => [h.id, h.subs.map((t) => t.id)]));
    if (wanted === layout) return;
    layout = wanted;
    rows.clear(); heads.clear();
    Tablets.build(L.split(list), (h) => {
      const out = [];
      if (h.subs.length) {
        const head = document.createElement('div');
        head.className = 'head';
        head.append(document.createElement('span'), document.createElement('small'));
        head.children[1].setAttribute('role', 'img');
        heads.set(h.id, head); out.push(['cat:' + h.id, head]);
      }
      for (const t of L.leaves(h)) { const b = makeRow(t.id); rows.set(t.id, b); out.push([t.id, b]); }
      return out;
    });
  }
  function drawTasks() {
    build();
    const key = today(), ticks = L.ticksOf(state, key), list = L.due(state, key);
    // The commandments count on from the first tablet to the second, and a number never moves with its row.
    let number = 0;
    for (const h of list) {
      const all = L.leaves(h), done = all.filter((t) => ticks[t.id]).length, cleared = done === all.length, head = heads.get(h.id);
      if (head) {
        write(head.children[0], h.name);
        head.children[1].setAttribute('aria-label', `${done} of ${all.length} done`);
        while (head.children[1].children.length < all.length) head.children[1].append(document.createElement('i'));
        [...head.children[1].children].forEach((pip, i) => pip.classList.toggle('on', i < done));
        head.classList.toggle('cleared', cleared);
      }
      for (const t of all) {
        const b = rows.get(t.id), got = ticks[t.id];
        b.classList.toggle('done', !!got);
        if (!b.children[0].children.length) b.children[0].append(document.createElement('b'), ' ', document.createElement('u'));
        write(b.children[0].children[0], L.roman(++number) + '.'); write(b.children[0].children[1], t.name);
        write(b.children[1], got ? got.stars : L.worth(t));
        b.children[1].dataset.size = b.children[1].textContent.length;
        b.setAttribute('aria-pressed', String(!!got));
      }
    }
    Fire.steps(L.tasks(state, key).length);
    Tablets.update({ state, key, L });
  }
  const niceDate = (k) => L.keyDate(k).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  function dayWords(k) {
    const grade = L.heat(state, k, today()), day = state.days[k];
    const words = { future: 'not here yet', before: 'before you started', rest: 'nothing due', gold: 'golden', miss: 'lost, nothing done', l0: 'nothing done yet' };
    return `${niceDate(k)}: ${words[grade] || `${day.done} of ${day.total} done`}`;
  }
  function drawDay(k) {
    const day = state.days[k], grade = L.heat(state, k, today()), total = day ? day.total : k === today() ? L.tasks(state, k).length : 0, done = day ? day.done : 0;
    const known = total && grade !== 'before' && grade !== 'future', phone = innerWidth < 760;
    $('dayDate').textContent = L.keyDate(k).toLocaleDateString('en-GB', { day: 'numeric', month: phone ? 'short' : 'long', year: 'numeric' });
    $('dayDone').textContent = known ? done : '–'; $('dayTotal').textContent = known ? total : '–';
    $('dayTotalWord').textContent = total === 1 ? 'habit' : 'habits';
    $('dayInfo').setAttribute('aria-label', dayWords(k));
  }
  // The whole year, one column per week, Monday on top.
  let yearOf = '';
  function drawPast() {
    const key = today();
    // The squares stay, only what changed gets a new colour.
    if (yearOf !== key.slice(0, 4)) { yearOf = key.slice(0, 4); buildYear(); }
    for (const el of $('days').children) {
      const k = el.dataset.day;
      if (!k) continue;
      const cls = L.heat(state, k, key) + (k === key ? ' now' : '');
      if (el.className !== cls && el.className !== cls + ' tock') el.className = cls;
    }
    const left = L.daysBetween(key, `${yearOf}-12-31`) + 1;
    const golden = Object.keys(state.days).filter((k) => k.startsWith(yearOf) && state.days[k].gold).length;
    write($('daysLeft'), left); write($('daysLeftWord'), left === 1 ? 'day left' : 'days left'); $('daysLeft').parentNode.title = `Golden days in ${yearOf}, and days left in it`;
    write($('goldDays'), golden);
    drawDay(key);
  }
  function buildYear() {
    const key = today(), year = L.keyDate(key).getFullYear(), first = `${year}-01-01`;
    const lead = (L.keyDate(first).getDay() + 6) % 7, count = L.daysBetween(first, `${year}-12-31`) + 1;
    const weeks = Math.ceil((lead + count) / 7), box = $('days'), cells = [];
    box.style.setProperty('--weeks', weeks);
    for (let i = 0; i < lead; i++) { const el = document.createElement('i'); el.className = 'none'; cells.push(el); }
    for (let i = 0; i < count; i++) {
      const el = document.createElement('i');
      el.dataset.day = L.addDays(first, i);
      cells.push(el);
    }
    box.replaceChildren(...cells);
  }
  // The words of a square are made when a pointer reaches it.
  $('days').addEventListener('pointerover', (e) => { if (e.target.dataset.day) e.target.title = dayWords(e.target.dataset.day); });
  $('days').onclick = (e) => { if (e.target.dataset.day) drawDay(e.target.dataset.day); };
  function drawBar() {
    const key = today(), p = L.progress(state, key), left = L.open(state, key).length;
    shown.target = L.level(p);
    $('percent').textContent = Math.round(p * 100) + '%';
    Fx.crown(p);
    $('tube').setAttribute('aria-valuenow', Math.round(p * 100));
    $('tube').classList.toggle('strain', left === 1 && L.tasks(state, key).length > 1);
  }
  function drawStreak() {
    const n = L.streak(state, today());
    $('streak').textContent = n;
    $('streak').classList.toggle('long', n > 99);
    $('streakLabel').textContent = n === 1 ? 'day' : 'days';
  }
  function drawAll() {
    drawTasks(); drawBar(); drawPast(); drawStreak(); drawCombo();
    shownStars = L.stars(state);
    drawHalos();
    say(guilt());
    mood();
  }
  function drawHalos() {
    $('stars').textContent = L.short(shownStars);
    $('haloBox').title = `${shownStars.toLocaleString('en-US')} halos`;
  }
  function drawCombo() {
    const left = state.combo.until - now(), live = left > 0 && L.nextCombo(state, now()) > 1 && L.open(state, today()).length > 0;
    $('combo').classList.toggle('on', live);
    if (!live) return;
    const s = Math.ceil(left / 1000), text = L.nextCombo(state, now()) + 'x', b = $('combo').querySelector('b');
    if (b.textContent !== text) {
      b.textContent = text; replay($('combo'), 'punch');
      if (clockText) {
        const r = $('combo').getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        Fx.burst(x, y, 14, ['#ffc45a', '#ff5a1f'], .35);
      }
    }
    $('combo').querySelector('time').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    $('combo').querySelector('i').style.width = `${left / L.COMBO_MS * 100}%`;
  }
  function mood() {
    const d = dread = L.dread(state, now()), clean = !L.open(state, today()).length;
    // Setting it styles the whole page again, even when the number stays the same.
    if (dreadSet !== d.toFixed(2)) document.documentElement.style.setProperty('--dread', dreadSet = d.toFixed(2));
    document.body.classList.toggle('clean', clean);
    Fx.mood(d, clean); Tablets.mood(d, clean);
    Sound.mood(sceneOpen ? 0 : d, !sceneOpen && d > 0 && L.msLeft(now()) < 36e5, sceneOpen ? 0 : L.progress(state, today()));
  }

  // ---- Holding a row ----
  function makeRow(id) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'row';
    b.append(document.createElement('span'), document.createElement('small'));
    b.addEventListener('pointerdown', (e) => { if (e.button === 0) { b.setPointerCapture(e.pointerId); begin(id, b); } });
    b.addEventListener('pointerup', () => {
      if (hold) say('Hold it down, butterfinger.');
      cancel();
    });
    // The row before loses its focus when this one is pressed, and must not cancel this hold.
    for (const ev of ['pointercancel', 'blur']) b.addEventListener(ev, () => { if (hold && hold.b === b) cancel(); });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    b.addEventListener('keydown', (e) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      if (!e.repeat) begin(id, b);
    });
    b.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); cancel(); } });
    // Screen readers send a click without a pointer or a key.
    b.addEventListener('click', (e) => { if (e.detail === 0) { Sound.start(); finish(id, b); } });
    b.addEventListener('animationend', (e) => { if (e.animationName === 'burn' || e.animationName === 'want') { b.classList.remove('hit', 'want'); b.style.animationDelay = ''; } });
    return b;
  }
  function begin(id, b) {
    if (sceneOpen) return;
    cancel();
    Sound.start();
    b.classList.add('holding');
    Sound.charge(HOLD_MS / 1000);
    buzz([10, 90, 15, 75, 22, 60, 30, 45, 40, 30, 60, 20, 80]);
    const from = performance.now(), r = b.getBoundingClientRect();
    const sparks = setInterval(() => {
      const k = Math.min(1, (performance.now() - from) / HOLD_MS);
      for (let i = 0; i < 1 + k * 4; i++) Fx.charge(r.left + r.width / 2, r.top + r.height / 2, k);
      Fx.shake(k * 2.2);
    }, 30);
    hold = { b, sparks, timer: setTimeout(() => { release(); finish(id, b); }, HOLD_MS) };
  }
  function release() {
    if (!hold) return;
    clearTimeout(hold.timer); clearInterval(hold.sparks);
    hold.b.classList.remove('holding');
    hold = null;
  }
  function cancel() {
    if (!hold) return;
    release(); Sound.release(); buzz(0);
  }

  function finish(id, b) {
    rollDay();
    if (sceneOpen) return;
    const key = today();
    if (L.ticksOf(state, key)[id]) {
      L.untick(state, key, id, now());
      Sound.undo(); Fx.shake(5); save(); drawAll();
      return;
    }
    const forced = lab && $('labCrit').value;
    const got = L.tick(state, now(), id, () => (forced ? Number(forced) : Math.random()));
    if (!got) return;
    save();
    celebrate(id, b, got);
  }

  // ---- The high ----
  function celebrate(id, b, got) {
    clearTimeout(downTimer);
    document.body.classList.remove('down');
    const r = b.children[1].getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const big = got.crit > 1, screen = Math.max(innerWidth, innerHeight);
    Sound.slam(got.combo - 1, got.crit);
    buzz(big ? [0, 80, 140, 40, 60, 30, 60, 30, 220] : [0, 80, 120]);
    Fx.freeze(90);
    setTimeout(() => {
      Fx.shake(big ? 13 + got.crit * 1.5 : 12);
      Fx.punch(big ? 1.5 : .8);
      Fx.flash(big ? .5 : .24);
      Fx.rays(x, y, big ? screen : 260);
      Fx.ring(x, y, big ? 420 : 210);
      if (big) Fx.ring(x, y, 700, '#ff4a1f', 30);
      Tablets.kick(big ? 1.5 : 1); Back.beat(big ? 2 : 1.2);
      Fx.burst(x, y, big ? 190 : 85, ['#ffc45a', '#ff4a1f', '#fff3cf']);
      Fx.text(x, y - 26, '+' + got.stars, 40 + Math.min(44, got.stars / 4));
      const c = $('haloSpot').getBoundingClientRect();
      const from = shownStars, to = L.stars(state) - (got.gold ? L.GOLD_BONUS : 0);
      Fx.fly(x, y, { x: c.left + c.width / 2, y: c.top + c.height / 2 }, Math.min(22, 6 + Math.round(got.stars / 12)), (i, n) => {
        shownStars = Math.max(shownStars, Math.round(from + (to - from) * ((i + 1) / n)));
        drawHalos();
        replay($('stars'), 'bump'); Fx.heroHit(); Sound.star(i);
      });
      drawTasks(); drawCombo(); mood();
      if (rows.has(id)) { replay(rows.get(id), 'hit'); Fx.burn(rows.get(id).children[0], 1500); }
      Fx.fireball(x, y, Fire.surface, () => {
        const s = Fire.surface();
        Fire.flare(big ? 1 : .6); shown.v += 2.2;
        Sound.ignite(L.progress(state, today()));
        Fx.ring(s.x, s.y, 130, '#ff7a2f', 10, .35); Fx.burst(s.x, s.y, 34, ['#ffc53d', '#ff5a1f'], .6); Fx.punch(.35);
        drawBar(); replay($('percent'), 'bump');
        drawPast(); replay($('days').querySelector('.now'), 'tock');
      });
      if (big) splash($('crit'), got.crit + 'x', 'Critical', 1300);
      const all = state.habits.flatMap((h) => L.leaves(h)), name = all.find((t) => t.id === id).name;
      say(Math.random() < .3 ? `${name}. Done. Somebody call your mother.` : Words.win(state.quotes) || `${name}. Done.`);
    }, 90);
    const clearAt = big ? 1250 : 800;
    if (got.cleared) setTimeout(() => clearCard(got.cleared), clearAt);
    // A finished tablet breaks once, after its category had its moment. The last one takes both along.
    const mine = Tablets.side(id), broken = Fx.calm() ? [] : got.gold ? [0, 1].filter(Tablets.whole) : Tablets.whole(mine) ? [mine] : [];
    const breakAt = got.cleared ? clearAt + 1450 : 1700;
    if (broken.length) setTimeout(() => shatter(broken), breakAt);
    downTimer = setTimeout(got.gold ? golden : () => comedown(id), broken.length ? breakAt + Shatter.TIME + 500 : got.cleared ? clearAt + 1500 : 2300);
  }
  function shatter(list) {
    const still = list.filter(Tablets.whole);
    if (!still.length || sceneOpen) return;
    const T = Shatter.TIME / 1000;
    Sound.shatter(T * Shatter.BREAK, T * Shatter.BACK); buzz([30, 230, 30, 230, 30, 230, 40, 60, 40, 40, 60, 275, 260, 1200, 160]);
    [0, .2, .4, .6].forEach((k, i) => setTimeout(() => Fx.shake(4 + i * 2), k * Shatter.BREAK * Shatter.TIME));
    still.forEach((n, i) => {
      const r = Tablets.box(n), x = r.left + r.width / 2, y = r.top + r.height / 2;
      Tablets.shatter(n, {
        onbreak() {
          Fx.shake(22); Fx.punch(1.6); Fx.rays(x, y, 460); Fx.ring(x, y, 460, '#ffb35a', 26); if (!i) Fx.flash(.35);
          Fx.burst(x, y, 150, ['#e0b98c', '#a87850', '#ff8a2f', '#fff0cf'], 1.1);
        },
        onback() {
          Fx.shake(15); Fx.punch(-1); Fx.ring(x, y, 340, '#ffe0a0', 20); Back.beat(1.8);
          Fx.burst(x, r.bottom - 10, 60, ['#e0b98c', '#a87850'], .5);
        },
      });
    });
  }
  // Letters land one by one, white hot, cool down to gold, then burn away upward.
  function splash(el, text, under, ms) {
    const big = document.createElement('b'), small = document.createElement('small');
    let n = 0;
    for (const word of text.split(' ')) {
      const box = document.createElement('span');
      for (const c of word) {
        const i = document.createElement('i');
        i.textContent = c; i.style.setProperty('--i', n++); box.append(i);
      }
      big.append(box, ' ');
    }
    small.textContent = under;
    el.style.setProperty('--ms', ms + 'ms');
    el.replaceChildren(big, small);
    replay(el, 'on');
    clearTimeout(el.off);
    el.off = setTimeout(() => el.classList.remove('on'), ms + 500);
  }
  function clearCard(cat) {
    const card = heads.get(cat.id);
    if (!card || !card.classList.contains('cleared')) return;
    const r = card.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    replay(card, 'win');
    splash($('banner'), cat.name, 'Cleared', 1700);
    Sound.cleared(); buzz([0, 60, 40, 60, 40, 200]);
    Fx.punch(1.2); Fx.shake(10); Fx.rays(x, y, 500); Fx.ring(x, y, 330, '#ffd070', 22);
    Tablets.kick(1.8); Back.beat(1.5);
    Fx.burst(x, y, 90, ['#ffc53d', '#fff3c4', '#ff5a1f']);
    Fx.text(x, y - 34, `+${L.CATEGORY_BONUS}`, 46);
    Fire.flare(.9);
  }

  // ---- The drop ----
  async function comedown(id) {
    // Another row may be mid-hold; the drop waits for it.
    if (hold) { downTimer = setTimeout(() => comedown(id), 300); return; }
    const key = today(), list = L.open(state, key);
    if (!list.length) return;
    const did = state.habits.flatMap((h) => L.leaves(h)).find((t) => t.id === id), next = pick(list);
    Sound.comedown(); buzz([300]);
    document.body.classList.add('down');
    list.forEach((t, i) => {
      const b = rows.get(t.id);
      if (b) { b.style.animationDelay = i * 60 + 'ms'; replay(b, 'want'); }
    });
    const p = Math.round(L.progress(state, key) * 100), pay = L.nextCombo(state, now());
    say(list.length === 1
      ? `${p}%. One left: ${lower(next.name)}. Try not to choke.`
      : pick([
        `${did ? did.name : 'That one'} done. ${next.name} is still rotting. Put the trophy down.`,
        pay > 1
          ? `${next.name} pays ${pay}x for the next hour. Take the bribe.`
          : `The bonus died waiting for you. ${next.name} starts a new one.`,
      ]));
    await wait(1500);
    document.body.classList.remove('down');
  }

  // ---- Scenes ----
  function openScene(el, button) {
    cancel();
    sceneOpen = true; el.hidden = false; $('app').inert = true; mood();
    button.focus({ preventScroll: true });
  }
  function closeScene(el) {
    el.hidden = true; sceneOpen = false; $('app').inert = false; drawAll();
  }
  function golden() {
    const key = today();
    if (!L.isGold(state, key)) return;
    drawStreak(); replay($('streak'), 'bump');
    const n = L.streak(state, key), left = Math.floor(L.msLeft(now()) / 36e5);
    $('goldTop').textContent = left ? `Finished with ${left} ${left === 1 ? 'hour' : 'hours'} to spare. +${L.GOLD_BONUS} halos.` : `Finished in the last hour. +${L.GOLD_BONUS} halos.`;
    $('goldStreak').textContent = n === 1 ? 'Day 1. Now protect it.' : `${n} days in a row`;
    openScene($('gold'), $('goldClose'));
    if (!Fx.calm()) {
      const r = $('percent').getBoundingClientRect();
      $('gold').animate([{ clipPath: `circle(0 at ${r.left}px ${r.top}px)` }, { clipPath: `circle(150vmax at ${r.left}px ${r.top}px)` }], { duration: 700, easing: 'cubic-bezier(.6,0,.3,1)' });
    }
    Sound.gold(); buzz([0, 60, 60, 60, 60, 400]);
    [500, 800, 1150, 1600, 2100].forEach((ms) => setTimeout(() => Fx.burst(innerWidth * (.2 + Math.random() * .6), innerHeight * (.25 + Math.random() * .4), 90, ['#ffffff', '#ffd070', '#fff3cf']), ms));
    setTimeout(() => {
      const c = { x: innerWidth / 2, y: innerHeight * .32 };
      Fx.fly(c.x, c.y + 60, c, 26, (i) => Sound.star(i));
    }, 500);
  }
  // The other device may know that yesterday was finished. The phone waits a moment for the PC.
  // The PC waits for the phone, which is where the news belongs.
  function unsure(key) {
    if (!phone || !phone.link()) return false;
    const { on, at } = onPc ? { on: linkOn, at: heard } : JSON.parse(phone.status() || '{}');
    if (on || (at && L.dayKey(at) >= key)) return false;
    return onPc || Date.now() - shownAt < 5000;
  }
  function rollDay() {
    const key = today();
    if (key <= state.lastSeen || (!lab && unsure(key))) return;
    clearTimeout(downTimer);
    const lost = L.rollover(state, key);
    save(); drawAll();
    if (!lost) return;
    $('deathTop').textContent = lost.missedDays === 1 ? 'Yesterday is gone forever now.' : `${lost.missedDays} days are gone forever now.`;
    $('deathTitle').textContent = lost.streak ? `${lost.streak} to 0` : 'Lost';
    $('deathMissed').textContent = lost.missed.length ? `Never happened: ${lost.missed.map(lower).join(', ')}.` : '';
    openScene($('death'), $('deathClose'));
    Sound.death(); buzz([700]);
    // Without sound the laugh still shakes the screen.
    if (!Fx.calm()) Sound.LAUGH.forEach(([at, , , stress]) => setTimeout(() => { if (!$('death').hidden) { replay($('death'), 'ha'); buzz([20 + stress * 50]); } }, at * 1000));
  }
  $('goldClose').onclick = () => closeScene($('gold'));
  $('deathClose').onclick = () => { Sound.quiet(); closeScene($('death')); };

  // ---- Editing ----
  let draft = [];
  const newId = () => 'h' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function nameField(item, cls, label) {
    const el = document.createElement('input');
    el.className = cls; el.value = item.name; el.maxLength = 24; el.setAttribute('aria-label', label); el.placeholder = label;
    el.oninput = () => { item.name = el.value; };
    // Enter would press Save.
    el.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } };
    return el;
  }
  function button(text, cls, act) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = text; b.className = cls; b.onclick = act;
    return b;
  }
  // What a task pays before combos and crits.
  function scoreField(item) {
    const el = document.createElement('input');
    el.type = 'number'; el.min = 1; el.max = 999; el.className = 'score'; el.value = L.worth(item);
    el.title = 'Halos for this habit'; el.setAttribute('aria-label', `Halos for ${item.name || 'this habit'}`);
    el.oninput = () => { item.worth = el.value; };
    el.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } };
    return el;
  }
  function note() {
    const el = document.createElement('span');
    el.className = 'note'; el.textContent = 'Halos for finishing it';
    return el;
  }
  // The dots in front of a row. Drag them, or press the arrow keys on them.
  function grip(item, isCat) {
    const el = button('', 'grip', null);
    el.dataset.id = item.id;
    el.title = 'Drag to reorder'; el.setAttribute('aria-label', `Move ${item.name || 'this habit'}. Arrow keys work too.`);
    el.onpointerdown = (e) => { if (e.button === 0) { e.preventDefault(); el.focus({ preventScroll: true }); lift(e, item, isCat); } };
    el.onkeydown = (e) => {
      const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
      if (!step) return;
      e.preventDefault();
      if (isCat) placeCat(item, draft.indexOf(item) + step);
      else {
        const c = draft.findIndex((h) => h.subs.includes(item)), i = draft[c].subs.indexOf(item) + step;
        if (i >= 0 && i < draft[c].subs.length) placeSub(item, draft[c], i);
        else if (draft[c + step]) placeSub(item, draft[c + step], step > 0 ? 0 : draft[c + step].subs.length);
      }
      const now = gripOf(item);
      now.focus(); now.scrollIntoView({ block: 'nearest' });
    };
    return el;
  }
  const gripOf = (item) => $('editRows').querySelector(`.grip[data-id="${item.id}"]`);
  const middle = (el) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };
  function placeCat(h, i) {
    if (i < 0 || i >= draft.length || draft[i] === h) return;
    slide(() => { draft.splice(draft.indexOf(h), 1); draft.splice(i, 0, h); });
  }
  function placeSub(t, cat, i) {
    if (cat.subs[i] === t) return;
    slide(() => { const old = draft.find((h) => h.subs.includes(t)); old.subs.splice(old.subs.indexOf(t), 1); cat.subs.splice(i, 0, t); });
  }
  // Changes the order, then lets every row glide from where it was.
  function slide(change) {
    const was = new Map([...$('editRows').querySelectorAll('.grip')].map((el) => [el.dataset.id, el.getBoundingClientRect().top]));
    change(); drawEditor();
    if (Fx.calm()) return;
    for (const el of $('editRows').querySelectorAll('.grip')) {
      const from = was.get(el.dataset.id) - el.getBoundingClientRect().top;
      if (!from || el.dataset.id === (lifted && lifted.item.id)) continue;
      const row = [el, el.nextSibling, ...(el.nextSibling.matches('.sub') ? [el.nextSibling.nextSibling, el.nextSibling.nextSibling.nextSibling] : [])];
      row.forEach((x) => x.animate([{ transform: `translateY(${from}px)` }, { transform: 'none' }], { duration: 160, easing: 'ease-out' }));
    }
  }
  let lifted = null;
  // The list holds the pointer, because the rows are drawn anew while they move.
  function lift(e, item, isCat) {
    const list = $('editRows'), box = $('habits');
    lifted = { item, y: e.clientY };
    list.setPointerCapture(e.pointerId);
    if (isCat) {
      // Categories fold to one line each, with the held one still under the pointer.
      list.classList.add('folded');
      box.scrollTop += middle(gripOf(item)) - e.clientY;
      list.style.paddingTop = Math.max(0, e.clientY - middle(gripOf(item))) + 'px';
    }
    drawEditor(); buzz(12);
    list.onpointermove = (m) => { lifted.y = m.clientY; };
    list.onpointerup = list.onpointercancel = drop;
    (function follow() {
      if (!lifted) return;
      list.ownerDocument.defaultView.requestAnimationFrame(follow);
      const r = box.getBoundingClientRect(), y = lifted.y;
      if (y < r.top + 46) box.scrollTop -= 9; else if (y > r.bottom - 46) box.scrollTop += 9;
      const above = (items) => items.filter((x) => x !== item && middle(gripOf(x)) < y).length;
      if (isCat) { placeCat(item, above(draft)); return; }
      const cats = [...list.children], c = Math.max(0, cats.findLastIndex((li) => li.getBoundingClientRect().top <= y));
      placeSub(item, draft[c], above(draft[c].subs));
    })();
  }
  function drop() {
    const list = $('editRows'), { item } = lifted;
    lifted = null;
    list.onpointermove = list.onpointerup = list.onpointercancel = null;
    list.classList.remove('folded'); list.style.paddingTop = '';
    drawEditor();
    const el = gripOf(item);
    el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest' });
  }
  function drawEditor() {
    $('editRows').replaceChildren(...draft.map((h, i) => {
      const li = document.createElement('li'), week = document.createElement('div');
      week.className = 'week';
      [1, 2, 3, 4, 5, 6, 0].forEach((d) => {
        const day = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d], b = button(day[0], '', () => {
          h.week = h.week.includes(d) ? h.week.filter((x) => x !== d) : [...h.week, d];
          b.setAttribute('aria-pressed', h.week.includes(d));
        });
        b.setAttribute('aria-pressed', h.week.includes(d)); b.title = day; b.setAttribute('aria-label', day);
        week.append(b);
      });
      const top = document.createElement('div'), sign = (text, name, title, go) => { const b = button(text, name, go); b.title = title; b.setAttribute('aria-label', title); return b; };
      top.className = 'top';
      top.append(nameField(h, 'cat', 'Category'), week, sign('+', 'more', 'Add a subtask', () => {
        h.subs.push({ id: newId(), name: '' }); drawEditor();
        [...$('editRows').children[i].querySelectorAll('.sub')].pop().focus();
      }), sign('×', 'x', 'Remove the category', () => { draft.splice(i, 1); drawEditor(); }));
      li.append(grip(h, true), top);
      if (!h.subs.length) li.append(document.createElement('span'), note(), scoreField(h), document.createElement('span'));
      h.subs.forEach((t, j) => li.append(grip(t), nameField(t, 'sub', 'Subtask'), scoreField(t), sign('×', 'x', 'Remove', () => { h.subs.splice(j, 1); drawEditor(); })));
      return li;
    }));
    if (lifted) { const el = gripOf(lifted.item); el.classList.add('held'); el.nextSibling.classList.add('held'); }
  }

  // ---- Panes: settings and the pairing code ----
  const VERSION = '0.1.0', AK = 'M58.75,162.82l-15,4.02s15-4.02,15.01-107.55l7.54,12.85c14.7,25.06,32.58,79.93-7.54,90.68Z M83.62,101.66s14.18,24.28,5.13,42.76l24.87-50.8-14.21-24.21-15.79,32.25Z M141.25,37.18c-52.5,14.07-35.18,43.04-27.63,56.44,27.63-56.44,42.63-60.46,42.63-60.46l-15,4.02Z M141.25 140.71 88.75 51.25 58.75 59.29 111.25 148.75 141.25 140.71Z';
  for (const d of document.querySelectorAll('dialog')) {
    for (const b of d.querySelectorAll('.shut, .cancel')) b.onclick = () => d.close();
    if (d.querySelector('footer')) d.querySelector('footer').insertAdjacentHTML('afterbegin', `<div class="credit"><svg viewBox="43.75 33.16 112.5 133.68" aria-hidden="true"><path d="${AK}"/></svg><p>HabitHell ${VERSION} by Antreas Kouloumis<a href="https://www.antreaskouloumis.com" target="_blank" rel="noopener">antreaskouloumis.com</a></p></div>`);
  }
  // The Windows app shows a pane as a real window. The element moves there and back, so everything tied to it keeps working.
  function openPane(d) {
    const open = ['settings', 'pair'].map($).find((x) => x.open);
    if (open) open.close();
    const win = onPc ? window.open('', '_blank') : null;
    if (!win) { d.showModal(); return; }
    away = win;
    win.document.head.innerHTML = `<base href="${location.origin}/"><link rel="stylesheet" href="style.css">`;
    win.document.body.className = 'window';
    win.document.body.append(d);
    d.show(); d.focus();
    // As tall as what is in it
    const fit = () => {
      if (!d.open || !win.document.querySelector('link').sheet) return;
      const body = d.querySelector('.body'), at = body.scrollTop;
      d.style.height = 'auto'; const tall = d.offsetHeight; d.style.height = ''; body.scrollTop = at;
      phone.fitPane({ settings: 680, pair: 328 }[d.id], tall);
    };
    win.document.querySelector('link').onload = fit;
    win.addEventListener('resize', fit);
    const grown = new win.MutationObserver(() => { if (!lifted) fit(); });
    grown.observe(d, { childList: true, subtree: true });
    win.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); d.close(); } });
    const back = () => { grown.disconnect(); document.body.append(d); if (away === win) away = null; win.close(); };
    d.addEventListener('close', back, { once: true });
    win.addEventListener('pagehide', () => { if (d.open) d.close(); });
  }
  // The keyboard of a phone makes the page shorter, after the field already got its place.
  window.addEventListener('resize', () => {
    const field = document.activeElement;
    if (field.matches('dialog textarea, dialog input:not([type=checkbox])')) field.scrollIntoView({ block: 'center' });
  });
  // The pages of the settings, with their names on the left. The arrow keys move between them.
  const tabs = [...document.querySelectorAll('#settings [role=tab]')];
  function turnTo(tab) {
    for (const t of tabs) {
      t.setAttribute('aria-selected', t === tab); t.tabIndex = t === tab ? 0 : -1;
      $(t.getAttribute('aria-controls')).classList.toggle('on', t === tab);
    }
  }
  for (const t of tabs) {
    t.onclick = () => turnTo(t);
    t.onkeydown = (e) => {
      const step = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key], all = tabs.filter((x) => !x.hidden);
      if (!step) return;
      e.preventDefault();
      const next = all[(all.indexOf(t) + step + all.length) % all.length];
      turnTo(next); next.focus();
    };
  }
  // Switches and fields only count once they are saved. `was` is what they said when the window opened.
  const read = () => ({
    sound: $('sound').checked, bubble: $('bubble').checked, nags: $('nags').checked, startup: $('startup').checked, big: $('big').checked,
    place: JSON.stringify({ corner: $('corner').value, x: Math.round($('padX').value) || 0, y: Math.round($('padY').value) || 0 }),
  });
  const freePlace = () => { $('padX').disabled = $('padY').disabled = $('corner').value === 'Free'; };
  let was = null, quotes = null, quotesWere = '', habitsWere = null;
  // The quotes at the top of the page, each in a field that grows with its text.
  function drawQuotes() {
    for (const [id, list] of [['quoteDrive', quotes.drive], ['quoteWin', quotes.win]]) {
      $(id).replaceChildren(...list.map((q) => {
        const li = document.createElement('li'), field = document.createElement('textarea'), x = button('×', 'x', () => { list.splice(list.indexOf(q), 1); li.remove(); });
        field.value = q.text; field.rows = 1; field.maxLength = Words.MAX; field.placeholder = 'New quote'; field.setAttribute('aria-label', 'Quote');
        field.oninput = () => { q.text = field.value; };
        field.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); field.blur(); } };
        x.title = 'Remove'; x.setAttribute('aria-label', 'Remove this quote');
        li.append(field, x);
        // The words that tie a quote to habits. Praise comes after any habit, so it has none.
        if (list === quotes.drive) {
          const rule = document.createElement('label'), words = document.createElement('input');
          words.type = 'text'; words.maxLength = 120; words.spellcheck = false; words.autocomplete = 'off'; words.placeholder = 'any habit, or words like gym, train';
          words.value = (q.when || []).join(', ');
          words.title = 'Shows only while an open habit or its category contains one of these words. Separate them with commas. Leave it empty to show the quote any time.';
          words.oninput = () => { q.when = words.value.split(','); };
          words.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); words.blur(); } };
          rule.className = 'rule'; rule.append('Only for', words); li.append(rule);
        }
        return li;
      }));
    }
  }
  const tidyWords = (list = []) => [...new Set(list.map((w) => w.replace(/\s+/g, ' ').trim().toLowerCase()).filter(Boolean))];
  const tidyQuotes = () => Object.fromEntries(['drive', 'win'].map((kind) => [kind, quotes[kind].map((q) => {
    const when = tidyWords(q.when);
    return { text: q.text.replace(/\s+/g, ' ').trim(), ...(when.length && { when }) };
  }).filter((q) => q.text)]));
  // New ones start at the top of their list.
  for (const [id, kind, list] of [['addDrive', 'drive', 'quoteDrive'], ['addWin', 'win', 'quoteWin']]) {
    $(id).onclick = () => { quotes[kind].unshift({ text: '' }); drawQuotes(); $(list).querySelector('textarea').focus(); };
  }
  $('resetQuotes').onclick = () => { quotes = Words.fresh(); drawQuotes(); $('quotes').scrollTop = 0; };
  function keepQuotes() {
    const next = tidyQuotes(), text = JSON.stringify(next);
    if (text === quotesWere) return;
    quotesWere = text;
    const at = L.after(now(), state.quotes && state.quotes.at);
    // The originals are not stored, so new ones that come with an update show up.
    state.quotes = text === JSON.stringify(Words.fresh()) ? { at } : { ...next, at };
    save(); say(guilt());
  }
  function openSettings() {
    if ($('settings').open) return;
    $('sound').checked = Sound.isOn();
    if (phone) $('bubble').checked = phone.bubble();
    if (onPc) {
      const { corner, x, y } = phone.place();
      $('corner').value = corner; $('padX').value = x; $('padY').value = y; freePlace();
      $('relay').value = phone.relay(); $('relayRow').hidden = false; $('relayField').hidden = true;
      $('startup').checked = phone.startup(); $('big').checked = phone.big();
    } else if (phone) $('nags').checked = phone.nags();
    quotes = { ...Words.fresh(), ...structuredClone(state.quotes) };
    drawQuotes(); quotesWere = JSON.stringify(tidyQuotes());
    draft = structuredClone(state.habits); drawEditor(); habitsWere = tidyHabits();
    was = read(); turnTo(tabs[0]); $('quotes').scrollTop = $('habits').scrollTop = 0;
    openPane($('settings'));
  }
  function keepSettings() {
    const next = read(), old = was, changed = (name) => next[name] !== old[name];
    was = next;
    keepHabits(); keepQuotes();
    if (changed('sound')) {
      Sound.setOn(next.sound);
      try { localStorage.setItem(KEY + '.quiet', next.sound ? '0' : '1'); } catch { /* storage is off */ }
    }
    if (changed('bubble')) phone.setBubble(next.bubble);
    if (changed('nags')) phone.setNags(next.nags);
    if (changed('startup')) phone.setStartup(next.startup);
    if (changed('place')) phone.setPlace(JSON.parse(next.place));
    if (changed('big')) phone.setBig(next.big);
    if (onPc) {
      // "https://relay.name.workers.dev/" becomes "relay.name.workers.dev". Empty means the one LaunchWick uses.
      const host = $('relay').value.trim().toLowerCase().replace(/^(https?|wss?):\/\//, '').split('/')[0];
      if (host !== phone.relay() && /^([a-z0-9.-]+(:\d+)?)?$/.test(host)) phone.setRelay(host);
    }
  }
  $('corner').onchange = freePlace;
  $('gear').onclick = openSettings;
  $('settings').querySelector('form').onsubmit = keepSettings;

  $('add').onclick = () => {
    draft.push({ id: newId(), name: '', week: L.ALL_WEEK.slice(), subs: [] });
    drawEditor();
    $('editRows').lastChild.querySelector('.cat').focus();
  };
  const tidyHabits = () => draft.map((h) => ({
    ...h, name: h.name.trim(), worth: L.worth(h), subs: h.subs.map((t) => ({ ...t, name: t.name.trim(), worth: L.worth(t) })).filter((t) => t.name),
  })).filter((h) => h.name);
  // Only what was edited here counts, so habits that came from the other device meanwhile stay.
  function keepHabits() {
    const next = tidyHabits();
    if (L.same(next, habitsWere)) return;
    habitsWere = structuredClone(next); state.habits = next; state.habitsAt = L.after(now(), state.habitsAt);
    L.settle(state, today(), now());
    save(); drawAll();
  }
  // Save and a click outside both keep the changes. Cancel, the cross and Escape throw them away.
  // Only a press that starts on the backdrop counts, so dragging a text selection out is safe.
  $('settings').addEventListener('pointerdown', (e) => {
    const d = $('settings'), r = d.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (e.target === d && !inside) { e.preventDefault(); keepSettings(); d.close(); }
  });

  // ---- Buttons and test lab ----
  let quiet = false;
  try { quiet = localStorage.getItem(KEY + '.quiet') === '1'; } catch { /* storage is off */ }
  Sound.setOn(!quiet);
  const syncLabTime = () => { const d = new Date(now()); $('labTime').value = d.getHours() * 60 + d.getMinutes(); };
  $('labToggle').onclick = () => {
    keepSettings();
    clearTimeout(downTimer);
    if (!lab) { save(); lab = true; } else { lab = false; offset = 0; state = load(); }
    $('lab').hidden = !lab;
    $('labToggle').textContent = lab ? 'Leave' : 'Open';
    $('settings').close();
    syncLabTime(); drawAll();
  };
  $('labTime').oninput = () => {
    const d = new Date(now()), m = Number($('labTime').value);
    d.setHours(Math.floor(m / 60), m % 60, 0, 0);
    offset = d.getTime() - Date.now();
    drawAll();
  };
  $('labOne').onclick = () => {
    L.open(state, today()).slice(1).forEach((t) => L.tick(state, now(), t.id, () => .9));
    state.combo = { n: 0, until: 0 };
    drawAll();
  };
  $('labNext').onclick = () => {
    const d = new Date(now()); d.setDate(d.getDate() + 1); d.setHours(8, 0, 0, 0);
    offset = d.getTime() - Date.now(); syncLabTime(); rollDay();
  };
  $('labClear').onclick = () => { delete state.days[today()]; state.combo = { n: 0, until: 0 }; drawAll(); };

  // ---- The Android app ----
  let sure = 0;
  function drawPhone() {
    $('bubbleRow').children[0].textContent = onPc ? 'Tab on the screen' : 'Bubble';
    if (onPc) document.body.classList.toggle('barred', !phone.big());
    clearTimeout(sure); sure = 0;
    $('link').textContent = phone.link() ? 'Unpair' : 'Pair with PC';
    // On the PC the same rows as LaunchWick's phone page: a new phone, the paired one, the relay
    $('pairRow').hidden = $('relayCard').hidden = !onPc;
    $('linkRow').hidden = onPc && !phone.link();
    $('linkTab').querySelector('span').textContent = onPc ? 'Phone app' : 'PC';
    $('pageLink').setAttribute('aria-label', onPc ? 'Phone app' : 'PC');
    // The other device by its name, like in LaunchWick
    $('linkInfo').textContent = !phone.link() ? 'Keeps the same days and habits on both.' : (JSON.parse(phone.link()).name || (onPc ? 'Phone' : 'This PC')) + (linkOn ? ', connected' : '');
  }
  function joinPhone() {
    if (sync) sync.stop();
    sync = null; linkOn = false;
    const link = phone.link();
    if (link) {
      sync = Sync.start({
        link: JSON.parse(link), role: 'pc', name: phone.name(), get: () => (lab ? load() : state), put: absorb,
        status(on) { linkOn = on; heard = Date.now(); drawPhone(); },
        dropped() { phone.setLink(''); joinPhone(); },
        named(name) { const old = phone.link() && JSON.parse(phone.link()); if (old && old.name !== name) phone.setLink(JSON.stringify({ ...old, name })); },
      });
    }
    drawPhone();
  }
  function showCode() {
    const host = phone.relay();
    openPane($('pair'));
    $('code').hidden = !host;
    if (!host) { $('pairHelp').textContent = 'There is no relay yet. Pair your phone with LaunchWick once, or enter an address under Relay.'; return; }
    $('pairHelp').textContent = 'On your phone, open the settings of HabitHell, tap Pair with PC and point it here.';
    const wait = Sync.offer(host, (link) => {
      // A new phone takes the place of the old one
      if (sync) { const old = sync; sync = null; old.forget(); }
      phone.setLink(JSON.stringify(link)); $('pair').close(); joinPhone(); say('Your phone is connected. It knows everything now.');
    });
    Qr.draw($('code'), wait.code);
    $('pair').addEventListener('close', wait.stop, { once: true });
  }
  if (phone) {
    for (const id of ['bubbleRow', 'linkTab', ...(onPc ? ['startupRow', 'place'] : ['nagsRow'])]) $(id).hidden = false;
    $('link').onclick = () => {
      if (!phone.link()) { keepSettings(); $('settings').close(); phone.scan(); return; }
      // Android asks in a window of its own. On the PC the second press within four seconds does it.
      if (!onPc) { phone.forget(); return; }
      if (!sure) { $('link').textContent = 'Press again'; $('linkInfo').textContent = 'Both keep the days they have.'; sure = setTimeout(drawPhone, 4000); return; }
      if (sync) { const old = sync; sync = null; old.forget(); }
      phone.setLink(''); joinPhone();
    };
    if (onPc) {
      $('pairNew').onclick = () => { keepSettings(); showCode(); };
      $('relayChange').onclick = () => { $('relayRow').hidden = true; $('relayField').hidden = false; $('relay').focus(); };
      joinPhone();
      // The page runs on behind the folded tab, so the tab gets a fresh count every minute.
      setInterval(tellShell, 6e4);
      addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]') && !window.HabitHell.back()) phone.hide(); });
    } else drawPhone();
  }
  window.HabitHell = {
    drawPhone,
    say,
    settings: openSettings,
    // Back closes what is open. False when nothing was.
    back() {
      if ($('pair').open) { $('pair').close(); return true; }
      if ($('settings').open) { keepSettings(); $('settings').close(); return true; }
      const scene = ['gold', 'death'].find((id) => !$(id).hidden);
      if (scene) $(scene + 'Close').click();
      return !!scene;
    },
  };

  // ---- Clocks ----
  let moods = 0, lastTick = '';
  function beat() {
    lastBeat = performance.now();
    if (sceneOpen) return;
    const d = dread;
    Back.beat(.3 + d * .7); Fire.beat(.4 + d * .6); Tablets.kick(.06 + d * .16);
    replayAll([$('streak'), $('line'), $('combo').querySelector('b')], 'thump');
  }
  Sound.onbeat = beat;
  function second() {
    // Nobody sees a hidden page. It draws everything again when it shows.
    if (document.hidden) return;
    // A lost day waits until you are there to see it.
    if (!sceneOpen) rollDay();
    const s = Math.floor(L.msLeft(now()) / 1000), p = (n) => String(n).padStart(2, '0');
    const text = `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
    if (text !== lastTick) {
      lastTick = clockText = text; $('clock').textContent = text;
      drawCombo();
    }
    // The sound drives the pulse. Without sound the same heartbeat runs silently.
    const d = dread = L.dread(state, now());
    if (d > .12 && performance.now() - lastBeat > (Sound.context() ? 1700 : (1.25 - d * .75) * 1000)) beat();
    if (++moods % 20 === 0) mood();
    if (moods % 140 === 0 && !hold) say(guilt());
  }
  setInterval(second, 100);

  let prev = 0;
  const settings = $('settings');
  function spring(t) {
    requestAnimationFrame(spring);
    if (!Pace.due(t)) return;
    const dt = Math.min(.05, (t - prev) / 1000 || 0); prev = t;
    // On a phone the settings cover the whole screen, and so does a scene everywhere. What lies behind them rests.
    if (settings.open && !away && Pace.view.w < 760) return;
    if (sceneOpen) { Fx.draw(t, dt); return; }
    shown.v += ((shown.target - shown.fill) * 190 - shown.v * 13) * dt;
    shown.fill += shown.v * dt;
    const fill = `scaleY(${Math.max(0, Math.min(1, shown.fill)).toFixed(4)})`;
    if (fill !== wasFill) $('fill').style.transform = wasFill = fill;
    const d = dread, saved = document.body.classList.contains('clean') ? 1 : 0;
    holy += (saved - holy) * (1 - Math.exp(-1.6 * dt));
    Gaze.draw(t, dt);
    Back.draw(t, dt, clockText || '00:00:00', Gaze.look, d, holy, [9 + Gaze.look.y * 9, Gaze.look.x * 5], Tablets.solid());
    Fire.draw(t, dt, shown.fill, Gaze.look, holy);
    Tablets.draw(dt, Gaze.look);
    // The year lies at your feet and looks up at the pointer.
    $('past').style.transform = `perspective(1100px) rotateX(${(9 + Gaze.look.y * 9).toFixed(2)}deg) rotateY(${(Gaze.look.x * 5).toFixed(2)}deg)`;
    const level = `translateY(${-Fire.level().toFixed(1)}px)`;
    if (level !== wasPercent) $('percent').style.transform = wasPercent = level;
    Fx.draw(t, dt);
  }

  document.addEventListener('visibilitychange', () => {
    cancel(); Sound.sleep(document.hidden);
    // Another tab, or the bubble's panel, may have changed the day meanwhile.
    if (document.hidden) return;
    shownAt = Date.now();
    if (sync) sync.hurry();
    if (!lab && !sceneOpen) { state = load(); drawAll(); rollDay(); second(); }
  });
  addEventListener('storage', (e) => { if (e.key === KEY && e.newValue) absorb(load()); });
  addEventListener('pointerdown', () => Sound.start(), { once: true });
  // Browsers allow sound only after a touch. The Android app allows it from the start.
  if (phone) Sound.start();

  if (today() < state.lastSeen) state.lastSeen = today();
  save(); drawAll(); second(); requestAnimationFrame(spring);
})();
