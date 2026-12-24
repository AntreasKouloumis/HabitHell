// Solid stone, made in code: a height map of pale limestone with soft brush ridges, pits and a worn rim, lit from the top right.
// Its side is rock too: the same stone in shade, in broad strokes that catch the light at the front edge and fade into the dark behind.
// Cutting takes a moment, so it happens on another thread, and every finished slab is kept for the next start.
(function (root) {
  // Runs in the worker as well, so it uses nothing from outside itself.
  function quarry() {
    const N = 256, PAD = 40, DROP = .54, RIM = [255, 238, 204], FIRE = [255, 84, 26], lattice = new Float32Array(N * N);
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
    // One dab of a broad brush: the nearest of a scatter of cells, each with its own direction, bristles and tone.
    const dabs = [0, 0];
    function dab(x, y, size) {
      const gx = Math.floor(x / size), gy = Math.floor(y / size);
      let best = 1e9, next = 1e9, ridge = 0, tint = 0;
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
        const at = (((gy + b) & 255) * N + ((gx + a) & 255)), q = lattice[at], o = lattice[(at + 7919) & 65535], z = lattice[(at + 30011) & 65535];
        const dx = x - (gx + a + q) * size, dy = y - (gy + b + o) * size, turn = -.5 + (z - .5) * 1.7, c = Math.cos(turn), sn = Math.sin(turn);
        const u = dx * c + dy * sn, v = dy * c - dx * sn, far = u * u * .35 + v * v * 1.7 + (noise(x * .13, y * .13) - .5) * size * size * 1.1;
        if (far < best) { next = best; best = far; ridge = noise(u * .035 + q * 90, v * .62 + o * 90) + v / size * .5; tint = z; } else if (far < next) next = far;
      }
      const seam = smooth(0, size * size * .5, next - best);
      dabs[0] = ridge * seam; dabs[1] = (tint - .5) * seam;
      return dabs;
    }
    // The face of a slab as pixels. `rim` scales the worn edge, so small plates keep a calm middle.
    return function face(w, h, k, { shift = 0, radius = 24, rim = 1, tone, dir = 1, depth = 27, arch = 0, inner = [0, 0], outer = [0, 0] }) {
      const W = Math.round((w + PAD * 2) * k), H = Math.round((h + PAD * 2) * k), a = w / 2;
      const hgt = new Float32Array(W * H), edge = new Float32Array(W * H), crack = new Float32Array(W * H), hue = new Float32Array(W * H), rock = new Float32Array(W * H), px = new Uint8ClampedArray(W * H * 4);
      // `arch` is how much lower the top is at its corners than in its middle.
      const crown = (x) => arch * ((x - a) / a) ** 2;
      // `inner` and `outer` are how far that side stands in at the top, and how far it stands out at the bottom.
      const lean = (y, [top, foot]) => top - (top + foot) * y / h;
      // Raw rock runs along the bottom and the outer side only. `band` is how wide it is.
      const slim = w < 260, band = slim ? 8 : 11;
      // The two outer lower corners are rounder than the others.
      const foot = slim ? 46 : 40;
      // Broken rock: facets that meet in sharp ridges, in two sizes, with grain on top.
      const crag = (px, py) => { const x = px * .82 + py * .57, y = py * .82 - px * .57, q = noise(x * .02 + 7, y * .02) * 22; return (1 - Math.abs(noise(x * .034 + q * .03, y * .03) * 2 - 1)) * 9 + (1 - Math.abs(noise(x * .085 + 20, y * .075 + q * .05) * 2 - 1)) * 2.5 + fbm(x * .16, y * .16, 3) * 2.6 + noise(x * .8, y * .8) * .4; };
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const x = i / k - PAD, y = j / k - PAD, at = j * W + i;
        const past = (x - a) * dir > 0, tight = lean(y, past ? outer : inner), yy = y < h / 2 ? Math.min(h / 2, y - crown(x)) : y, bend = y > h / 2 && past ? foot : radius, qx = Math.abs(x - a) - a + tight + bend, qy = Math.abs(yy - h / 2) - h / 2 + bend;
        const d = bend - Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - Math.min(Math.max(qx, qy), 0);
        if (d < -11) { edge[at] = -9; continue; }
        const nx = x + shift, ny = y + shift * .7;
        // `wild` is 1 next to the bottom and the outer side, 0 next to the top and the thermometer.
        const ox = nx * .82 + ny * .57, oy = ny * .82 - nx * .57, far = (dir > 0 ? w - x : x) - lean(y, outer), near = Math.min(far, h - y), wild = smooth(-6, 20, Math.min(dir > 0 ? x : w - x, y) - near);
        const calm = d - 1 - 1.4 * rim * smooth(.3, .8, noise(nx * .021 + 40, ny * .021)) - .6 * smooth(.52, .85, noise(nx * .06, ny * .06)) - .7 * noise(nx * .3, ny * .3);
        // The bottom edge is much more even than the outer one.
        const loose = .3 + .7 * smooth(-14, 14, h - y - far);
        const torn = d + 1 - loose * (4.5 * smooth(.2, .85, noise(ox * .026 + 40, oy * .026)) + 2.6 * noise(ox * .07, oy * .07) + 1.2 * noise(ox * .16, oy * .16)) - .8 * noise(nx * .3, ny * .3);
        const e = calm + (torn - calm) * wild, raw = rock[at] = wild * (1 - smooth(-11, 9, Math.min(near, d) - band - loose * ((noise(ox * .045 + 80, oy * .045) - .5) * 20 + (noise(ox * .14 + 50, oy * .14) - .5) * 9)));
        edge[at] = e;
        // Weather eats at the rim and leaves the middle calm, so the letters stay easy to read.
        const worn = 1 - smooth(2 * rim, 24 * rim, e), pit = smooth(.58, .72, fbm(nx * .1 + ny * .04 + 9, ny * .11 - nx * .05, 3));
        crack[at] = pit * (.06 + worn * .42);
        const [ridge, tint] = dab(nx, ny, 48); hue[at] = tint;
        hgt[at] = fbm(nx * .013, ny * .016, 3) * 11 + fbm(nx * .07, ny * .08, 3) * (.35 + worn * 2.4) + ridge * (.1 + worn * .6) + noise(nx * .55, ny * .55) * (.08 + worn * .13)
          - pit * (.05 + worn * .75) + 17 * Math.sqrt(rim) * Math.sqrt(smooth(-2, 26 * rim, e)) + raw * (crag(nx, ny) - 6.5);
      }
      for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
        const at = j * W + i, e = edge[at];
        if (e <= -.5) continue;
        const sx = (hgt[at + 1] - hgt[at - 1]) * .5 * k, sy = (hgt[at + W] - hgt[at - W]) * .5 * k, n = 1 / Math.sqrt(sx * sx + sy * sy + 1);
        const light = Math.max(0, (-sx * .5 + sy * .55 + .66) * n), y = j / k, x = i / k;
        const speck = lattice[(j * 181 + i * 67) & 65535], stain = Math.min(1, smooth(.44, .74, fbm((x + shift) * .014 + 60, y * .017, 4)) * .55 + Math.max(0, hue[at]) * .1);
        const v = (.26 + .98 * light) * (.985 + speck * .03) * (1 + hue[at] * .06) * (1 - crack[at] * .30) * (1.04 - .13 * y / h + .07 * (x / w - .5)), p = at * 4;
        // A rim light from above and from the thermometer: a bright line where the outline faces up or inward, and a soft fall-off behind it.
        const m = Math.round(2 * k), rise = j > m && j < H - m && e < 16 ? (Math.max(-3, edge[at + m * W]) - Math.max(-3, edge[at - m * W])) / 4 : 0;
        const turn = i > m && i < W - m && e < 16 ? (Math.max(-3, edge[at + dir * m]) - Math.max(-3, edge[at - dir * m])) / 4 : 0;
        const up = smooth(.25, .8, rise) * (1 - smooth(h * .12, h * .2, y - PAD)), inward = smooth(.25, .8, turn) * smooth(w * .3, w * .1, dir > 0 ? x - PAD : w - x + PAD);
        const glow = Math.max(up, inward) * ((1 - smooth(1.2, 4, e)) * .95 + (1 - smooth(1, 20, e)) * .42);
        const rust = rock[at] * smooth(.5, .72, fbm((x + shift) * .022 + 11, y * .024 + 90, 4)) * .7;
        for (let c = 0; c < 3; c++) { const own = tone.face[c] + (tone.rock[c] - tone.face[c]) * rock[at] - tone.stain[c] * stain, base = (own + (tone.rust[c] - own) * rust) * v ** [.88, 1, 1.14][c]; px[p + c] = base + (RIM[c] - base) * Math.min(1, glow); }
        px[p + 3] = Math.min(1, e + .5) * 255;
      }
      // The side, wider than it is low: `DROP` is how far it goes down for every step outward. Every point behind the outline looks for the place on it that it was pushed back from.
      // Its relief is broad strokes with a little grain, lit like the face but from further away.
      const rough = (px, py) => { const x = px * .8 + py * .6, y = py * .8 - px * .6; return noise(x * .06, y * .06) * 9 + noise(x * .17 + 30, y * .15) * 4 + noise(x * .5, y * .5) * .9; };
      const solid = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? -9 : edge[j * W + i]);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const p = (j * W + i) * 4, cover = px[p + 3] / 255;
        if (cover === 1) continue;
        let n = 0, on = -9;
        for (; n <= depth; n += .5) { on = solid(Math.round(i - dir * n * k), Math.round(j - n * DROP * k)); if (on > -.5) break; }
        if (on <= -.5) continue;
        // The next steps are further inside, so only the very end of the wall is soft.
        for (let q = n + .5; q <= Math.min(depth, n + 2); q += .5) on = Math.max(on, solid(Math.round(i - dir * q * k), Math.round(j - q * DROP * k)));
        const x = i / k - PAD, y = j / k - PAD, tx = x + shift + 300, ty = y + shift * .7;
        // The outer wall or the underside, whichever outline is nearer
        const below = smooth(-5, 5, (dir > 0 ? w - x : x) - lean(y, outer) + n - (h - y + n * DROP)), away = n / depth;
        const sx = rough(tx + .8, ty) - rough(tx - .8, ty), sy = rough(tx, ty + .8) - rough(tx, ty - .8), relief = Math.max(-.55, Math.min(.7, sx * .16 * -dir + sy * .22));
        const lip = (1 - smooth(0, 2.2, n)) * .34 * smooth(.35, .65, noise(tx * .09, ty * .09)), dim = (.52 - .15 * below) * (1 - .5 * away ** 1.4) * (1 - .25 * smooth(1.5, 4, n) * (1 - smooth(4, 8, n)));
        const v = (dim * (1 + relief) + lip) * (.95 + lattice[(j * 181 + i * 67) & 65535] * .1);
        // The flames below throw a little red on the underside.
        const fire = below * .08 * (1 + relief) * smooth(h * .7, h, y), ragged = depth * (1 - (1 - .65 * below) * (.16 - .1 * noise(tx * .06 + ty * .04, ty * .06 - tx * .04) - .06 * noise(tx * .15, ty * .15)));
        const wall = Math.min(1, on + .5) * Math.max(0, Math.min(1, ragged - n + .5)), alpha = cover + wall * (1 - cover);
        if (!alpha) continue;
        for (let c = 0; c < 3; c++) px[p + c] = (px[p + c] * cover + (tone.side[c] * v + FIRE[c] * fire) * wall * (1 - cover)) / alpha;
        px[p + 3] = alpha * 255;
      }
      return { W, H, px };
    };
  }

  const PAD = 40, VERSION = 'arch14';
  // The colour of the stone, and how much its stains take away
  // `rock` and `rust` colour the raw edges, `side` the thickness.
  const SAND = { face: [238, 221, 194], stain: [44, 52, 58], rock: [172, 142, 106], side: [178, 118, 62], rust: [164, 94, 46] };
  // The left tablet stands in cooler light than the right one.
  const COOL = { face: [218, 211, 198], stain: [44, 45, 44], rock: [156, 141, 120], side: [162, 114, 68], rust: [150, 94, 56] };
  const GREY = { face: [170, 168, 168], stain: [38, 37, 36], rock: [150, 148, 148], side: [170, 160, 150], rust: [150, 130, 115] };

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
  root.Stone = { PAD, SAND, COOL, GREY, carve, plate };
})(window);
