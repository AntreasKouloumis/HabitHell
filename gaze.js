// Where the pointer is, eased. The countdown and the tablets turn toward it.
// With no pointer for a while, the gaze drifts on its own.
(function (root) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const target = { x: 0, y: 0 }, look = { x: 0, y: 0 };
  let seen = -1e9;
  function see(e) {
    target.x = e.clientX / innerWidth * 2 - 1; target.y = 1 - e.clientY / innerHeight * 2;
    seen = performance.now(); Pace.wake(2500);
  }
  addEventListener('pointermove', see, { passive: true });
  addEventListener('pointerdown', see, { passive: true });
  // Where things are on screen, without asking the browser in every frame: that would make it lay out the page each time.
  // #app shakes and zooms, so its movement is added to the places measured once.
  const app = document.getElementById('app'), known = new Map();
  let tx = 0, ty = 0, s = 1, cx = 0, cy = 0;
  const forget = () => known.clear();
  addEventListener('resize', forget);
  const watch = new ResizeObserver(forget);
  root.Place = {
    forget,
    move(x, y, scale) { tx = x; ty = y; s = scale; },
    // Whether #app stands still, without a shake or a zoom.
    still: () => !tx && !ty && s === 1,
    of(el) {
      let p = known.get(el);
      if (!p) {
        if (p === undefined) watch.observe(el);
        if (!known.size) { cx = app.offsetLeft + app.offsetWidth / 2; cy = app.offsetTop + app.offsetHeight / 2; }
        const r = el.getBoundingClientRect(), back = (v, c, t) => c + (v - t - c) / s;
        p = { left: back(r.left, cx, tx), top: back(r.top, cy, ty), width: r.width / s, height: r.height / s };
        known.set(el, p);
      }
      const left = cx + (p.left - cx) * s + tx, top = cy + (p.top - cy) * s + ty, width = p.width * s, height = p.height * s;
      return { left, top, width, height, bottom: top + height };
    },
  };
  root.Gaze = {
    // Both run from -1 to 1; y points up.
    look,
    draw(t, dt) {
      const idle = t - seen > 4000;
      if (idle) { target.x = Math.sin(t / 3100) * .55; target.y = Math.sin(t / 4300) * .4; }
      if (calm.matches) target.x = target.y = 0;
      const ease = 1 - Math.exp(-(idle ? 1.2 : 6) * dt);
      look.x += (target.x - look.x) * ease; look.y += (target.y - look.y) * ease;
    },
  };
})(window);
