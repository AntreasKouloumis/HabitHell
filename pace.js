// How often and how finely the page is drawn, so a mid-range phone stays smooth and cool.
(function (root) {
  const phone = matchMedia('(pointer: coarse)').matches;
  const lower = [];
  let seen = 0, drawn = 0, awake = 0, slow = 0, level = 0, settled = 2500, usual = 0, first = 0, judging = true;

  // Asking the window for its size makes the browser lay out the page, so it is only asked after a change.
  const view = {};
  const look = () => { view.w = innerWidth; view.h = innerHeight; };
  addEventListener('resize', look); look();

  root.Pace = {
    phone, view,
    // Something quick is happening for this many milliseconds.
    wake(ms) { awake = Math.max(awake, performance.now() + ms); },
    // Called at every refresh of the screen. Says whether this one is worth drawing.
    due(t) {
      const gap = t - seen; seen = t;
      // The page was hidden or busy starting, which says nothing about the graphics chip.
      if (gap > 250) { settled = t + 1500; slow = 0; }
      if (judging && t > settled) { slow = gap > 24 ? slow + 1 : Math.max(0, slow - .5); usual += (gap - usual) * .1; }
      // One judge for all canvases, so they do not each lower their own quality for the same slow second.
      if (slow > 45) {
        if (!level) first = usual;
        slow = 0; settled = t + 1000;
        if (level < 3) level++;
        else {
          judging = false;
          // Fewer pixels changed nothing, so the screen itself is slow, for example to save power. Then the picture may as well be sharp.
          if (usual > first * .9) level = 0;
        }
        lower.forEach((f) => f(.8 ** level));
      }
      // On a phone 60 to 90 frames a second while you touch it, and 30 while only smoke and embers drift.
      if (phone && t - drawn < (t < awake ? 10 : 30)) return false;
      drawn = t;
      return true;
    },
    // `f` gets the share of its full sharpness that a canvas should have, from 1 down to about a half.
    onslow(f) { lower.push(f); },
    // Smooth noise read from a small picture: one look-up in place of four hashes per octave.
    NOISE: `uniform sampler2D grain;
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return texture2D(grain, (i + f + .5)/256.).r; }
`,
    grain(gl, prog, unit) {
      const px = new Uint8Array(65536);
      for (let i = 0; i < px.length; i++) px[i] = Math.random() * 256;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 256, 256, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, px);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.uniform1i(gl.getUniformLocation(prog, 'grain'), unit);
      gl.activeTexture(gl.TEXTURE0);
    },
  };
})(window);
