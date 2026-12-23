// Where the pointer is, eased. The countdown and the tablets turn toward it.
// With no pointer for a while, the gaze drifts on its own.
(function (root) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const target = { x: 0, y: 0 }, look = { x: 0, y: 0 };
  let seen = -1e9;
  function see(e) {
    target.x = e.clientX / innerWidth * 2 - 1; target.y = 1 - e.clientY / innerHeight * 2;
    seen = performance.now();
  }
  addEventListener('pointermove', see, { passive: true });
  addEventListener('pointerdown', see, { passive: true });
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
