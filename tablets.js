// The two habit lists are carved into a pair of stone tablets.
// Every task is always on them. Open ones rise to the top, finished ones sink and turn to gold.
(function (root) {
  const $ = (id) => document.getElementById(id);
  const QUILL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="vane" d="M7.2 16.2C6.6 10.6 11.6 4 22 1.2c.2 5-2 9.4-5.4 11.6l-2-.2.7 1.7c-2.300 1.600-5.200 2.400-8.100 1.900z"/><path d="M2.300 22 17 6.200M9.500 22.300h12"/></svg>';
  const sides = ['left', 'right'].map((id, n) => {
    const el = $(id), slab = document.createElement('div'), stone = document.createElement('canvas'), light = document.createElement('div'), list = document.createElement('div');
    const pen = document.createElement('button'), empty = document.createElement('p');
    slab.className = 'slab'; stone.className = 'stone'; light.className = 'light'; list.className = 'list'; pen.className = 'pen'; empty.className = 'empty';
    empty.textContent = 'Nothing is carved here for today.';
    pen.type = 'button'; pen.innerHTML = QUILL; pen.title = 'Edit habits'; pen.setAttribute('aria-label', 'Edit habits');
    pen.onclick = () => root.Tablets.onedit();
    slab.append(stone, light, list, empty, pen); el.append(slab);
    return { n, slab, stone, list, empty, cut: '', debris: null, items: [], cats: [], plan: [], sum: 0 };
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
      s.sum = s.plan.reduce((n, p) => n + p[1], 0);
      s.empty.hidden = s.sum > 0;
    }
    // Both tablets always have the same height, however the tasks are split.
    const phone = innerWidth < 760, top = parseFloat(getComputedStyle(sides[0].slab).getPropertyValue('--top')), foot = phone ? 16 : 20;
    const room = $('left').clientHeight - 8 - top - foot, tall = Math.min(room, (phone ? 50 : 54) * Math.max(3, ...sides.map((s) => s.sum)));
    for (const s of sides) {
      const unit = Math.min(tall / Math.max(1, s.sum), phone ? 58 : 66);
      let y = 0;
      for (const [i, part] of s.plan) { i.ty = y; i.th = part * unit; y += i.th; }
      s.slab.style.height = (top + tall + foot).toFixed(1) + 'px';
      s.slab.style.setProperty('--unit', unit.toFixed(1) + 'px');
    }
    settled = false;
    clearTimeout(carving);
    carving = setTimeout(carve, sides[0].cut ? 140 : 0);
  }
  // Cutting stone takes a moment, so it only happens when the size really changed.
  function carve() {
    for (const s of sides) {
      const w = s.slab.offsetWidth, h = s.slab.offsetHeight, size = w + 'x' + h;
      if (size === s.cut || !w) continue;
      s.cut = size;
      Stone.carve(s.stone, w, h, { dir: s.n ? 1 : -1, shift: s.n * 733 });
    }
  }

  root.Tablets = {
    onedit() {},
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
        s.slab.style.transform = `translateZ(${(kick * 16).toFixed(1)}px) rotateY(${(dir * (9 + kick * 4) + look.x * 8).toFixed(2)}deg) rotateX(${(look.y * 5).toFixed(2)}deg)`;
        if (s.debris) for (const el of s.debris) el.style.transform = s.slab.style.transform;
        s.slab.style.setProperty('--lx', (50 + look.x * 70 + dir * 30).toFixed(1) + '%');
        s.slab.style.setProperty('--ly', (40 - look.y * 50).toFixed(1) + '%');
      }
      if (settled) return;
      const ease = snap ? 1 : 1 - Math.exp(-9 * dt);
      snap = false; settled = true;
      for (const s of sides) for (const i of s.items) {
        i.y += (i.ty - i.y) * ease; i.h += (i.th - i.h) * ease;
        if (Math.abs(i.ty - i.y) + Math.abs(i.th - i.h) > .15) settled = false; else { i.y = i.ty; i.h = i.th; }
        i.el.style.transform = `translateY(${i.y.toFixed(2)}px)`; i.el.style.height = i.h.toFixed(2) + 'px';
      }
    },
  };
  new ResizeObserver(() => { if (live) { targets(); snap = true; } }).observe($('arena'));
})(window);
