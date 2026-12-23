// A small QR encoder for the pairing code: byte mode, error correction level L, versions 1 to 6. The same one as in LaunchWick.
(function (root) {
  const DATA = [19, 34, 55, 80, 108, 136], EC = [7, 10, 15, 20, 26, 18], BLOCKS = [1, 1, 1, 1, 1, 2];

  function reedSolomon(data, n) {
    const exp = [], log = [];
    for (let i = 0, x = 1; i < 255; i++) { exp[i] = exp[i + 255] = x; log[x] = i; x <<= 1; if (x > 255) x ^= 0x11D; }
    let gen = [1];
    for (let i = 0; i < n; i++) {
      const next = Array(gen.length + 1).fill(0);
      gen.forEach((g, j) => { next[j] ^= g; if (g) next[j + 1] ^= exp[log[g] + i]; });
      gen = next;
    }
    const r = Array(n).fill(0);
    for (const d of data) {
      const factor = d ^ r.shift();
      r.push(0);
      if (factor) for (let j = 0; j < n; j++) r[j] ^= exp[log[gen[j + 1]] + log[factor]];
    }
    return r;
  }

  // Rows of true and false, or null when the text is too long.
  function encode(text) {
    const bytes = [...new TextEncoder().encode(text)], v = DATA.findIndex((n) => 4 + 8 + bytes.length * 8 <= n * 8);
    if (v < 0) return null;
    const bits = [], put = (value, n) => { for (let i = n - 1; i >= 0; i--) bits.push(value >> i & 1); };
    put(4, 4); put(bytes.length, 8); bytes.forEach((b) => put(b, 8));
    put(0, Math.min(4, DATA[v] * 8 - bits.length));
    while (bits.length % 8) bits.push(0);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (let k = 0; data.length < DATA[v]; k++) data.push(k % 2 ? 0x11 : 0xEC);

    const per = DATA[v] / BLOCKS[v], parts = Array.from({ length: BLOCKS[v] }, (_, i) => data.slice(i * per, (i + 1) * per));
    const checks = parts.map((d) => reedSolomon(d, EC[v])), all = [];
    for (let i = 0; i < per; i++) parts.forEach((d) => all.push(d[i]));
    for (let i = 0; i < EC[v]; i++) checks.forEach((d) => all.push(d[i]));

    const size = 21 + 4 * v, m = Array.from({ length: size }, () => Array(size).fill(false)), fixed = m.map((r) => r.slice());
    const set = (r, c, on) => { m[r][c] = !!on; fixed[r][c] = true; };
    for (const [y, x] of [[0, 0], [0, size - 7], [size - 7, 0]]) {
      for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
        if (y + r < 0 || x + c < 0 || y + r >= size || x + c >= size) continue;
        const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
        set(y + r, x + c, ring === 3 || ring <= 1);
      }
    }
    for (let i = 8; i < size - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    if (v) for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) set(size - 7 + r, size - 7 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
    set(size - 8, 8, true);
    // The format areas are reserved now and written last.
    for (let i = 0; i < 9; i++) { if (!fixed[8][i]) set(8, i, false); if (!fixed[i][8]) set(i, 8, false); }
    for (let i = 0; i < 8; i++) { set(8, size - 1 - i, false); if (!fixed[size - 1 - i][8]) set(size - 1 - i, 8, false); }

    let bit = 0, up = true;
    for (let col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let k = 0; k < size; k++) {
        const r = up ? size - 1 - k : k;
        for (const c of [col, col - 1]) {
          if (fixed[r][c]) continue;
          const on = bit < all.length * 8 && (all[bit >> 3] >> (7 - bit % 8) & 1) === 1;
          bit++;
          m[r][c] = on !== ((r + c) % 2 === 0);
        }
      }
      up = !up;
    }

    // Format: level L, mask 0.
    let rem = 1 << 13;
    for (let i = 14; i >= 10; i--) if (rem >> i & 1) rem ^= 0x537 << (i - 10);
    const f = (1 << 13 | rem) ^ 0x5412, fb = (i) => (f >> i & 1) === 1;
    for (let i = 0; i <= 5; i++) m[8][i] = fb(14 - i);
    m[8][7] = fb(8); m[8][8] = fb(7); m[7][8] = fb(6);
    for (let i = 9; i <= 14; i++) m[14 - i][8] = fb(14 - i);
    for (let i = 0; i <= 7; i++) m[size - 1 - i][8] = fb(14 - i);
    for (let i = 8; i <= 14; i++) m[8][size - 15 + i] = fb(14 - i);
    return m;
  }

  // Whole pixels per square, with the quiet zone around it, so a camera sees sharp edges.
  function draw(canvas, text) {
    const m = encode(text), n = m.length + 8, px = 12, g = canvas.getContext('2d');
    canvas.width = canvas.height = n * px;
    g.fillStyle = '#fff'; g.fillRect(0, 0, n * px, n * px);
    g.fillStyle = '#000';
    m.forEach((row, r) => row.forEach((on, c) => { if (on) g.fillRect((c + 4) * px, (r + 4) * px, px, px); }));
  }
  root.Qr = { encode, draw };
})(globalThis);
