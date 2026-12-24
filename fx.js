// Halos, comets, sparks, rays, shake and flash. Everything here is light, so it is drawn additively.
(function (root) {
  const canvas = document.getElementById('fx');
  let g = canvas.getContext('2d');
  const app = document.getElementById('app'), haloSpot = document.getElementById('haloSpot');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let W, H, parts = [], dread = 0, clean = false, shake = 0, frozenUntil = 0, fine = Pace.phone ? 1.5 : 2;
  const finest = fine;
  let zoom = 0, zoomV = 0, moved = false, lit = 0, litTo = 0, crownKick = 0;
  const hero = { spin: 0, extra: 0, size: 1, v: 0 };
  const TAU = Math.PI * 2;
  const rnd = (a, b) => a + Math.random() * (b - a);

  function size() {
    const r = Math.min(devicePixelRatio || 1, fine);
    W = innerWidth; H = innerHeight;
    canvas.width = W * r; canvas.height = H * r;
    g.setTransform(r, 0, 0, r, 0, 0);
  }
  addEventListener('resize', size); size();
  Pace.onslow((share) => { fine = Math.max(1, finest * share); size(); });

  // Soft light, drawn once and reused.
  function sprite(stops) {
    const c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = c.height = 64;
    const grad = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    stops.forEach(([at, color]) => grad.addColorStop(at, color));
    x.fillStyle = grad; x.fillRect(0, 0, 64, 64);
    return c;
  }
  const FIRE = sprite([[0, 'rgba(255,236,190,1)'], [.22, 'rgba(255,150,45,.75)'], [.55, 'rgba(255,60,12,.22)'], [1, 'rgba(255,30,0,0)']]);
  const HOLY = sprite([[0, 'rgba(255,255,240,1)'], [.2, 'rgba(255,222,130,.7)'], [.55, 'rgba(255,180,50,.18)'], [1, 'rgba(255,160,20,0)']]);
  const dot = (img, x, y, r) => g.drawImage(img, x - r, y - r, r * 2, r * 2);

  // ---- A halo: a round gold ring in 3D, lit from above, wrapped in glow ----
  const GOLD = Array.from({ length: 33 }, (_, i) => {
    const k = i / 32 * 3, stops = [[104, 46, 6], [214, 132, 22], [255, 208, 92], [255, 252, 226]], j = Math.min(2, Math.floor(k)), f = k - j;
    return `rgb(${stops[j].map((c, n) => Math.round(c + (stops[j + 1][n] - c) * f))})`;
  });
  function halo(x, y, r, tilt, spin, roll, { alpha = 1, thick = r * .2, part = 1, steps = 24 } = {}) {
    const ct = Math.cos(tilt), st = Math.sin(tilt), cs = Math.cos(spin), ss = Math.sin(spin), cr = Math.cos(roll), sr = Math.sin(roll);
    const pts = [], halves = Array.from({ length: steps + 1 }, (_, i) => i / steps * 2 - 1);
    // The lit piece ends exactly where the fill ends, however short it is.
    if (part > 0 && part < 1) { halves.push(-part, part); halves.sort((p, q) => p - q); }
    for (const half of halves) {
      // Starts at the front and closes at the back, so a partly lit ring fills toward the far side.
      const a = Math.PI / 2 + half * Math.PI, cx = Math.cos(a), cy = Math.sin(a);
      const y1 = cy * ct, z1 = cy * st, x2 = cx * cs + z1 * ss, z2 = z1 * cs - cx * ss;
      pts.push({ x: x + (x2 * cr - y1 * sr) * r, y: y + (x2 * sr + y1 * cr) * r, z: z2, ny: x2 * sr + y1 * cr, nx: x2 * cr - y1 * sr, on: Math.abs(half) <= part });
    }
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.globalCompositeOperation = 'lighter';
    if (part > 0) {
      g.beginPath();
      let pen = false;
      for (const p of pts) { if (p.on) { pen ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); pen = true; } }
      for (const [w, a] of [[5.2, .06], [3.2, .11], [1.9, .22]]) { g.globalAlpha = a * alpha; g.strokeStyle = '#ffa630'; g.lineWidth = thick * w; g.stroke(); }
    }
    g.globalCompositeOperation = 'source-over';
    // Far half first. In each half the gold comes last, so the dark ring's round ends never cover the ends of the fill.
    const layer = ([a, b]) => (a.z + b.z > 0 ? 2 : 0) + (a.on && b.on ? 1 : 0);
    const segs = pts.slice(1).map((b, i) => [pts[i], b]).sort((p, q) => layer(p) - layer(q) || p[0].z + p[1].z - q[0].z - q[1].z);
    for (const [a, b] of segs) {
      const z = (a.z + b.z) / 2, on = a.on && b.on, up = -(a.ny + b.ny) / 2, w = thick * (1 + z * .28);
      const k = Math.max(0, Math.min(1, .52 + up * .3 + z * .2));
      g.globalAlpha = alpha;
      g.strokeStyle = on ? GOLD[Math.round(k * 32)] : `rgb(${[46, 38, 40].map((c) => Math.round(c * (.55 + k)))})`; g.lineWidth = w;
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    }
    // One hot line along the top of the tube makes it read as round.
    for (const on of [true, false]) {
      g.beginPath();
      let pen = false;
      for (const p of pts) { if (p.on === on && p.z > -.35) { pen ? g.lineTo(p.x, p.y - thick * .22) : g.moveTo(p.x, p.y - thick * .22); pen = true; } else pen = false; }
      g.globalAlpha = alpha * (on ? .85 : .2); g.strokeStyle = on ? '#fffbe6' : '#a79aa0'; g.lineWidth = thick * .24; g.stroke();
    }
    g.globalAlpha = 1;
  }

  // The two halos that are always there turn slowly, so each keeps its picture until it turned enough to see.
  function still(kept, x, y, r, tilt, spin, roll, o) {
    const ratio = Math.min(devicePixelRatio || 1, 2), now = [r / 12, tilt, spin, roll, o.part * 8], half = Math.ceil(r + o.thick * 3);
    if (!kept.at || now.some((v, i) => Math.abs(v - kept.at[i]) > .02) || (o.part >= 1) !== kept.full) {
      const c = kept.c = kept.c || document.createElement('canvas'), screen = g, wide = Math.ceil(half * 2 * ratio);
      if (Math.min(c.width, c.height) < wide) c.width = c.height = Math.ceil(wide * 1.1);
      g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(ratio, 0, 0, ratio, 0, 0);
      halo(half, half, r, tilt, spin, roll, o);
      g = screen; Object.assign(kept, { at: now, full: o.part >= 1, half, wide: half * 2 * ratio });
    }
    g.drawImage(kept.c, 0, 0, kept.wide, kept.wide, x - kept.half, y - kept.half, kept.half * 2, kept.half * 2);
  }
  const crown = {}, purse = {};

  // Flying halos come from a film strip, because drawing each one from scratch is slow.
  const FILM = 24, CELL = 112, film = document.createElement('canvas');
  film.width = FILM * CELL; film.height = CELL;
  {
    const screen = g; const x = film.getContext('2d');
    g = x;
    for (let i = 0; i < FILM; i++) {
      const s = i / FILM * TAU;
      halo(CELL * (i + .5), CELL / 2, 34, 1.08 + Math.sin(s) * .35, Math.cos(s) * .7, 0, { thick: 7.5, steps: 48 });
    }
    g = screen;
  }
  // The tablets wear the same halos as pictures: a lit and an unlit one for the scores, and small ones for the headings.
  const rings = {};
  for (const [name, part, thick, tilt] of [['halo-on', 1, 8, .5], ['halo-off', 0, 6.5, .5], ['pip-on', 1, 13, .95], ['pip-off', 0, 13, .95]]) {
    const screen = g, ring = document.createElement('canvas'), out = document.createElement('canvas');
    ring.width = ring.height = out.width = out.height = 144;
    g = ring.getContext('2d'); halo(72, 70, 44, tilt, .28, -.2, { thick, part, steps: 64 }); g = screen;
    const o = out.getContext('2d');
    o.shadowColor = 'rgba(30,10,0,.7)'; o.shadowBlur = 4; o.shadowOffsetX = 2; o.shadowOffsetY = 5;
    o.drawImage(ring, 0, 0);
    rings[name] = out;
    document.documentElement.style.setProperty('--' + name, `url(${out.toDataURL()})`);
  }
  function cheap(x, y, r, spin, roll) {
    const i = Math.floor(((spin / TAU) % 1) * FILM), size = CELL * r / 34;
    g.save(); g.translate(x, y); g.rotate(roll); g.drawImage(film, i * CELL, 0, CELL, CELL, -size / 2, -size / 2, size, size); g.restore();
  }

  const add = (p) => { if (p.kind !== 'ember') Pace.wake(400); parts.push(Object.assign({ age: 0, vx: 0, vy: 0 }, p)); };

  function burst(x, y, n, colors, power = 1) {
    if (calm.matches) n = Math.min(n, 10);
    for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU), v = rnd(100, 900) * power;
      add({ kind: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 160, life: rnd(.4, 1.1), size: rnd(1.2, 3), color: colors[i % colors.length] });
    }
  }
  // Halos open up, hang for a moment, then rise into the counter.
  function fly(x, y, target, n, onLand) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU), v = rnd(60, 200);
      add({
        kind: 'halo', x, y, ox: x, oy: y, sx: Math.max(30, Math.min(W - 30, x + Math.cos(a) * v)), sy: Math.max(30, y + Math.sin(a) * v * .8 - 40), target,
        age: -i * .04, life: rnd(1.05, 1.35), size: rnd(13, 25), spin: rnd(0, TAU), roll: rnd(-.5, .5), turn: rnd(3, 7), land: () => onLand(i, n),
      });
    }
  }
  function fireball(x, y, to, onLand) { add({ kind: 'ball', x, y, ox: x, oy: y, to, life: .42, land: onLand }); }

  // The number with its glow, in each of its three colours. Blurring it again in every frame is slow.
  function words(text, size) {
    const r = Math.min(devicePixelRatio || 1, fine), font = `700 ${size}px Bahnschrift, "Roboto Condensed", sans-serif-condensed, sans-serif`;
    g.font = font;
    const wide = g.measureText(text).width + 80, high = size * 2 + 80;
    return { wide, high, words: ['#ffffff', '#ffe3a0', '#ffb14a'].map((color, i) => {
      // The first one appears at more than twice its size.
      const c = document.createElement('canvas'), x = c.getContext('2d'), z = r * (i ? 1.12 : 1.8);
      c.width = Math.ceil(wide * z); c.height = Math.ceil(high * z);
      x.setTransform(z, 0, 0, z, 0, 0);
      x.font = font; x.textAlign = 'center'; x.shadowColor = '#ff5a10'; x.shadowBlur = 30 * z / r; x.fillStyle = color;
      x.fillText(text, wide / 2, high / 2);
      return c;
    }) };
  }

  function step(p, k, dt) {
    g.globalCompositeOperation = 'lighter';
    if (p.kind === 'halo') {
      let r = p.size;
      if (k < .45) {
        const e = 1 - (1 - k / .45) ** 3;
        p.x = p.ox + (p.sx - p.ox) * e; p.y = p.oy + (p.sy - p.oy) * e;
        r *= .2 + (e < .65 ? e / .65 * 1.15 : 1.15 - (e - .65) / .35 * .35);
      } else {
        const e = ((k - .45) / .55) ** 3;
        p.x = p.sx + (p.target.x - p.sx) * e; p.y = p.sy + (p.target.y - p.sy) * e - Math.sin(e * Math.PI) * 46;
        r *= 1 - e * .3;
        if (Math.random() < .5) add({ kind: 'mote', x: p.x, y: p.y, vy: 20, life: .4, size: 7, holy: true });
      }
      p.spin += p.turn * dt;
      g.globalCompositeOperation = 'source-over';
      cheap(p.x, p.y, r, p.spin, p.roll);
    } else if (p.kind === 'ball') {
      const e = k * k, to = p.to();
      p.x = p.ox + (to.x - p.ox) * e; p.y = p.oy + (to.y - p.oy) * e - Math.sin(k * Math.PI) * 60;
      for (let i = 0; i < 3; i++) add({ kind: 'mote', x: p.x + rnd(-5, 5), y: p.y + rnd(-5, 5), vx: rnd(-20, 20), vy: rnd(-50, 0), life: rnd(.25, .55), size: rnd(12, 26) });
      dot(FIRE, p.x, p.y, 46); dot(HOLY, p.x, p.y, 20);
    } else if (p.kind === 'mote' || p.kind === 'ember') {
      if (p.kind === 'ember') p.vx += rnd(-90, 90) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      g.globalAlpha = p.kind === 'ember' ? Math.sin(k * Math.PI) * (.5 + .5 * Math.sin(p.age * 14 + p.size)) : 1 - k;
      dot(p.holy ? HOLY : FIRE, p.x, p.y, p.size * (1 - k * .5));
    } else if (p.kind === 'ring') {
      const e = 1 - (1 - k) ** 3;
      g.globalAlpha = (1 - k) ** 2; g.strokeStyle = p.color; g.lineWidth = p.width * (1 - e) + .8;
      g.beginPath(); g.ellipse(p.x, p.y, p.size * e, p.size * e * (p.flat || 1), 0, 0, TAU); g.stroke();
    } else if (p.kind === 'rays') {
      const len = p.size * (1 - (1 - k) ** 2);
      g.save(); g.translate(p.x, p.y); g.rotate(p.rz + k * .35); g.globalAlpha = (1 - k) ** 2 * .5;
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, len + 1);
      grad.addColorStop(0, 'rgba(255,214,130,.9)'); grad.addColorStop(1, 'rgba(255,90,20,0)'); g.fillStyle = grad;
      for (const w of p.widths) { g.rotate(TAU / p.widths.length); g.beginPath(); g.moveTo(0, 0); g.lineTo(len, -len * w); g.lineTo(len, len * w); g.fill(); }
      g.restore();
    } else if (p.kind === 'text') {
      const pop = k < .1 ? 2.4 - k / .1 * 1.4 : 1 + k * .12;
      p.y -= 60 * dt * (1 - k);
      g.save(); g.translate(p.x, p.y); g.scale(pop, pop); g.globalAlpha = Math.min(1, (1 - k) * 2.5);
      g.globalCompositeOperation = 'source-over';
      const word = p.words[k < .16 ? 0 : k < .5 ? 1 : 2];
      g.drawImage(word, -p.wide / 2, -p.high / 2, p.wide, p.high);
      g.globalCompositeOperation = 'lighter'; g.globalAlpha *= Math.max(0, 1 - k * 4);
      const w = p.size * 5 * (.4 + k * 4); g.drawImage(FIRE, -w, -p.size * .36 - p.size * .16, w * 2, p.size * .32);
      g.restore();
    } else {
      p.vy += (p.pull ? 0 : 1300) * dt; p.vx *= 1 - 1.6 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      g.globalAlpha = 1 - k * k; g.strokeStyle = p.color; g.lineWidth = p.size; g.lineCap = 'round';
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * .03, p.y - p.vy * .03); g.stroke();
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  function draw(t, dt) {
    if (t < frozenUntil) return;
    if (!calm.matches && Math.random() < dt * (clean ? 9 : 3 + dread * 34)) {
      add({ kind: 'ember', x: rnd(0, W), y: clean ? rnd(0, H) : H + 8, vx: rnd(-20, 20), vy: rnd(-40, -170) * (.4 + dread), life: rnd(3, 6), size: rnd(3, 9), holy: clean });
    }
    g.clearRect(0, 0, W, H);

    // The crown above the vial lights up from front to back as the day fills.
    const top = Fire.top();
    lit += (litTo - lit) * (1 - Math.exp(-5 * dt)); crownKick *= Math.exp(-4 * dt);
    const bob = calm.matches ? 0 : Math.sin(t / 900) * 3;
    // A full-screen scene covers the app, so its own halos stay behind it.
    const covered = app.inert;
    if (!covered) still(crown, top.x, top.y - top.r * .55 + bob - crownKick * 12, top.r * (1.02 + crownKick * .25), 1.27 + root.Gaze.look.y * .16, root.Gaze.look.x * .5, Math.sin(t / 1300) * .03,
      { thick: Math.max(6, top.r * .125), part: litTo >= 1 ? 1 : lit < .004 ? 0 : lit * .98, steps: 44 });

    const landed = [], now = parts;
    parts = [];
    for (const p of now) {
      if (p.kind !== 'ember') Pace.wake(100);
      p.age += dt;
      if (p.age < 0) { parts.push(p); continue; }
      if (p.age >= p.life) { if (p.land) landed.push(p.land); continue; }
      step(p, p.age / p.life, dt);
      parts.push(p);
    }
    const spot = Place.of(haloSpot);
    hero.extra *= Math.exp(-2.2 * dt); hero.spin += (calm.matches ? 0 : .9 + hero.extra) * dt;
    hero.v += ((1 - hero.size) * 260 - hero.v * 11) * dt; hero.size += hero.v * dt;
    if (!covered) still(purse, spot.left + spot.width / 2, spot.top + spot.height / 2, 18 * Math.max(.4, hero.size), 1.05 + Math.sin(hero.spin) * .3, Math.cos(hero.spin) * .6, -.15, { thick: 5, part: 1 });
    landed.forEach((f) => f());

    zoomV += (-zoom * 320 - zoomV * 15) * dt; zoom += zoomV * dt;
    shake *= Math.exp(-8 * dt);
    if (shake > .3 || Math.abs(zoomV) > .05) Pace.wake(100);
    if (shake > .3 || Math.abs(zoom) > .0005 || Math.abs(zoomV) > .005) {
      const s = shake > .3 ? shake : 0;
      const x = rnd(-s, s), y = rnd(-s, s);
      app.style.transform = `translate(${x}px, ${y}px) scale(${1 + zoom})`; Place.move(x, y, 1 + zoom);
      moved = true;
    } else if (moved) { moved = false; app.style.transform = ''; Place.move(0, 0, 1); }
  }

  root.Fx = {
    draw, burst, fly, fireball, rings,
    crown(p) { if (p > litTo) crownKick = 1; litTo = p; },
    // Flames lick up from an element for a while, also when it moves.
    burn(el, ms) {
      if (calm.matches) return;
      const from = performance.now(), timer = setInterval(() => {
        const k = (performance.now() - from) / ms, r = el.getBoundingClientRect();
        if (k >= 1 || !r.width) { clearInterval(timer); return; }
        for (let i = 0; i < 5 * (1 - k) + 1; i++) add({ kind: 'mote', x: rnd(r.left, r.right), y: rnd(r.top + r.height * .4, r.bottom), vx: rnd(-14, 14), vy: rnd(-130, -40), life: rnd(.3, .65), size: rnd(9, 22) * (1 - k * .5) });
        if (Math.random() < .6) add({ kind: 'spark', x: rnd(r.left, r.right), y: r.top, vx: rnd(-70, 70), vy: rnd(-420, -180), life: rnd(.4, .8), size: rnd(1, 2), color: '#ffb54a' });
      }, 30);
    },
    ring(x, y, r, color = '#ffe2a0', width = 14, flat = 1) { add({ kind: 'ring', x, y, size: r, color, width, flat, life: .7 }); },
    rays(x, y, r) { if (!calm.matches) add({ kind: 'rays', x, y, size: r, rz: rnd(0, 1), widths: Array.from({ length: 14 }, () => rnd(.01, .07)), life: .9 }); },
    text(x, y, text, size) { add({ kind: 'text', x: Math.max(60, Math.min(W - 60, x)), y, size, life: 1.2, ...words(text, size) }); },
    charge(x, y, k) {
      if (calm.matches) return;
      const a = rnd(0, TAU), v = 60 + k * 170;
      add({ kind: 'spark', pull: true, x: x + Math.cos(a) * v, y: y + Math.sin(a) * v * .6, vx: -Math.cos(a) * v * 3.4, vy: -Math.sin(a) * v * 2, life: .28, size: 1 + k * 2, color: k > .6 ? '#ffd98a' : '#ff5a1f' });
    },
    heroHit() { hero.v += 9; hero.extra = Math.min(22, hero.extra + 4); },
    mood(d, isClean) { dread = d; clean = isClean; },
    shake(n) { if (!calm.matches) shake = Math.max(shake, n); },
    punch(n) { if (!calm.matches) zoomV += n; },
    freeze(ms) { frozenUntil = performance.now() + ms; },
    flash(strength) {
      if (calm.matches) return;
      document.getElementById('flash').animate([{ opacity: strength }, { opacity: 0 }], { duration: 300, easing: 'ease-out' });
    },
    calm: () => calm.matches,
  };
})(window);
