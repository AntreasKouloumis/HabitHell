// The room: smoke, hellglow from below, and the countdown as huge flat digits that turn toward you and
// throw a deep soft shadow behind them. The digits are a distance field, so their edges stay sharp at any size.
(function (root) {
  const canvas = document.getElementById('back');
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const CH = 232, CW = 150, COLON = 46, RANGE = 34;
  let u = null, tex, shown = '', rows = [], TW = 0, TH = 0, scale = 1, beat = 0, owed = 0, laid = '', put = [];
  const edges = new Float32Array(12), hides = new Float32Array(8);
  let glass = 0;
  const cells = {};

  // ---- Distance field of one character ----
  function edt(f, w, h) {
    const n = Math.max(w, h), d = new Float64Array(n), v = new Int16Array(n), z = new Float64Array(n + 1), a = new Float64Array(n);
    const line = (at, step, len) => {
      for (let q = 0; q < len; q++) a[q] = f[at + q * step];
      let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
      for (let q = 1; q < len; q++) {
        let s;
        do { const r = v[k]; s = (a[q] - a[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
        v[++k] = q; z[k] = s; z[k + 1] = 1e20;
      }
      for (let q = 0, j = 0; q < len; q++) { while (z[j + 1] < q) j++; const r = v[j]; d[q] = a[r] + (q - r) * (q - r); }
      for (let q = 0; q < len; q++) f[at + q * step] = d[q];
    };
    for (let x = 0; x < w; x++) line(x, w, h);
    for (let y = 0; y < h; y++) line(y * w, 1, w);
  }
  function cell(ch) {
    if (cells[ch]) return cells[ch];
    const w = ch === ':' ? COLON : CW, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
    c.width = w; c.height = CH;
    g.font = `700 ${ch === ':' ? 170 : 282}px Bahnschrift, "Roboto Condensed", sans-serif-condensed, "Arial Narrow", sans-serif`;
    if ('fontStretch' in g) g.fontStretch = 'condensed';
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff';
    const m = g.measureText(ch === ':' ? ':' : '0'), wide = g.measureText(ch).width, fit = Math.min(1, (w - 10) / wide);
    g.setTransform(fit, 0, 0, 1, w / 2, CH / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    g.fillText(ch, 0, 0);
    const px = g.getImageData(0, 0, w, CH).data, out = new Float64Array(w * CH), inn = new Float64Array(w * CH);
    for (let i = 0; i < w * CH; i++) {
      const a = px[i * 4 + 3] / 255;
      out[i] = a >= 1 ? 0 : a <= 0 ? 1e20 : Math.max(0, .5 - a) ** 2;
      inn[i] = a <= 0 ? 0 : a >= 1 ? 1e20 : Math.max(0, a - .5) ** 2;
    }
    edt(out, w, CH); edt(inn, w, CH);
    const data = new Uint8Array(w * CH);
    // Row 0 of a texture is the bottom of the picture.
    for (let y = 0, i = 0; y < CH; y++) for (let x = 0; x < w; x++, i++) data[(CH - 1 - y) * w + x] = Math.max(0, Math.min(255, (.5 - (Math.sqrt(out[i]) - Math.sqrt(inn[i])) / (2 * RANGE)) * 255));
    return (cells[ch] = { w, data });
  }

  const VERT = 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }';
  const FRAG = `precision highp float;
uniform sampler2D field; uniform vec2 res, text, center, look; uniform float zoom, t, dread, clean, beat, glass; uniform vec3 pane[4]; uniform vec4 hide[2];
${Pace.NOISE}float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float fbm(vec2 p){ float v = 0., a = .5; for(int i=0;i<3;i++){ v += a*noise(p); p = p*2.03 + 17.; a *= .5; } return v; }
const float DEEP = 74.;
float flat2(vec2 p){
  vec2 q = max(abs(p) - text*.5 + 1., 0.);
  return (.5 - texture2D(field, clamp(p/text + .5, .002, .998)).r)*${2 * RANGE}. + length(q); }
void main(){
  vec2 px = gl_FragCoord.xy, uv = px/res;
  // Nothing of the room shows through the stone, so what lies behind it is left out.
  vec4 l = vec4(px - hide[0].xy, hide[0].zw - px), r = vec4(px - hide[1].xy, hide[1].zw - px);
  if (min(min(l.x, l.y), min(l.z, l.w)) > 0. || min(min(r.x, r.y), min(r.z, r.w)) > 0.) { gl_FragColor = vec4(0., 0., 0., 1.); return; }
  // Behind the pane of the year everything is blurred. The digits are a distance field, so a soft edge is all it takes.
  vec3 q1 = vec3(px, 1.);
  float under = glass > 0. ? clamp(min(min(dot(q1, pane[0]), dot(q1, pane[1])), min(dot(q1, pane[2]), dot(q1, pane[3]))) + .5, 0., 1.) : 0.;
  float asp = res.x/res.y;
  vec2 q = vec2(uv.x*asp, uv.y);
  float smoke = fbm(q*2.3 + vec2(t*.03, -t*.07) + fbm(q*3.1 - t*.04)*.9);
  float low = pow(1. - uv.y, 2.2);
  vec3 col = vec3(.020, .015, .018) + vec3(.05, .042, .05)*smoke;
  col += vec3(.95, .13, .02)*low*(.10 + .62*dread + beat*.12)*(smoke*1.5 - .12)*(1.-clean);
  float beam = pow(max(0., 1. - abs(uv.x - .5)*1.5), 3.)*uv.y;
  col += vec3(1., .72, .3)*clean*(beam*.5 + .14*smoke);

  vec2 s = (px - center)*zoom;
  float D = text.x > text.y ? text.x*1.25 : text.y*1.25;
  vec3 ro = vec3(0., 0., D), rd = normalize(vec3(s, 0.) - ro);
  float ya = look.x*.30, pa = look.y*.24;
  mat3 Y = mat3(cos(ya),0.,sin(ya), 0.,1.,0., -sin(ya),0.,cos(ya)), P = mat3(1.,0.,0., 0.,cos(pa),-sin(pa), 0.,sin(pa),cos(pa));
  mat3 R = P*Y; ro = R*ro; rd = R*rd;
  vec3 p = ro - rd*ro.z/rd.z;
  float d = flat2(p.xy), soft = zoom*.6;
  // The depth: the same shape again and again, further back and fainter, like a shadow.
  float shade = 0., jit = hash(px);
  if (under > .99) {
    vec3 b = ro + rd*(-.35*DEEP - ro.z)/rd.z;
    shade = .5*smoothstep(glass*zoom, -glass*zoom, flat2(b.xy));
  } else if (d > -1. && abs(p.y) < text.y*.5 + 50.) for (int i = 0; i < 12; i++) {
    float z = (float(i) + jit)/12.;
    vec3 b = ro + rd*(-z*DEEP - ro.z)/rd.z;
    shade = max(shade, smoothstep(1.5 + z*5., -1.5 - z*5., flat2(b.xy))*(1. - z)*(1. - z*.4));
  }
  col = mix(col, mix(vec3(.17, .022, .010)*(.6 + dread), vec3(.16, .08, .01), clean), shade*.94);
  float on = mix(clamp(.5 - d/soft, 0., 1.), smoothstep(glass*zoom + .01, -glass*zoom, d), under);
  float up = clamp(p.y/(text.x > text.y ? ${CH}. : text.y) + .5, 0., 1.);
  vec3 cold = mix(vec3(.26, .10, .085), vec3(.12, .075, .08), up), hot = mix(vec3(.86, .15, .025), vec3(.36, .035, .015), up);
  vec3 face = mix(cold, hot, .30 + .70*dread)*(1. + beat*.45);
  face = mix(face, mix(vec3(1., .55, .13), vec3(.62, .34, .09), up), clean);
  // One wide band of light slides over the flat face as you move.
  face *= 1. + .55*smoothstep(.42, 0., abs(p.x/text.x - look.x*.55 + (p.y/text.x)*.5));
  col = mix(col, face, on);
  col *= 1. - .45*pow(length((uv - .5)*vec2(1.15, 1.)), 2.);
  col = 1. - exp(-col*1.45);
  col = pow(col, vec3(.88));
  col = mix(col, max(mix(vec3(dot(col, vec3(.213, .715, .072))), col, 1.4), 0.), under);
  gl_FragColor = vec4(col + (hash(px + fract(t)) - .5)/160., 1.);
}`;

  if (gl) {
    const prog = gl.createProgram(), errors = [];
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); gl.attachShader(prog, o); errors.push(o);
    }
    gl.linkProgram(prog);
    if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(prog, 'a');
      gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      u = Object.fromEntries(['res', 'text', 'center', 'look', 'zoom', 't', 'dread', 'clean', 'beat', 'glass', 'pane', 'hide'].map((k) => [k, gl.getUniformLocation(prog, k)]));
      tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      Pace.grain(gl, prog, 1);
      document.body.classList.add('deep');
    } else console.error('error: ' + errors.map((o) => gl.getShaderInfoLog(o)).join(' ') + gl.getProgramInfoLog(prog));
  }

  // Wide screens get one line, tall ones stack hours, minutes and seconds.
  const tall = () => Pace.view.h > Pace.view.w * 1.15;
  function upload(text) {
    rows = tall() ? text.split(':') : [text];
    TW = Math.max(...rows.map((r) => [...r].reduce((n, c) => n + cell(c).w, 0))); TH = CH * rows.length;
    // Mostly one digit changes, so only that one travels to the graphics chip.
    const fits = TW + 'x' + TH, fresh = fits !== laid;
    if (fresh) { laid = fits; put = []; gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, TW, TH, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, new Uint8Array(TW * TH)); }
    let n = 0;
    rows.forEach((row, j) => {
      let x = 0;
      for (const ch of row) {
        const c = cell(ch);
        if (put[n] !== ch) { put[n] = ch; gl.texSubImage2D(gl.TEXTURE_2D, 0, x, TH - (j + 1) * CH, c.w, CH, gl.LUMINANCE, gl.UNSIGNED_BYTE, c.data); }
        x += c.w; n++;
      }
    });
  }
  // The digits still to come are made while nothing else happens, so no second has to wait for one.
  function ahead(left = [...'0123456789']) {
    if (!left.length) return;
    (root.requestIdleCallback || setTimeout)(() => { cell(left[0]); ahead(left.slice(1)); }, { timeout: 4000 });
  }
  function size() {
    canvas.width = Math.round(innerWidth * scale); canvas.height = Math.round(innerHeight * scale);
    if (u) gl.viewport(0, 0, canvas.width, canvas.height);
    shown = '';
  }
  addEventListener('resize', size); size();
  if (u) setTimeout(ahead, 1200);

  Pace.onslow((share) => { scale = share; size(); });

  // Where the tilted pane of the year is on screen, as four lines around it. The same numbers as its transform in app.js.
  const past = document.getElementById('past'), app = document.getElementById('app');
  let box = null;
  const forget = () => { box = null; };
  addEventListener('resize', forget); new ResizeObserver(forget).observe(past);
  function pane(rx, ry) {
    if (!box) box = { w: past.offsetWidth, h: past.offsetHeight, x: app.offsetLeft + past.offsetLeft + past.offsetWidth / 2, y: app.offsetTop + past.offsetTop + past.offsetHeight };
    glass = box.h ? 24 * scale : 0;
    if (!glass) return;
    const a = rx * Math.PI / 180, b = ry * Math.PI / 180;
    const at = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([i, j]) => {
      const x = i * box.w / 2, y = -j * box.h, z = -x * Math.sin(b), deep = y * Math.sin(a) + z * Math.cos(a), near = 1100 / (1100 - deep);
      return [(box.x + x * Math.cos(b) * near) * scale, (Pace.view.h - box.y - (y * Math.cos(a) - z * Math.sin(a)) * near) * scale];
    });
    at.forEach(([x, y], i) => {
      const [x2, y2] = at[(i + 1) % 4], long = Math.hypot(x2 - x, y2 - y) || 1, nx = (y - y2) / long, ny = (x2 - x) / long;
      edges.set([nx, ny, -(nx * x + ny * y)], i * 3);
    });
  }

  root.Back = {
    beat(n) { beat = Math.max(beat, n); },
    // `tilt` is how the pane of the year leans, `stones` the parts of the screen that are solid stone.
    draw(time, dt, text, look, dread, clean, tilt, stones) {
      if (!u) return;
      beat *= Math.exp(-5 * dt);
      // The room is slow and soft, so 30 frames a second is plenty and halves the work.
      owed += dt;
      if (owed < .03) return;
      owed = 0;
      if (text !== shown) { upload(text); shown = text; }
      const W = canvas.width, H = canvas.height;
      const zoom = Math.max(TW / (W * (tall() ? 1.02 : .97)), TH / (H * (tall() ? 1 : .62)));
      gl.uniform2f(u.res, W, H); gl.uniform2f(u.text, TW, TH);
      gl.uniform2f(u.center, W / 2, H * (tall() ? .5 : .67));
      gl.uniform2f(u.look, look.x, look.y);
      gl.uniform1f(u.zoom, zoom * (1 - beat * .025));
      gl.uniform1f(u.t, time / 1000 * (calm.matches ? .2 : 1) % 900);
      gl.uniform1f(u.dread, dread); gl.uniform1f(u.clean, clean); gl.uniform1f(u.beat, beat);
      pane(...tilt); hides.fill(0);
      stones.forEach((r, i) => hides.set([r.left * scale, H - r.bottom * scale, r.right * scale, H - r.top * scale], i * 4));
      gl.uniform1f(u.glass, glass); gl.uniform3fv(u.pane, edges); gl.uniform4fv(u.hide, hides);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
})(window);
