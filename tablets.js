// The two habit lists are carved into a pair of stone tablets.
// Every task is always on them. Open ones rise to the top, finished ones sink and turn to gold.
(function (root) {
  const $ = (id) => document.getElementById(id);
  // The ornament between two habits, bronze with a lit lower edge. shatter.js draws the same picture on the shards.
  const HALF = '<path d="M2 10 98 8.900v2.200z"/><path class="o" d="M96 10c6 0 7-5 12-5 4 0 4.500 4 1.500 4.600M96 10c6 0 7 5 12 5 4 0 4.500-4 1.500-4.600"/>';
  const FORM = `<g>${HALF}</g><g transform="matrix(-1 0 0 1 240 0)">${HALF}</g><path class="o" d="M120 1.500 128.500 10 120 18.500 111.500 10z"/><path d="M120 5.500 124.500 10 120 14.500 115.500 10z"/>`;
  const rule = new Image();
  rule.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="63" viewBox="0 0 240 21"><style>.o{fill:none;stroke-width:1.700}.a{fill:#fff0d2;stroke:#fff0d2;opacity:.75}.b{fill:#62400f;stroke:#62400f}path:not(.o){stroke:none}</style><g class="a" transform="translate(0 1.500)">${FORM}</g><g class="b">${FORM}</g></svg>`);
  document.documentElement.style.setProperty('--rule', `url("${rule.src}")`);
  const sides = ['left', 'right'].map((id, n) => {
    const el = $(id), slab = document.createElement('div'), stone = document.createElement('canvas'), light = document.createElement('div'), lamp = document.createElement('i'), list = document.createElement('div');
    const empty = document.createElement('p');
    slab.className = 'slab uncut'; stone.className = 'stone'; light.className = 'light'; list.className = 'list'; empty.className = 'empty';
    empty.textContent = 'Nothing is carved here for today.';
    light.append(lamp); slab.append(stone, light, list, empty); el.append(slab);
    return { n, slab, stone, lamp, wide: 0, high: 0, list, empty, cut: '', debris: null, items: [], cats: [], plan: [], sum: 0 };
  });
  let carving = 0, settled = false, kick = 0, snap = true, live = null;

  function targets() {
    const { state, key, L } = live, ticks = L.ticksOf(state, key);
    for (const s of sides) {
      s.plan = [];
      for (const h of s.cats.slice().sort((a, b) => L.catDone(state, key, a) - L.catDone(state, key, b))) {
        if (h.subs.length) s.plan.push([s.items.find((i) => i.key === 'cat:' + h.id), .72]);
        for (const t of L.leaves(h).slice().sort((a, b) => !!ticks[a.id] - !!ticks[b.id])) s.plan.push([s.items.find((i) => i.key === t.id), 1]);
      }
      s.plan.forEach(([i], n) => i.el.classList.toggle('ruled', n < s.plan.length - 1 && i.el.matches('.row')));
      s.sum = s.plan.reduce((n, p) => n + p[1], 0);
      s.empty.hidden = s.sum > 0;
    }
    // Both tablets always have the same height, however the tasks are split.
    const phone = innerWidth < 760, top = parseFloat(getComputedStyle(sides[0].slab).getPropertyValue('--top')), foot = phone ? 22 : 34;
    const room = $('left').clientHeight - 14 - top - foot, tall = Math.min(room, (phone ? 50 : 54) * Math.max(3, ...sides.map((s) => s.sum)));
    for (const s of sides) {
      const unit = Math.min(tall / Math.max(1, s.sum), phone ? 58 : 66);
      let y = 0;
      for (const [i, part] of s.plan) { i.ty = y; i.th = part * unit; y += i.th; }
      // The stone gets a little wider towards the bottom, and the bands follow it.
      s.top = top; s.tall = top + tall + foot; s.taper = phone ? { inner: [3, 1], outer: [6, 10] } : { inner: [9, 3], outer: [13, 5] };
      s.slab.style.height = s.tall.toFixed(1) + 'px';
      s.slab.style.setProperty('--unit', unit.toFixed(1) + 'px');
    }
    // A name that is too long for its ribbon gets smaller letters.
    const names = sides.flatMap((s) => s.plan.filter(([i]) => i.el.matches('.head')).map(([i]) => i.el.firstChild));
    for (const e of names) e.style.fontSize = '';
    const fits = names.map((e) => e.clientWidth / e.scrollWidth);
    names.forEach((e, n) => { if (fits[n] < 1) e.style.fontSize = Math.max(.55, fits[n] * .97).toFixed(2) + 'em'; });
    settled = false;
    clearTimeout(carving);
    carving = setTimeout(carve, sides[0].cut ? 140 : 0);
  }
  // Cutting stone takes a moment, so it only happens when the size really changed.
  function carve() {
    for (const s of sides) {
      const w = s.slab.offsetWidth, h = s.slab.offsetHeight, size = w + 'x' + h;
      if (size === s.cut || !w) continue;
      s.cut = size; s.wide = w - 14; s.high = h - 14;
      Stone.carve(s.stone, w, h, { dir: s.n ? 1 : -1, shift: s.n * 733, tone: s.n ? Stone.SAND : Stone.COOL, arch: parseFloat(getComputedStyle(s.slab).getPropertyValue('--top')) * .8, ...s.taper }).then(() => s.slab.classList.remove('uncut'));
    }
  }

  root.Tablets = {
    rule,
    // `parts` holds the categories of the left and the right tablet.
    build(parts, make) {
      for (const s of sides) { s.items = []; s.cats = []; s.list.replaceChildren(); }
      for (const s of sides) for (const h of parts[s.n]) {
        s.cats.push(h);
        for (const [key, el] of make(h)) { s.items.push({ key, el, y: 0, h: 0, ty: 0, th: 0 }); s.list.append(el); }
      }
      snap = true;
    },
    update(now) { live = now; targets(); },
    // The tablet a task is on, and whether everything on it is done.
    side: (id) => sides.findIndex((s) => s.items.some((i) => i.key === id)),
    whole: (n) => sides[n].cats.length > 0 && sides[n].cats.every((h) => live.L.catDone(live.state, live.key, h)),
    shatter(n, hooks) {
      const s = sides[n];
      if (s.debris) return;
      s.debris = Shatter.shatter(s.slab, { ...hooks, ondone() { s.debris = null; } });
    },
    box: (n) => sides[n].slab.getBoundingClientRect(),
    kick(n) { kick = Math.max(kick, n); },
    draw(dt, look) {
      kick *= Math.exp(-5 * dt);
      for (const s of sides) {
        const dir = s.n ? -1 : 1;
        const turn = `translateZ(${(kick * 16).toFixed(1)}px) rotateY(${(dir * (9 + kick * 4) + look.x * 8).toFixed(2)}deg) rotateX(${(look.y * 5).toFixed(2)}deg)`;
        s.slab.style.transform = turn;
        if (s.debris) for (const el of s.debris) el.style.transform = turn;
        // The lamp is a picture that moves, so nothing has to be painted again.
        s.lamp.style.transform = `translate3d(${(s.wide * (.5 + look.x * .7 + dir * .3)).toFixed(1)}px, ${(s.high * (.4 - look.y * .5)).toFixed(1)}px, 0)`;
      }
      if (settled) return;
      const ease = snap ? 1 : 1 - Math.exp(-9 * dt);
      snap = false; settled = true;
      for (const s of sides) for (const i of s.items) {
        i.y += (i.ty - i.y) * ease; i.h += (i.th - i.h) * ease;
        if (Math.abs(i.ty - i.y) + Math.abs(i.th - i.h) > .15) settled = false; else { i.y = i.ty; i.h = i.th; }
        i.el.style.transform = `translateY(${i.y.toFixed(2)}px)`; const high = i.h.toFixed(2) + 'px';
        if (i.high !== high) i.el.style.height = i.high = high;
        if (i.el.matches('.head')) for (const [side, [top, foot]] of Object.entries(s.taper)) i.el.style.setProperty('--' + side, (top - (top + foot) * (s.top + i.y + i.h / 2) / s.tall).toFixed(1) + 'px');
      }
    },
  };
  new ResizeObserver(() => { if (live) { targets(); snap = true; } }).observe($('arena'));
})(window);
