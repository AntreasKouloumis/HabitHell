// The thermometer: a blown glass vial of magma, drawn by a WebGL shader.
// Without WebGL the plain CSS fill underneath shows.
(function (root) {
  const canvas = document.getElementById('fire');
  const PAD = 110, ROOM = 150, FLOOR = 60;
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true });
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const tube = document.getElementById('tube');
  let u = null, dpr = 1, quality = 1.25, slow = 0, beat = 0, owed = 1;
  const s = { fill: 0, flare: 0, slosh: 0, H: 400, R: 50, steps: 1 };
  const low = () => s.R * 2 + 6;

  const VERT = 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }';
  const NOISE = `precision highp float;
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0., a = .5; for(int i=0;i<4;i++){ v += a*noise(p); p = p*2.03 + 17.; a *= .5; } return v; }
vec3 burn(float x){ x = max(x, 0.); return vec3(1.75, .27, .03)*x + vec3(.9, .62, .07)*x*x*x + vec3(0., .12, .22)*pow(x, 6.); }
`;
  const FRAG = NOISE + `uniform vec2 size, look; uniform float dpr, t, fill, heat, slosh, H, R, steps, clean, beat;
float shape(vec2 p){
  float w = R*.5, bulb = length(p - vec2(0., R)) - R;
  vec2 q = abs(p - vec2(0., (R + H)*.5)) - vec2(w, (H - R)*.5) + w;
  float col = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - w;
  float h = clamp(.5 + .5*(col - bulb)/22., 0., 1.);
  return mix(col, bulb, h) - 22.*h*(1.-h); }
void main(){
  vec2 p = gl_FragCoord.xy/dpr - vec2(size.x*.5, ${FLOOR}.);
  float d = shape(p), w = R*.5;
  float level = mix(R*2. + 6., H - 12., fill), h = 40. + 105.*heat;
  float lv = level + sin(p.x*.12 + t*3.)*1.6 + sin(p.x*.1 - t*10.)*slosh, y = (p.y - lv)/h;
  if (d > 95.) { gl_FragColor = vec4(0.); return; }
  vec2 e = vec2(1., 0.);
  vec2 g = normalize(vec2(shape(p+e.xy) - shape(p-e.xy), shape(p+e.yx) - shape(p-e.yx)) + 1e-4);
  float deep = mix(w, R, smoothstep(R*2.1, R*1.3, p.y));
  float in01 = clamp(-d/deep, 0., 1.), rim = 1. - in01, nz = sqrt(max(0., 1. - rim*rim));
  vec3 n = vec3(g*rim, nz);
  float body = smoothstep(.7, -.7, d), core = smoothstep(-4., -6.5, d);
  vec3 add = vec3(0.); vec3 col = vec3(0.); float a = 0.;

  // Smoked glass
  col = vec3(.030, .022, .026); a = body*.72;

  // Magma, bent by the curve of the glass
  vec2 m = vec2(p.x*(1. + rim*rim*.9), p.y);
  // Every costly part below runs only where it can be seen.
  float wet = core*smoothstep(-1., 1., lv - p.y);
  if (wet > 0.) {
    float warp = fbm(m*vec2(.035, .022) + vec2(0., -t*.22));
    float flow = fbm(m*vec2(.05, .03) + warp*2.1 + vec2(3., -t*.38));
    float crust = smoothstep(.30, .72, flow);
    float vein = pow(1. - abs(flow - .5)*2., 7.);
    float glow = .12 + crust*.40 + vein*.55 + .5*exp(-abs(lv - p.y)/16.) + heat*.12 + beat*.16;
    vec3 magma = mix(burn(glow), vec3(1.5, 1., .38)*(glow*1.1 + .25), clean)*mix(.30, 1.08, nz);
    col = mix(col, magma, wet); a = max(a, wet);
  }

  // Smoke and heat inside the empty glass
  float air = core*(1. - smoothstep(-1., 1., lv - p.y));
  if (air > 0.) {
    float fog = fbm(p*vec2(.05, .025) - vec2(0., t*.6));
    add += burn(.5*exp(-max(p.y - lv, 0.)/70.)*fog*1.4)*air;
  }

  // Flames
  float free = mix(core, 1., smoothstep(.5, .85, heat)), slim = (.6 + .9*max(y, 0.))/(w*(.75 + .55*heat));
  // The highest this flame could reach here, whatever the noise says
  if (y > -.06 && free > 0. && (1. - y)*.95 - max(abs(p.x) - 35.*clamp(y, 0., 1.), 0.)*slim + .5 > 0.) {
    float nn = fbm(vec2(p.x*.045 + 3., p.y*.021 - t*1.9)), n2 = fbm(vec2(p.x*.09, p.y*.045 - t*2.8));
    float x = p.x + (nn - .5)*70.*clamp(y, 0., 1.);
    float f = (1. - y)*.95 - abs(x)*slim + (n2 - .5)*1.1;
    f = max(f, 0.)*smoothstep(-.06, .10, y);
    add += burn(f*.85)*free;
  }
  float A = smoothstep(.2, 1., heat), o = max(d, 0.);
  float side0 = smoothstep(lv + 14., lv - 50., p.y);
  if (A > 0. && body < 1. && side0 > 0. && o < (6. + 46.*A)*2.8) {
    float lick = fbm(vec2(p.x*.06 + 9., p.y*.026 - t*1.5));
    float wisp = max(0., 1. - o/((6. + 46.*A)*(.1 + 1.5*lick*lick*2.)))*side0;
    add += burn(wisp*wisp*.75*A)*(1. - body);
  }
  add += mix(vec3(1., .20, .03), vec3(1., .66, .2), clean)*exp(-o/26.)*(.05 + .34*heat + beat*.14)*(1. - body)*smoothstep(lv + 90., lv - 20., p.y);

  // Engraved scale, one mark for every task
  float span = H - 12. - R*2. - 6., mark = (p.y - R*2. - 6.)/span*steps;
  float line = smoothstep(1.3, .4, abs(fract(mark + .5) - .5)*span/steps)*step(.5, mark)*step(mark, steps + .2);
  line *= smoothstep(w*.28, w*.34, p.x)*smoothstep(w*.82, w*.74, p.x);
  add += mix(vec3(.30, .28, .30), vec3(1., .8, .5)*.8, wet)*line;

  // Glass on top: rim light, thickness line, long highlights that slide with the pointer
  float fres = pow(rim, 3.5)*body;
  vec3 lamp = mix(vec3(.62, .66, .82), vec3(1., .85, .55), clean);
  add += lamp*fres*(.32 + .5*max(0., g.y))*.95 + burn(.32)*fres*(.3 + heat);
  add += lamp*smoothstep(1.4, .3, abs(d + 5.))*.20*(.6 + .6*g.y - .3*g.x);
  float hx = -.46 + look.x*.16;
  float side = n.x - hx;
  add += lamp*exp(-side*side*620.)*.42*core*smoothstep(H - 8., H - 50., p.y)*(.75 + .25*noise(vec2(p.y*.02, 1.)));
  side = n.x - hx - .98;
  add += lamp*exp(-side*side*1600.)*.26*core;
  vec2 bp = (p - vec2(0., R))/R - vec2(-.36 + look.x*.12, .46 + look.y*.10);
  add += lamp*exp(-dot(bp*vec2(1., 2.1), bp*vec2(1., 2.1))*34.)*.5;
  bp = (p - vec2(0., R))/R;
  add += burn(.35)*smoothstep(.10, .0, abs(length(bp) - .84))*smoothstep(-.2, -.9, bp.y)*(.5 + heat);

  vec3 c = col*a + add;
  c = 1. - exp(-c*1.25);
  float edge = smoothstep(0., 20., gl_FragCoord.y/dpr)*smoothstep(0., 20., size.y - gl_FragCoord.y/dpr)*smoothstep(95., 60., d);
  gl_FragColor = vec4(c, a)*edge;
}`;

  // The fire along the foot of the page: a bed of flames with single tongues that reach higher.
  const HEARTH = NOISE + `uniform vec2 size; uniform float t, heat, clean;
void main(){
  vec2 p = gl_FragCoord.xy/size.y; float wide = size.x/size.y;
  float reach = .30 + .34*heat + .55*(noise(vec2(p.x*1.5 + 4., t*.33)) - .35), y = p.y/max(reach, .12);
  if (y > 1.7) { gl_FragColor = vec4(0.); return; }
  float sway = (noise(vec2(p.x*1.7, p.y*1.6 - t*.9)) - .5)*.34*p.y;
  float n = fbm(vec2((p.x + sway)*4.6, p.y*2.1 - t*1.25)), m = fbm(vec2((p.x - sway)*9.5 + 30., p.y*4.2 - t*2.1));
  float f = max(0., (1. - y)*.80 + (n - .5)*2.1 + (m - .5)*1.1);
  f *= smoothstep(1.7, .9, y);
  vec3 c = mix(burn(f*.72 + .10*smoothstep(0., .3, f)), vec3(1.4, .95, .4)*f, clean) + vec3(1., .22, .03)*exp(-p.y*7.)*(.12 + .16*heat);
  c = 1. - exp(-c*1.25);
  gl_FragColor = vec4(c, smoothstep(0., .42, f)*.94)*smoothstep(1., .8, p.y);
}`;

  function program(gl, frag, names) {
    const prog = gl.createProgram(), all = [];
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) {
      const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); gl.attachShader(prog, o); all.push(o);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error('error: ' + all.map((o) => gl.getShaderInfoLog(o)).join(' ') + gl.getProgramInfoLog(prog)); return null; }
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    return Object.fromEntries(names.map((k) => [k, gl.getUniformLocation(prog, k)]));
  }
  if (gl) u = program(gl, FRAG, ['size', 'look', 'dpr', 't', 'fill', 'heat', 'slosh', 'H', 'R', 'steps', 'clean', 'beat']);
  if (u) document.body.classList.add('burning');

  const hearth = document.getElementById('hearth'), hg = hearth.getContext('webgl', { premultipliedAlpha: true, alpha: true });
  const hu = hg && program(hg, HEARTH, ['size', 't', 'heat', 'clean']);
  // Flames are soft, so half the pixels are enough.
  if (hu) new ResizeObserver(() => {
    const w = hearth.width = Math.max(1, Math.round(hearth.clientWidth * .6)), h = hearth.height = Math.max(1, Math.round(hearth.clientHeight * .6));
    hg.viewport(0, 0, w, h); hg.uniform2f(hu.size, w, h);
  }).observe(hearth);

  function size() {
    s.H = tube.clientHeight; s.R = tube.clientWidth / 2;
    dpr = Math.min(devicePixelRatio || 1, quality); owed = 1;
    const w = s.R * 2 + PAD * 2, h = s.H + ROOM + FLOOR;
    canvas.style.cssText = `width:${w}px;height:${h}px;left:${-PAD}px;bottom:${-FLOOR}px`;
    canvas.width = w * dpr; canvas.height = h * dpr;
    if (u) { gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(u.size, w, h); gl.uniform1f(u.dpr, dpr); gl.uniform1f(u.H, s.H); gl.uniform1f(u.R, s.R); }
  }
  new ResizeObserver(size).observe(tube);
  size();

  root.Fire = {
    flare(n) { s.flare = Math.max(s.flare, n); s.slosh = 9; },
    beat(n) { beat = Math.max(beat, n); },
    steps(n) { s.steps = Math.max(1, n); },
    // Where the surface is on screen, so the fireball knows where to land.
    surface() {
      const r = Place.of(tube), level = low() + (s.H - 12 - low()) * s.fill;
      return { x: r.left + r.width / 2, y: r.bottom - level };
    },
    // The same height, counted up from the foot of the vial.
    level: () => low() + (s.H - 12 - low()) * s.fill,
    top() {
      const r = Place.of(tube), a = tube.classList.contains('strain') && !calm.matches ? Math.random() * 2 - 1 : 0;
      return { x: r.left + r.width / 2 + a, y: r.top - a, r: s.R };
    },
    draw(time, dt, fill, look, clean) {
      s.fill = Math.max(0, Math.min(1, fill));
      s.flare *= Math.exp(-1.6 * dt); s.slosh *= Math.exp(-2 * dt); beat *= Math.exp(-5 * dt);
      if (!u) return;
      slow = dt > .024 ? slow + 1 : Math.max(0, slow - 2);
      if (slow > 90 && quality > .7) { quality *= .75; slow = 0; size(); owed = 1; }
      // Screens with 120 frames a second get every other one. Fire looks the same and takes half the work.
      owed += dt;
      if (owed < .0125) return;
      owed = 0;
      gl.uniform2f(u.look, look.x, look.y);
      gl.uniform1f(u.t, (time / 1000 * (calm.matches ? .25 : 1)) % 600);
      gl.uniform1f(u.fill, s.fill); gl.uniform1f(u.heat, Math.min(1.35, s.fill + s.flare));
      gl.uniform1f(u.slosh, s.slosh); gl.uniform1f(u.steps, s.steps); gl.uniform1f(u.clean, clean); gl.uniform1f(u.beat, beat);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (!hu) return;
      hg.uniform1f(hu.t, (time / 1000 * (calm.matches ? .25 : 1)) % 600); hg.uniform1f(hu.heat, Math.min(1.35, s.fill + s.flare)); hg.uniform1f(hu.clean, clean);
      hg.drawArrays(hg.TRIANGLES, 0, 3);
    },
  };
})(window);
