// Solid stone, made in code: a height map of sandstone with grain, pits and a worn, rounded rim, lit from the top left.
(function (root) {
  const N = 256, lattice = new Float32Array(N * N);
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

  const PAD = 12;
  // The colour of the stone, how much its stains take away, and its shaded side
  const SAND = { face: [222, 178, 136], stain: [34, 42, 44], side: 'rgb(66 33 17 / .93)' };
  const GREY = { face: [170, 168, 168], stain: [38, 37, 36], side: 'rgb(40 39 41 / .93)' };
  // `dir` is the side the thickness shows on: -1 left, 1 right.
  // `rim` scales the worn edge, so small plates keep a calm middle.
  function carve(canvas, w, h, { dir = 1, shift = 0, radius = 12, rim = 1, depth = 9, tone = SAND } = {}) {
    const k = Math.min(1.5, devicePixelRatio || 1), W = Math.round((w + PAD * 2) * k), H = Math.round((h + PAD * 2) * k);
    const hgt = new Float32Array(W * H), edge = new Float32Array(W * H), crack = new Float32Array(W * H), a = w / 2;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = i / k - PAD, y = j / k - PAD, at = j * W + i;
      const qx = Math.abs(x - a) - a + radius, qy = Math.abs(y - h / 2) - h / 2 + radius;
      const d = radius - Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - Math.min(Math.max(qx, qy), 0);
      if (d < -8) { edge[at] = -9; continue; }
      const nx = x + shift, ny = y + shift * .7;
      const e = d - 1 - 3 * smooth(.52, .85, noise(nx * .06, ny * .06)) - 1.3 * noise(nx * .3, ny * .3);
      edge[at] = e;
      // Weather eats at the rim and leaves the middle calm, so the letters stay easy to read.
      const worn = 1 - smooth(4 * rim, 46 * rim, e), pit = smooth(.58, .72, fbm(nx * .1 + ny * .04 + 9, ny * .11 - nx * .05, 3));
      crack[at] = pit * (.25 + worn * .75);
      hgt[at] = fbm(nx * .013, ny * .016, 3) * 11 + fbm(nx * .08, ny * .09, 3) * (.9 + worn * 6.5) + noise(nx * .55, ny * .55) * (.35 + worn * .8) + noise(nx * 1.1, ny * 1.1) * .4
        - pit * (.5 + worn * 3) + 15 * Math.sqrt(rim) * Math.sqrt(smooth(-2, 22 * rim, e));
    }
    const face = document.createElement('canvas'); face.width = W; face.height = H;
    const g = face.getContext('2d'), img = g.createImageData(W, H), px = img.data;
    for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) {
      const at = j * W + i, e = edge[at];
      if (e <= -.5) continue;
      const sx = (hgt[at + 1] - hgt[at - 1]) * .5 * k, sy = (hgt[at + W] - hgt[at - W]) * .5 * k, n = 1 / Math.sqrt(sx * sx + sy * sy + 1);
      const light = Math.max(0, (sx * .46 + sy * .62 + .64) * n), y = j / k, x = i / k;
      const speck = lattice[(j * 181 + i * 67) & 65535], stain = smooth(.36, .70, fbm((x + shift) * .017 + 60, y * .02, 4));
      const v = (.20 + 1.04 * light) * (.95 + speck * .10) * (1 - crack[at] * .30) * (1.06 - .20 * y / h), p = at * 4;
      for (let n = 0; n < 3; n++) px[p + n] = (tone.face[n] - tone.stain[n] * stain) * v;
      px[p + 3] = Math.min(1, e + .5) * 255;
    }
    g.putImageData(img, 0, 0);
    // The side of the slab is the same outline, darker, a few pixels further back.
    const dark = document.createElement('canvas'); dark.width = W; dark.height = H;
    const s = dark.getContext('2d');
    s.drawImage(face, 0, 0); s.globalCompositeOperation = 'source-atop'; s.fillStyle = tone.side; s.fillRect(0, 0, W, H);
    canvas.width = W; canvas.height = H;
    const out = canvas.getContext('2d');
    for (let n = depth; n > 0; n -= .5) out.drawImage(dark, dir * n * k, n * .8 * k);
    out.drawImage(face, 0, 0);
  }
  // Puts a slab behind an element and cuts a new one when its size changes.
  function plate(el, options) {
    const canvas = document.createElement('canvas');
    let timer = 0, cut = '';
    canvas.className = 'stone'; canvas.setAttribute('aria-hidden', 'true'); el.prepend(canvas);
    const go = () => {
      const w = el.offsetWidth, h = el.offsetHeight;
      if (!w || !h || cut === w + 'x' + h) return;
      cut = w + 'x' + h; carve(canvas, w, h, options);
    };
    new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(go, cut ? 140 : 0); }).observe(el);
  }
  root.Stone = { PAD, GREY, carve, plate };
})(window);
