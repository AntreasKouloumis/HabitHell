// Solid stone, made in code: a height map of sandstone with grain, pits and a worn rim with chunks knocked out of it, lit from the top left.
// Its side is rock too: broken facets that catch the light at the front edge and fade into the dark behind.
// Cutting takes a moment, so it happens on another thread, and every finished slab is kept for the next start.
(function (root) {
  // Runs in the worker as well, so it uses nothing from outside itself.
  function quarry() {
    const N = 256, PAD = 22, RIM = [255, 238, 204], FIRE = [255, 84, 26], lattice = new Float32Array(N * N);
    let seed = 7;
    for (let i = 0; i < lattice.length; i++) { seed = (seed * 16807) % 2147483647; lattice[i] = seed / 2147483647; }
    function noise(x, y) {
      const xi = Math.floor(x), yi = Math.floor(y);
      let fx = x - xi, fy = y - yi;
      fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      const a = xi & 255, b = (xi + 1) & 255, c = (yi & 255) * N, d = ((yi + 1) & 255) * N;
      const top = lattice[c + a] + (lattice[c + b] - lattice[c + a]) * fx, low = lattice[d + a] + (lattice[d + b] - lattice[d + a]) * fx;
      return top + (low - top) * fy;
    }
    function fbm(x, y, n) { let v = 0, a = .5; for (let i = 0; i < n; i++) { v += a * noise(x, y); x = x * 2.03 + 11.7; y = y * 2.03 + 5.3; a *= .5; } return v; }
    const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    // The face of a slab as pixels. `rim` scales the worn edge, so small plates keep a calm middle.
    return function face(w, h, k, { shift = 0, radius = 12, rim = 1, tone, dir = 1, depth = 19 }) {
      const W = Math.round((w + PAD * 2) * k), H = Math.round((h + PAD * 2) * k), a = w / 2;
      const hgt = new Float32Array(W * H), edge = new Float32Array(W * H), crack = new Float32Array(W * H), px = new Uint8ClampedArray(W * H * 4);
      // Chunks knocked out of the rim: `bite` is how deep a point lies inside one, `gone` is where the outline itself is broken.
      const bite = new Float32Array(W * H), gone = new Float32Array(W * H).fill(99), size = Math.sqrt(rim);
      let dice = Math.round(shift) % 9973 + 17;
      const roll = () => (dice = dice * 16807 % 2147483647) / 2147483647;
      for (let i = 0; i < 5; i++) roll();
      for (let t = roll() * 30; t < 2 * (w + h); t += (26 + roll() * 62) * size) {
        const [cx, cy] = t < w ? [t, 0] : t < w + h ? [w, t - w] : t < 2 * w + h ? [2 * w + h - t, h] : [0, 2 * (w + h) - t];
        // Only the top has room for big ones, everywhere else the words come close to the rim.
        const r = (7 + roll() ** 2 * (t < w ? 24 : 9)) * size, turn = roll() * 3, c = Math.cos(turn), s = Math.sin(turn);
        const i0 = Math.max(0, Math.floor((cx - r * 1.5 + PAD) * k)), i1 = Math.min(W, Math.ceil((cx + r * 1.5 + PAD) * k)), j0 = Math.max(0, Math.floor((cy - r * 1.5 + PAD) * k)), j1 = Math.min(H, Math.ceil((cy + r * 1.5 + PAD) * k));
        for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
          const x = i / k - PAD - cx, y = j / k - PAD - cy, u = Math.abs(x * c + y * s), v = Math.abs(y * c - x * s), at = j * W + i;
          const far = Math.max(u * .82, v, (u + v) * .74) + (noise(i / k * .16 + t, j / k * .16) - .5) * r * .45;
          if (r - far > bite[at]) bite[at] = r - far;
          if (far - r * .42 < gone[at]) gone[at] = far - r * .42;
        }
      }
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const x = i / k - PAD, y = j / k - PAD, at = j * W + i;
        const qx = Math.abs(x - a) - a + radius, qy = Math.abs(y - h / 2) - h / 2 + radius;
        const d = radius - Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - Math.min(Math.max(qx, qy), 0);
        if (d < -8) { edge[at] = -9; continue; }
        const nx = x + shift, ny = y + shift * .7;
        const e = Math.min(gone[at], d - 1 - 3 * smooth(.52, .85, noise(nx * .06, ny * .06)) - 1.3 * noise(nx * .3, ny * .3));
        edge[at] = e;
        // Weather eats at the rim and leaves the middle calm, so the letters stay easy to read.
        const worn = 1 - smooth(4 * rim, 46 * rim, e), pit = smooth(.58, .72, fbm(nx * .1 + ny * .04 + 9, ny * .11 - nx * .05, 3));
        crack[at] = pit * (.25 + worn * .75);
        hgt[at] = fbm(nx * .013, ny * .016, 3) * 11 + fbm(nx * .08, ny * .09, 3) * (.9 + worn * 6.5) + noise(nx * .55, ny * .55) * (.35 + worn * .8) + noise(nx * 1.1, ny * 1.1) * .4
          - pit * (.5 + worn * 3) + 15 * Math.sqrt(rim) * Math.sqrt(smooth(-2, 22 * rim, e)) - Math.min(11 * size, bite[at] * 1.15);
      }
      for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
        const at = j * W + i, e = edge[at];
        if (e <= -.5) continue;
        const sx = (hgt[at + 1] - hgt[at - 1]) * .5 * k, sy = (hgt[at + W] - hgt[at - W]) * .5 * k, n = 1 / Math.sqrt(sx * sx + sy * sy + 1);
        const light = Math.max(0, (sx * .46 + sy * .62 + .64) * n), y = j / k, x = i / k;
        const speck = lattice[(j * 181 + i * 67) & 65535], stain = smooth(.36, .70, fbm((x + shift) * .017 + 60, y * .02, 4));
        const v = (.20 + 1.04 * light) * (.95 + speck * .10) * (1 - crack[at] * .30) * (1.06 - .20 * y / h) * (1 + .12 * Math.min(1, bite[at] * .5)), p = at * 4;
        // A rim light from above: a thin bright line where the outline faces up, and a soft fall-off below it.
        const m = Math.round(2 * k), rise = j > m && j < H - m && e < 16 ? (Math.max(-3, edge[at + m * W]) - Math.max(-3, edge[at - m * W])) / 4 : 0;
        const up = smooth(.25, .8, rise) * (1 - smooth(h * .12, h * .2, y - PAD)), glow = up * ((1 - smooth(.6, 3, e)) * .85 + (1 - smooth(1, 15, e)) * .3 * light);
        for (let c = 0; c < 3; c++) { const base = (tone.face[c] - tone.stain[c] * stain) * v; px[p + c] = base + (RIM[c] - base) * Math.min(1, glow); }
        px[p + 3] = Math.min(1, e + .5) * 255;
      }
      // The side. Every point behind the outline looks for the place on it that it was pushed back from.
      // Its relief is broad broken facets with a little grain, lit like the face but from further away.
      const rough = (x, y) => Math.abs(noise(x * .075, y * .06) - .5) * 15 + Math.abs(noise(x * .19 + 30, y * .15) - .5) * 5 + noise(x * .6, y * .6) * .9;
      const solid = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? -9 : edge[j * W + i]);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const p = (j * W + i) * 4, cover = px[p + 3] / 255;
        if (cover === 1) continue;
        let n = 0, on = -9;
        for (; n <= depth; n += .5) { on = solid(Math.round(i - dir * n * k), Math.round(j - n * .8 * k)); if (on > -.5) break; }
        if (on <= -.5) continue;
        // The next steps are further inside, so only the very end of the wall is soft.
        for (let q = n + .5; q <= Math.min(depth, n + 2); q += .5) on = Math.max(on, solid(Math.round(i - dir * q * k), Math.round(j - q * .8 * k)));
        const x = i / k - PAD, y = j / k - PAD, tx = x + shift + 300, ty = y + shift * .7;
        // The outer wall or the underside, whichever outline is nearer
        const below = smooth(-5, 5, (dir > 0 ? w - x + n : x + n) - (h - y + n * .8)), away = n / depth;
        const sx = rough(tx + .8, ty) - rough(tx - .8, ty), sy = rough(tx, ty + .8) - rough(tx, ty - .8), relief = Math.max(-.55, Math.min(.7, sx * .22 * -dir + sy * .3));
        const lip = (1 - smooth(0, 2.4, n)) * .13, dim = (.36 - .15 * below) * (1 - .62 * away ** 1.4) * (1 - .25 * smooth(1.5, 4, n) * (1 - smooth(4, 8, n)));
        const v = (dim * (1 + relief) + lip) * (.95 + lattice[(j * 181 + i * 67) & 65535] * .1);
        // The flames below throw a little red on the underside.
        const fire = below * .08 * (1 + relief) * smooth(h * .7, h, y), ragged = depth * (.86 + .14 * noise(tx * .12, ty * .12));
        const wall = Math.min(1, on + .5) * Math.max(0, Math.min(1, ragged - n + .5)), alpha = cover + wall * (1 - cover);
        if (!alpha) continue;
        for (let c = 0; c < 3; c++) px[p + c] = (px[p + c] * cover + (tone.face[c] * [1, .89, .79][c] * v + FIRE[c] * fire) * wall * (1 - cover)) / alpha;
        px[p + 3] = alpha * 255;
      }
      return { W, H, px };
    };
  }

  const PAD = 22, VERSION = 'real6';
  // The colour of the stone, and how much its stains take away
  const SAND = { face: [222, 178, 136], stain: [34, 42, 44] };
  const GREY = { face: [170, 168, 168], stain: [38, 37, 36] };

  // The worker finds a slab it cut before, or cuts it now and keeps it.
  function work() {
    const face = quarry(), kept = new Promise((ok) => {
      try {
        const ask = indexedDB.open('habithell.stone', 1);
        ask.onupgradeneeded = () => ask.result.createObjectStore('slabs');
        ask.onsuccess = () => ok(ask.result); ask.onerror = () => ok(null);
      } catch { ok(null); }
    });
    onmessage = async ({ data: { id, key, args } }) => {
      const db = await kept, slabs = (mode) => db.transaction('slabs', mode).objectStore('slabs');
      let cut = db && await new Promise((ok) => { const ask = slabs('readonly').get(key); ask.onsuccess = () => ok(ask.result); ask.onerror = () => ok(null); });
      if (!cut) {
        cut = face(...args);
        if (db) {
          // Stored before the pixels are handed over below, because after that they are gone from here
          const all = slabs('readwrite'), names = all.getAllKeys();
          all.put(cut, key);
          // Old sizes and versions pile up otherwise
          names.onsuccess = () => { if (names.result.length > 11) for (const old of names.result) if (old !== key) all.delete(old); };
        }
      }
      postMessage({ id, cut }, [cut.px.buffer]);
    };
  }
  let worker = null, local = null, last = 0;
  const waiting = new Map();
  try {
    worker = new Worker(URL.createObjectURL(new Blob([`const quarry = ${quarry}; (${work})();`], { type: 'text/javascript' })));
    worker.onmessage = ({ data }) => { const job = waiting.get(data.id); waiting.delete(data.id); job?.done(data.cut); };
    worker.onerror = () => { worker = null; for (const job of waiting.values()) job.done(here(job.args)); waiting.clear(); };
  } catch { /* cut on this thread instead */ }
  const here = (args) => (local = local || quarry())(...args);
  function face(args) {
    if (!worker) return Promise.resolve(here(args));
    return new Promise((done) => { waiting.set(++last, { args, done }); worker.postMessage({ id: last, key: VERSION + JSON.stringify(args), args }); });
  }

  // `dir` is the side the thickness shows on: -1 left, 1 right. `depth` is how far it goes back, at most PAD.
  // `shadow` is a part of the picture, because a CSS filter would be worked out again in every frame.
  async function carve(canvas, w, h, { tone = SAND, shadow = 0, ...rest } = {}) {
    const k = Math.min(1.5, devicePixelRatio || 1), job = (canvas.job = {});
    const { W, H, px } = await face([w, h, k, { ...rest, tone }]);
    if (canvas.job !== job) return;
    const make = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
    const slab = shadow ? make() : canvas;
    slab.width = W; slab.height = H;
    slab.getContext('2d').putImageData(new ImageData(px, W, H), 0, 0);
    if (!shadow) return;
    const more = Math.round(shadow * k);
    canvas.width = W + more * 2; canvas.height = H + more * 2;
    const g = canvas.getContext('2d');
    g.filter = `drop-shadow(0 ${12 * k}px ${18 * k}px rgb(0 0 0 / .6))`;
    g.drawImage(slab, more, more);
    const edge = PAD + more / k;
    Object.assign(canvas.style, { left: -edge + 'px', top: -edge + 'px', width: canvas.width / k + 'px', height: canvas.height / k + 'px' });
  }
  // Puts a slab behind an element and cuts a new one when its size changes.
  function plate(el, options) {
    const canvas = document.createElement('canvas');
    let timer = 0, cut = '';
    el.classList.add('uncut');
    canvas.className = 'stone'; canvas.setAttribute('aria-hidden', 'true'); el.prepend(canvas);
    const go = () => {
      const w = el.offsetWidth, h = el.offsetHeight;
      if (!w || !h || cut === w + 'x' + h) return;
      cut = w + 'x' + h; carve(canvas, w, h, options).then(() => el.classList.remove('uncut'));
    };
    new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(go, cut ? 140 : 0); }).observe(el);
  }
  root.Stone = { PAD, GREY, carve, plate };
})(window);
