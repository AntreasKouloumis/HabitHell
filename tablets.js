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
    const el = $(id), slab = document.createElement('div'), stone = document.createElement('canvas'), list = document.createElement('div');
    const empty = document.createElement('p');
    slab.className = 'slab uncut'; stone.className = 'stone'; list.className = 'list'; empty.className = 'empty';
    empty.textContent = 'Nothing is carved here for today.';
    slab.append(stone, list, empty); el.append(slab);
    // `rock` is the cut stone, `light` what falls on it, `mask` where light may fall.
    const [rock, light, mask] = [0, 0, 0].map(() => document.createElement('canvas'));
    return { n, el, slab, stone, rock, light, mask, lit: null, wide: 0, high: 0, list, empty, cut: '', debris: null, items: [], cats: [], plan: [], sum: 0 };
  });
  let fitted = '', fits = [], day = { dread: 0, clean: false }, solid = null;
  let room = null;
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
    const phone = Pace.view.w < 760, foot = phone ? 22 : 34;
    // Measured once per size of the screen, not at every tick.
    room = room || { top: parseFloat(getComputedStyle(sides[0].el).getPropertyValue('--top')), high: sides[0].el.clientHeight, wide: sides[0].slab.offsetWidth };
    const top = room.top, tall = Math.min(room.high - 14 - top - foot, (phone ? 50 : 54) * Math.max(3, ...sides.map((s) => s.sum)));
    for (const s of sides) {
      const unit = Math.min(tall / Math.max(1, s.sum), phone ? 58 : 66);
      let y = 0;
      for (const [i, part] of s.plan) { i.ty = y; i.th = part * unit; y += i.th; }
      // The stone gets a little wider towards the bottom, and the bands follow it.
      if (s.tall !== top + tall + foot) solid = null;
      s.top = top; s.tall = top + tall + foot; s.taper = phone ? { inner: [3, 1], outer: [6, 10] } : { inner: [9, 3], outer: [13, 5] };
      s.slab.style.height = s.tall.toFixed(1) + 'px';
      // On the parent, because the slab turns in every frame, and with a variable of its own that would style all rows again.
      s.el.style.setProperty('--unit', s.unit = unit.toFixed(1) + 'px');
    }
    // A name that is too long for its ribbon gets smaller letters.
    const names = sides.flatMap((s) => s.items.filter((i) => i.el.matches('.head')).map((i) => i.el.firstChild));
    // Measuring lays the page out, so it only happens when a name or its room changed.
    const now = [Pace.view.w, room.wide, sides[0].unit, sides[1].unit, document.fonts.status, ...names.map((e) => e.textContent)].join('|');
    if (now !== fitted) {
      fitted = now;
      for (const e of names) e.style.fontSize = '';
      fits = new Map(names.map((e) => [e, e.clientWidth / e.scrollWidth]));
      names.forEach((e) => { if (fits.get(e) < 1) e.style.fontSize = Math.max(.55, fits.get(e) * .97).toFixed(2) + 'em'; });
    }
    // Rows on the move get a layer of their own, or the letters of the whole tablet would be painted again in every frame.
    for (const s of sides) for (const i of s.items) i.el.classList.toggle('moving', !snap && Math.abs(i.ty - i.y) > .5);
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
      Stone.carve(s.rock, w, h, { dir: s.n ? 1 : -1, shift: s.n * 733, tone: s.n ? Stone.SAND : Stone.COOL, arch: parseFloat(getComputedStyle(s.slab).getPropertyValue('--top')) * .8, ...s.taper }).then(() => { frame(s, w, h); s.slab.classList.remove('uncut'); solid = null; });
    }
  }

  // Where the light may fall: on the face, fading out before the raw rock at the bottom and on the outer side, or its corner shows as a sharp line.
  function frame(s, w, h) {
    const k = s.rock.width / (w + Stone.PAD * 2) / 2, g = s.mask.getContext('2d');
    for (const c of [s.mask, s.light]) { c.width = Math.round(s.rock.width / 2); c.height = Math.round(s.rock.height / 2); }
    s.stone.width = s.rock.width; s.stone.height = s.rock.height;
    const at = s.n ? { x: 7, y: 7, w: w - 17, h: h - 19 } : { x: 10, y: 7, w: w - 17, h: h - 19 };
    g.setTransform(k, 0, 0, k, Stone.PAD * k, Stone.PAD * k);
    const fade = (x0, y0, x1, y1, from) => { const f = g.createLinearGradient(x0, y0, x1, y1); f.addColorStop(from, '#000'); f.addColorStop(1, 'rgb(0 0 0 / 0)'); return f; };
    g.fillStyle = fade(0, at.y, 0, at.y + at.h, 1 - 40 / at.h); g.fillRect(at.x, at.y, at.w, at.h);
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = s.n ? fade(at.x, 0, at.x + at.w, 0, 1 - 36 / at.w) : fade(at.x + at.w, 0, at.x, 0, 1 - 36 / at.w); g.fillRect(-Stone.PAD, -Stone.PAD, w + Stone.PAD * 2, h + Stone.PAD * 2);
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(s.rock, 0, 0, s.mask.width, s.mask.height);
    Object.assign(s, { at, k, lit: null });
    shine(s, s.wide * (.5 + (s.n ? -.3 : .3)), s.high * .4);
  }
  // Firelight from below and a lamp that follows the pointer, painted into the stone. As layers of the page they had to be blended again in every frame.
  function shine(s, x, y) {
    const { dread, clean } = day, { at, k } = s, g = s.light.getContext('2d');
    s.lit = { x, y, dread, clean, when: performance.now() };
    const fill = (f, stops) => { stops.forEach(([p, c]) => f.addColorStop(p, c)); g.fillStyle = f; g.fillRect(0, 0, at.w, at.h); };
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, s.light.width, s.light.height);
    g.setTransform(k, 0, 0, k, (Stone.PAD + at.x) * k, (Stone.PAD + at.y) * k);
    fill(g.createLinearGradient(0, at.h, 0, 0), clean ? [[0, 'rgb(255 190 70 / .7)'], [1, 'rgb(255 190 70 / .25)']] : [[0, `rgb(255 70 15 / ${.10 + dread * .50})`], [.45, 'rgb(255 70 15 / 0)']]);
    fill(g.createRadialGradient(x, y, 0, x, y, clean ? 260 : 280), clean ? [[0, 'rgb(255 240 205 / .85)'], [1, 'rgb(255 240 205 / 0)']] : [[0, 'rgb(255 240 215 / .60)'], [1, 'rgb(255 240 215 / 0)']]);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-in'; g.drawImage(s.mask, 0, 0);
    const o = s.stone.getContext('2d');
    o.globalCompositeOperation = 'copy'; o.drawImage(s.rock, 0, 0);
    o.globalCompositeOperation = 'soft-light'; o.drawImage(s.light, 0, 0, s.stone.width, s.stone.height);
  }

  root.Tablets = {
    mood(dread, clean) { day = { dread: Number(dread.toFixed(2)), clean }; },
    // The parts of the screen where nothing but stone can be seen, well inside the edges, so a turn never uncovers them.
    solid() {
      if (!Place.still() || sides.some((s) => s.debris || !s.lit || s.slab.matches('.uncut'))) return [];
      if (!solid) solid = sides.map((s) => {
        const r = s.el.getBoundingClientRect(), x = r.left + s.slab.offsetLeft, y = r.top + s.slab.offsetTop, w = s.slab.offsetWidth, h = s.slab.offsetHeight, side = w * .1 + 8;
        return { left: x + side, right: x + w - side, top: y + s.top + h * .05, bottom: y + h - 20 - h * .05 };
      });
      return solid;
    },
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
        // Its light is wide and soft, so a step of a few pixels cannot be seen.
        const lit = s.lit, x = s.wide * (.5 + look.x * .7 + dir * .3), y = s.high * (.4 - look.y * .5), step = Pace.phone ? 3 : 1;
        if (lit && !s.debris && (lit.dread !== day.dread || lit.clean !== day.clean || (Math.hypot(x - lit.x, y - lit.y) > step && performance.now() - lit.when > 30))) shine(s, x, y);
      }
      if (settled) return;
      Pace.wake(100);
      const ease = snap ? 1 : 1 - Math.exp(-9 * dt);
      snap = false; settled = true;
      for (const s of sides) for (const i of s.items) {
        i.y += (i.ty - i.y) * ease; i.h += (i.th - i.h) * ease;
        if (Math.abs(i.ty - i.y) + Math.abs(i.th - i.h) > .15) settled = false; else { i.y = i.ty; i.h = i.th; i.el.classList.remove('moving'); }
        i.el.style.transform = `translateY(${i.y.toFixed(2)}px)`; const high = i.h.toFixed(2) + 'px';
        if (i.high !== high) i.el.style.height = i.high = high;
        if (i.el.matches('.head')) for (const [side, [top, foot]] of Object.entries(s.taper)) i.el.style.setProperty('--' + side, (top - (top + foot) * (s.top + i.y + i.h / 2) / s.tall).toFixed(1) + 'px');
      }
    },
  };
  new ResizeObserver(() => { room = solid = null; if (live) { targets(); snap = true; } }).observe($('arena'));
})(window);
