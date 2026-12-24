// Light breaks through the cracks of an element, it bursts into shards, they hang in the air and lock back together.
(function (root) {
  const rnd = (a, b) => a + Math.random() * (b - a);
  const PAD = 42, TIME = 3500, BREAK = .37, BACK = .88;

  // Voronoi cells: cut the full rectangle once per neighbour, along the middle between the two points.
  function cells(w, h, across, down) {
    const pts = [];
    for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) pts.push([(i + rnd(.1, .9)) * w / across, (j + rnd(.1, .9)) * h / down]);
    return pts.map((p) => {
      let poly = [[0, 0], [w, 0], [w, h], [0, h]];
      for (const q of pts) {
        if (q === p) continue;
        const nx = q[0] - p[0], ny = q[1] - p[1], c = (q[0] ** 2 + q[1] ** 2 - p[0] ** 2 - p[1] ** 2) / 2, side = ([x, y]) => c - x * nx - y * ny, next = [];
        poly.forEach((a, i) => {
          const b = poly[(i + 1) % poly.length], da = side(a), db = side(b);
          if (da >= 0) next.push(a);
          if (da * db < 0) { const t = da / (da - db); next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
        });
        poly = next;
      }
      return { p, poly };
    });
  }

  // The edges between the cells, running outward from one point. Returns a function that draws them up to `k` (0 to 1).
  function cracks(canvas, polys, W, H, mask) {
    const scale = Math.min(devicePixelRatio || 1, 2), g = canvas.getContext('2d'), seen = new Set(), lines = [];
    canvas.width = W * scale; canvas.height = H * scale;
    const from = [W * rnd(.35, .65), H * rnd(.4, .6)], far = (q) => Math.hypot(q[0] - from[0], q[1] - from[1]);
    for (const poly of polys) poly.forEach((a, i) => {
      let b = poly[(i + 1) % poly.length];
      const id = Math.round(a[0] + b[0]) + ',' + Math.round(a[1] + b[1]);
      if (seen.has(id) || Math.hypot(a[0] - b[0], a[1] - b[1]) < 2) return;
      seen.add(id);
      if (far(a) > far(b)) [a, b] = [b, a];
      const n = Math.max(2, Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) / 9)), pts = [];
      for (let k = 0; k <= n; k++) { const t = k / n, j = k && k < n ? 2 : 0; pts.push([a[0] + (b[0] - a[0]) * t + rnd(-j, j), a[1] + (b[1] - a[1]) * t + rnd(-j, j)]); }
      lines.push({ pts, start: far(a), end: Math.max(far(b), far(a) + 20) });
    });
    const reach = Math.max(...lines.map((l) => l.end));
    return (k, heat) => {
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, canvas.width, canvas.height);
      g.setTransform(scale, 0, 0, scale, 0, 0); g.lineCap = g.lineJoin = 'round';
      const path = new Path2D();
      for (const { pts, start, end } of lines) {
        const t = Math.min(1, (k * reach - start) / (end - start)) * (pts.length - 1);
        if (t <= 0) continue;
        path.moveTo(...pts[0]);
        for (let i = 1; i <= Math.ceil(t); i++) { const f = Math.min(1, t - i + 1), p = pts[i - 1], q = pts[i]; path.lineTo(p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f); }
      }
      for (const [w, color] of [[8 + 34 * heat, `rgb(255 90 10 / ${.10 + .16 * heat})`], [6 + 14 * heat, `rgb(255 130 25 / ${.28 + .22 * heat})`], [4.5, '#3a0d02'], [2.4 + 2.6 * heat, '#ff9a2a'], [1 + 2.2 * heat, '#fffbe0']]) { g.lineWidth = w; g.strokeStyle = color; g.stroke(path); }
      // Only stone can crack, the air around it stays clear.
      g.globalCompositeOperation = 'destination-in'; g.drawImage(mask, PAD - Stone.PAD, PAD - Stone.PAD, W - (PAD - Stone.PAD) * 2, H - (PAD - Stone.PAD) * 2);
    };
  }

  // The whole tablet as one flat picture. Positions come from a copy that is not tilted.
  function picture(el, source) {
    const flat = el.cloneNode(true), k = source.width / (el.offsetWidth + Stone.PAD * 2), out = document.createElement('canvas'), g = out.getContext('2d');
    out.width = source.width; out.height = source.height;
    g.drawImage(source, 0, 0);
    Object.assign(flat.style, { transform: 'none', visibility: 'hidden' }); flat.inert = true;
    el.after(flat);
    const o = flat.getBoundingClientRect(), z = o.width / flat.offsetWidth || 1;
    const at = (r) => ({ x: (r.left - o.left) / z, y: (r.top - o.top) / z, w: r.width / z, h: r.height / z });
    g.setTransform(k, 0, 0, k, Stone.PAD * k, Stone.PAD * k);
    for (const row of flat.querySelectorAll('.row.done')) {
      const b = at(row.getBoundingClientRect()), shade = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      [[.4, .4], [1, 0]].forEach(([p, a]) => shade.addColorStop(p, `rgb(74 28 8 / ${a})`));
      g.save(); g.translate(b.x + b.w / 2, b.y + b.h / 2); g.scale(b.w / 2, b.h / 2);
      g.fillStyle = shade; g.fillRect(-1, -1, 2, 2); g.restore();
    }
    // The same place and size as .ruled::after in style.css
    for (const row of flat.querySelectorAll('.ruled')) {
      const b = at(row.getBoundingClientRect()), css = getComputedStyle(row, '::after'), l = parseFloat(css.left), high = parseFloat(css.height), wide = Math.min(b.w - l - parseFloat(css.right), high * 240 / 21), tall = wide * 21 / 240;
      if (Tablets.rule.complete) g.drawImage(Tablets.rule, b.x + l + (b.w - l - parseFloat(css.right) - wide) / 2, b.y + b.h - high + (high - tall) / 2, wide, tall);
    }
    // The same band as .head::before and .head::after in style.css
    for (const e of flat.querySelectorAll('.head')) {
      const b = at(e.getBoundingClientRect()), band = getComputedStyle(e, '::before'), x = b.x + parseFloat(band.left), w = b.w - parseFloat(band.left) - parseFloat(band.right), gap = parseFloat(getComputedStyle(e).getPropertyValue('--gap')) / 100, y = b.y + b.h * gap, high = b.h * (1 - gap * 2);
      const fill = (x1, y1, stops) => { const c = g.createLinearGradient(x, y, x1, y1); stops.forEach(([p, colour]) => c.addColorStop(p, colour)); g.fillStyle = c; };
      g.filter = e.classList.contains('cleared') ? 'grayscale(1) brightness(1.25)' : 'none';
      const right = el.parentNode.id === 'right', edge = right ? x + w : x, back = right ? 27 : -27;
      g.fillStyle = '#300610'; g.beginPath(); [[edge, y], [edge + back, y + 14.4], [edge + back, y + high + 14.4], [edge, y + high]].forEach(([px, py]) => g.lineTo(px, py)); g.fill();
      fill(x, y + high, [[0, '#a3314a'], [.07, '#861a2c'], [.6, '#641020'], [.94, '#430713'], [1, '#2a040b']]); g.fillRect(x, y, w, high);
      fill(x + w, y, [[0, 'rgb(20 0 5 / .75)'], [.07, 'rgb(20 0 5 / 0)'], [.93, 'rgb(20 0 5 / 0)'], [1, 'rgb(20 0 5 / .75)']]); g.fillRect(x, y, w, high);
      g.filter = 'none';
    }
    const ring = (name, b, size) => g.drawImage(Fx.rings[name], b.x + b.w / 2 - size / 2, b.y + b.h / 2 - size / 2, size, size);
    for (const e of flat.querySelectorAll('.row small')) { const b = at(e.getBoundingClientRect()); ring(e.closest('.done') ? 'halo-on' : 'halo-off', b, b.w * 1.8); }
    for (const e of flat.querySelectorAll('.head small i')) { const b = at(e.getBoundingClientRect()), on = e.classList.contains('on'); g.filter = on ? 'none' : 'brightness(2.6)'; ring(on ? 'pip-on' : 'pip-off', b, b.w * 1.35); g.filter = 'none'; }
    const ink = '#120502', range = document.createRange(), walk = document.createTreeWalker(flat, NodeFilter.SHOW_TEXT);
    for (let node; (node = walk.nextNode());) {
      const css = getComputedStyle(node.parentNode);
      if (css.display === 'none' || node.parentNode.closest('[hidden]')) continue;
      g.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`; g.fontVariantCaps = css.fontVariantCaps; g.letterSpacing = css.letterSpacing === 'normal' ? '0px' : css.letterSpacing;
      for (const word of node.data.matchAll(/\S+/g)) {
        range.setStart(node, word.index); range.setEnd(node, word.index + word[0].length);
        const b = at(range.getBoundingClientRect()), m = g.measureText(word[0]), y = b.y + (b.h + m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
        const title = node.parentNode.closest('.head');
        g.fillStyle = title ? 'rgb(20 0 4 / .8)' : 'rgb(255 236 205 / .55)'; g.fillText(word[0], b.x, y + 1.3);
        g.fillStyle = title ? css.color : ink; g.fillText(word[0], b.x, y);
        if (node.parentNode.closest('.done u')) { g.fillStyle = '#3d0f02'; g.fillRect(b.x - 3, b.y + b.h * .55, b.w + 6, 2.5); }
      }
    }
    flat.remove();
    return out;
  }

  // Returns the shards and the cracks. They follow the slab as long as the caller copies its transform to them.
  function shatter(el, { onbreak, onback, ondone }) {
    const w = el.offsetWidth, h = el.offsetHeight, box = document.createElement('div');
    box.className = 'debris'; box.inert = true; box.setAttribute('aria-hidden', 'true');
    Object.assign(box.style, { left: el.offsetLeft + 'px', top: el.offsetTop + 'px', width: w + 'px', height: h + 'px', transform: el.style.transform, transformOrigin: getComputedStyle(el).transformOrigin });
    const W = w + PAD * 2, H = h + PAD * 2, source = el.querySelector('canvas'), face = picture(el, source), k = source.width / (w + Stone.PAD * 2);
    const all = cells(W, H, w < 220 ? 3 : 4, 5);
    for (const { p, poly } of all) {
      // One small picture per shard: the molten broken side, and the face of the tablet on top of it.
      const xs = poly.map((q) => q[0]), ys = poly.map((q) => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), sw = Math.max(...xs) - x0 + 5, sh = Math.max(...ys) - y0 + 6;
      const shard = document.createElement('canvas'), g = shard.getContext('2d'), off = PAD - Stone.PAD;
      shard.width = Math.ceil(sw * k); shard.height = Math.ceil(sh * k); shard.className = 'shard';
      Object.assign(shard.style, { left: x0 - PAD + 'px', top: y0 - PAD + 'px', width: shard.width / k + 'px', height: shard.height / k + 'px', transformOrigin: `${p[0] - x0}px ${p[1] - y0}px` });
      const piece = (dx, dy, image) => {
        g.save(); g.setTransform(k, 0, 0, k, dx * k, dy * k);
        g.beginPath(); poly.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x - x0, y - y0)); g.clip();
        g.drawImage(image, off - x0, off - y0, W - off * 2, H - off * 2); g.restore();
      };
      piece(3, 4, source);
      const molten = g.createLinearGradient(0, 0, shard.width * .4, shard.height);
      [[0, '#ffc65a'], [.55, '#e8560f'], [1, '#7a2606']].forEach(([p, c]) => molten.addColorStop(p, c));
      g.globalCompositeOperation = 'source-atop'; g.fillStyle = molten; g.fillRect(0, 0, shard.width, shard.height); g.globalCompositeOperation = 'source-over';
      piece(0, 0, face);
      box.append(shard);
      const dx = (p[0] - W / 2) / W, dy = (p[1] - H / 2) / H, far = rnd(150, 330), x = dx * far * 2 + rnd(-40, 40), y = dy * far * 1.5 + rnd(-60, 30), z = rnd(20, 320);
      const spin = [rnd(-1, 1), rnd(-1, 1), rnd(-.6, .6)], turn = rnd(50, 170);
      const at = (k, a) => `translate3d(${x * k}px, ${y * k + 40 * Math.max(0, k - 1)}px, ${z * k}px) rotate3d(${spin}, ${turn * a}deg)`;
      shard.animate([
        { transform: 'scale(.95)' }, { transform: 'scale(.95)', offset: BREAK, easing: 'cubic-bezier(.08,.8,.3,1)' },
        { transform: at(1, 1), offset: .58, easing: 'linear' },
        { transform: at(1.12, 1.3), offset: .69, easing: 'cubic-bezier(.7,0,.9,.5)' },
        { transform: 'none', offset: BACK }, { transform: 'none' },
      ], { duration: TIME, fill: 'both' });
    }
    const glow = document.createElement('canvas'), draw = cracks(glow, all.map((c) => c.poly), W, H, source);
    const over = box.cloneNode();
    glow.className = 'cracks'; Object.assign(glow.style, { left: -PAD + 'px', top: -PAD + 'px', width: W + 'px', height: H + 'px' });
    // The shards wait behind the tablet, already painted. Nothing inside them moves, so they fly without being painted again.
    over.append(glow); el.before(box); el.after(over);
    // The cracks race out in jumps, then the light behind them swells until the stone gives way.
    const from = performance.now(), jumps = [0, .16, .38, .62, 1];
    (function grow() {
      const t = Math.min(1, (performance.now() - from) / (TIME * BREAK)), at = Math.min(3.999, t / .8 * 4), n = Math.floor(at), f = Math.min(1, (at - n) * 2.6);
      draw(jumps[n] + (jumps[n + 1] - jumps[n]) * f, Math.max(0, t - .35) / .65);
      if (t < 1) requestAnimationFrame(grow);
    })();
    setTimeout(() => { el.style.visibility = 'hidden'; glow.style.display = 'none'; onbreak(); }, TIME * BREAK);
    setTimeout(() => {
      el.style.visibility = ''; glow.style.display = ''; box.remove(); onback();
      glow.animate([{ opacity: 1 }, { opacity: 0 }], { duration: TIME * (1 - BACK), fill: 'both' });
    }, TIME * BACK);
    setTimeout(() => { over.remove(); ondone(); }, TIME);
    return [box, over];
  }
  root.Shatter = { TIME, BREAK, BACK, shatter };
})(window);
