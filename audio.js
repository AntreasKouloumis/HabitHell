// Every sound is generated here. No samples, so nothing to license.
(function (root) {
  let ctx, out, bed, noise, lowpass, bedLevel, shepard = [], riser = null;
  let on = true, dread = 0, lastHour = false, fire = 0;
  let nextBeat = 0, nextClick = 0, phase = 0;
  const PENTA = [0, 3, 5, 7, 10];
  const note = (i, base = 392) => base * 2 ** ((PENTA[i % 5] + 12 * Math.floor(i / 5)) / 12);

  function start() {
    if (ctx) { if (on && !document.hidden && ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    out = ctx.createGain();
    out.gain.value = on ? 0.65 : 0;
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -10; limit.ratio.value = 12; limit.attack.value = 0.002;
    out.connect(limit).connect(ctx.destination);
    bed = ctx.createGain(); bed.connect(out);

    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noise = buf;

    // Drone: low saws a hair apart, plus a grinding semitone phones can reproduce.
    lowpass = ctx.createBiquadFilter(); lowpass.type = 'lowpass'; lowpass.frequency.value = 120; lowpass.Q.value = 3;
    bedLevel = ctx.createGain(); bedLevel.gain.value = 0;
    lowpass.connect(bedLevel).connect(bed);
    for (const [f, g] of [[41.2, .5], [41.9, .5], [82.4, .3], [174.6, .13], [185, .13]]) {
      const o = ctx.createOscillator(), v = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.value = f; v.gain.value = g;
      o.connect(v).connect(lowpass); o.start();
    }
    for (let i = 0; i < 6; i++) {
      const o = ctx.createOscillator(), v = ctx.createGain();
      v.gain.value = 0; o.connect(v).connect(bed); o.start();
      shepard.push([o, v]);
    }
    nextBeat = nextClick = ctx.currentTime + 0.2;
    setInterval(pump, 50);
    // The Windows app often starts folded, and a folded page stays silent.
    if (document.hidden) ctx.suspend();
  }

  function env(g, t, peak, attack, decay) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }
  function tone(f, t, peak, decay, { type = 'sine', to = f, attack = 0.004, dest = out } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (to !== f) o.frequency.exponentialRampToValueAtTime(to, t + attack + decay * 0.6);
    env(g, t, peak, attack, decay);
    o.connect(g).connect(dest); o.start(t); o.stop(t + attack + decay + 0.05);
  }
  function hiss(t, peak, decay, freq, type = 'lowpass', dest = out) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = type; f.frequency.value = freq;
    env(g, t, peak, 0.002, decay);
    s.connect(f).connect(g).connect(dest); s.start(t, Math.random()); s.stop(t + decay + 0.05);
  }
  function bell(f, t, peak = 0.16) {
    tone(f, t, peak, 0.9); tone(f * 2.01, t, peak * .5, 0.5); tone(f * 3.98, t, peak * .25, 0.25);
  }

  // ---- The laugh: a pulsing throat, shaped by the resonances of an open mouth, in a stone hall ----
  // When each "ha" starts, how long it lasts, its pitch and how hard it is pushed.
  const LAUGH = [[1.55, .34, 104, .7], [2.02, .17, 150, 1], [2.25, .16, 143, .95], [2.48, .16, 134, .9], [2.72, .17, 126, .85], [2.98, .18, 117, .8], [3.62, .22, 138, 1], [3.94, .23, 119, .95], [4.3, .27, 101, .9], [4.74, .75, 84, 1]];
  let hall = null, throat = null;
  function laugh(ac, dest, t0) {
    const sum = ac.createGain(), wet = ac.createGain(), room = ac.createConvolver(), drive = ac.createWaveShaper();
    if (!hall || hall.sampleRate !== ac.sampleRate) {
      hall = ac.createBuffer(2, ac.sampleRate * 2.6, ac.sampleRate);
      for (let c = 0; c < 2; c++) { const d = hall.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; }
    }
    room.buffer = hall; wet.gain.value = .5; sum.gain.value = 1.5;
    drive.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.2));
    sum.connect(drive); drive.connect(dest); drive.connect(room).connect(wet).connect(dest);
    const air = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = air.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    for (const [at, long, pitch, push] of LAUGH) {
      const t = t0 + at, voice = ac.createGain(), breath = ac.createGain(), end = t + .05 + long;
      // Breath first ("h"), then the voice falls in pitch ("aah").
      breath.gain.setValueAtTime(0, t); breath.gain.linearRampToValueAtTime(.5 * push, t + .03); breath.gain.linearRampToValueAtTime(.07 * push, t + .09); breath.gain.linearRampToValueAtTime(0, end);
      voice.gain.setValueAtTime(0, t + .035); voice.gain.linearRampToValueAtTime(push, t + .075); voice.gain.setValueAtTime(push, t + .05 + long * .5); voice.gain.linearRampToValueAtTime(0, end);
      const n = ac.createBufferSource(); n.buffer = air; n.loop = true; n.connect(breath); n.start(t, Math.random() * .5); n.stop(end);
      for (const [ratio, level] of [[1, .55], [1.012, .35], [.5, .5]]) {
        const o = ac.createOscillator(), g = ac.createGain(), growl = ac.createOscillator(), depth = ac.createGain();
        o.type = 'sawtooth'; g.gain.value = level; growl.frequency.value = 27; depth.gain.value = pitch * .035;
        o.frequency.setValueAtTime(pitch * ratio * 1.13, t); o.frequency.exponentialRampToValueAtTime(pitch * ratio * .84, end);
        growl.connect(depth).connect(o.frequency); o.connect(g).connect(voice);
        for (const x of [o, growl]) { x.start(t); x.stop(end); }
      }
      // The mouth closes a little toward the end of every "ha".
      for (const [from, to, q, level] of [[700, 560, 7, 1], [1120, 920, 9, .7], [2500, 2350, 11, .22], [3300, 3200, 12, .1]]) {
        const f = ac.createBiquadFilter(), g = ac.createGain();
        f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.linearRampToValueAtTime(to, end); g.gain.value = level * 1.6;
        voice.connect(f); breath.connect(f); f.connect(g).connect(sum);
      }
    }
  }

  // Heartbeat, clock and the endless rise, all scheduled slightly ahead of time.
  function pump() {
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;
    bedLevel.gain.setTargetAtTime(dread ? 0.05 + dread * 0.3 : 0, now, 0.4);
    lowpass.frequency.setTargetAtTime(110 + dread * dread * 620, now, 0.4);
    while (nextBeat < now + 0.15) {
      const t = Math.max(nextBeat, now);
      if (dread > 0.12) {
        setTimeout(() => root.Sound.onbeat(), (t - now) * 1000);
        const v = 0.15 + dread * 0.55;
        for (const [dt, k] of [[0, 1], [0.17, 0.65]]) {
          tone(95, t + dt, v * k, 0.16, { to: 42, dest: bed });
          hiss(t + dt, v * k * 0.25, 0.05, 320, 'lowpass', bed);
        }
      }
      nextBeat = t + 1.25 - dread * 0.75;
    }
    while (nextClick < now + 0.15) {
      const t = Math.max(nextClick, now);
      if (dread) hiss(t, 0.03 + dread * 0.12, 0.025, 3200, 'highpass', bed);
      nextClick = t + (dread > 0.75 ? 0.5 : 1);
    }
    // Fire crackle: random pops that get denser as the bar burns higher.
    if (Math.random() < fire * 0.55) hiss(now + Math.random() * 0.05, 0.03 + Math.random() * 0.1 * fire, 0.012 + Math.random() * 0.03, 900 + Math.random() * 2600, 'bandpass');
    phase = (phase + 0.05 / 14) % 1;
    shepard.forEach(([o, v], i) => {
      const p = (i + phase) / 6;
      o.frequency.setValueAtTime(70 * 2 ** (p * 6), now);
      const wrapped = i === 0 && phase < 0.02;
      v.gain.setTargetAtTime(lastHour && !wrapped ? 0.05 * Math.sin(Math.PI * p) ** 2 : 0, now, 0.05);
    });
  }

  function hush(seconds, back) {
    const t = ctx.currentTime;
    bed.gain.cancelScheduledValues(t);
    bed.gain.setValueAtTime(0, t);
    bed.gain.setValueAtTime(0, t + seconds);
    bed.gain.linearRampToValueAtTime(1, t + seconds + back);
  }

  const api = {
    start,
    setOn(v) { on = v; if (ctx) out.gain.setTargetAtTime(v ? 0.65 : 0, ctx.currentTime, 0.02); },
    mood(d, final, burning) { dread = d; lastHour = final; fire = burning; },
    sleep(hidden) { if (ctx) hidden ? ctx.suspend() : ctx.resume(); },

    charge(seconds) {
      api.release();
      const t = ctx.currentTime, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth'; f.type = 'lowpass'; f.Q.value = 6;
      o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(560, t + seconds);
      f.frequency.setValueAtTime(200, t); f.frequency.exponentialRampToValueAtTime(4000, t + seconds);
      g.gain.setValueAtTime(0.02, t); g.gain.linearRampToValueAtTime(0.2, t + seconds);
      o.connect(f).connect(g).connect(out); o.start(t);
      riser = { o, g };
    },
    release() {
      if (!riser) return;
      const t = ctx.currentTime;
      riser.g.gain.cancelScheduledValues(t);
      riser.g.gain.setTargetAtTime(0, t, 0.015);
      riser.o.stop(t + 0.1);
      riser = null;
    },
    // Silence first, then the hit: the gap makes the slam feel bigger.
    slam(step, crit) {
      api.release();
      hush(2.1, 1.6);
      const t = ctx.currentTime + 0.09;
      tone(170, t, 0.95, 0.55, { to: 36 });
      tone(320, t, 0.3, 0.12, { to: 90, type: 'triangle' });
      hiss(t, 0.6, 0.22, 1400);
      hiss(t, 0.2, 0.06, 5000, 'highpass');
      [0, 2, 4].forEach((k, i) => bell(note(step + k), t + 0.07 + i * 0.075));
      if (crit > 1) {
        const n = crit === 2 ? 5 : crit === 5 ? 9 : 18;
        for (let i = 0; i < n; i++) bell(note(step + i, 523), t + 0.32 + i * 0.055, 0.1);
        tone(120, t + 0.32, 0.8, 0.7, { to: 30 });
      }
    },
    // The fireball lands in the bar.
    ignite(level) {
      const t = ctx.currentTime;
      hiss(t, 0.35, 0.7, 700 + level * 1800);
      hiss(t + 0.02, 0.12, 0.35, 2600, 'highpass');
      tone(70 + level * 60, t, 0.5, 0.5, { to: 190 + level * 160, type: 'triangle', attack: 0.03 });
    },
    cleared() {
      const t = ctx.currentTime;
      tone(140, t, 0.9, 0.8, { to: 33 });
      hiss(t, 0.35, 0.5, 2200);
      [261.6, 392, 523.3, 659.3].forEach((f) => tone(f, t, 0.08, 1.2, { type: 'sawtooth', attack: 0.01 }));
      [0, 4, 7, 12, 16, 19].forEach((s, i) => bell(523.3 * 2 ** (s / 12), t + 0.06 + i * 0.06, 0.11));
    },
    // Stone cracks, bursts, then rushes back and locks. `t0` and `t1` are the burst and the lock in seconds.
    shatter(t0, t1) {
      hush(t1 + .6, 1);
      const t = ctx.currentTime;
      for (const k of [0, .2, .4, .6]) { hiss(t + t0 * k, .6, .07, 900); hiss(t + t0 * k, .3, .03, 4500, 'highpass'); tone(150, t + t0 * k, .4, .12, { to: 60 }); }
      tone(60, t, .3, .15, { to: 420, type: 'sawtooth', attack: t0 - .1, dest: lowpass });
      for (let i = 0; i < 16; i++) hiss(t + Math.sqrt(Math.random()) * t0, .25, .03, 1800 + Math.random() * 2500, 'bandpass');
      tone(110, t + t0, 1, .9, { to: 28 });
      hiss(t + t0, .75, .5, 1100); hiss(t + t0, .3, .16, 4200, 'highpass');
      for (let i = 0; i < 16; i++) hiss(t + t0 + .05 + Math.random() * .8, .05 + Math.random() * .16, .03 + Math.random() * .05, 600 + Math.random() * 3000, 'bandpass');
      tone(40, t + t0 + .5, .22, .1, { to: 260, type: 'sawtooth', attack: t1 - t0 - .5, dest: lowpass });
      tone(150, t + t1, 1, .8, { to: 34 }); hiss(t + t1, .6, .25, 1500);
      [0, 7, 12, 19].forEach((s, i) => bell(261.6 * 2 ** (s / 12), t + t1 + .03 + i * .05, .13));
    },
    star(i) { tone(note(i % 12, 1046), ctx.currentTime, 0.045, 0.08, { type: 'triangle' }); },
    comedown() {
      const t = ctx.currentTime;
      tone(196, t, 0.16, 1.5, { to: 92, type: 'sawtooth', attack: 0.08, dest: lowpass });
      tone(185, t, 0.13, 1.6, { to: 87, type: 'triangle', attack: 0.08 });
      tone(62, t, 0.4, 0.8, { to: 38 });
    },
    // Cuts the laugh off when the scene closes.
    quiet() { if (throat) { throat.gain.setTargetAtTime(0, ctx.currentTime, .06); throat = null; } },
    undo() { api.release(); tone(150, ctx.currentTime, 0.4, 0.3, { to: 50, type: 'triangle' }); },
    gold() {
      hush(5, 1);
      const t = ctx.currentTime + 0.5;
      tone(130, t, 1, 1.4, { to: 32 });
      hiss(t, 0.5, 1.2, 2600);
      [130.8, 196, 261.6, 329.6, 392, 523.3].forEach((f) => {
        tone(f, t, 0.1, 3.6, { type: 'sawtooth', attack: 0.02 });
        tone(f * 1.004, t, 0.08, 3.6, { type: 'triangle', attack: 0.02 });
      });
      [0, 4, 7, 12, 16, 19, 24, 28].forEach((s, i) => bell(523.3 * 2 ** (s / 12), t + 0.2 + i * 0.09, 0.12));
    },
    death() {
      hush(8, 2);
      api.quiet();
      throat = ctx.createGain(); throat.gain.value = .75; throat.connect(out);
      laugh(ctx, throat, ctx.currentTime);
      const t = ctx.currentTime;
      [220, 207.6, 155.6].forEach((f) => tone(f, t, 0.16, 3.4, { to: f / 4, type: 'sawtooth', attack: 0.05 }));
      tone(70, t + 1.2, 0.9, 1.6, { to: 28 });
      hiss(t + 1.2, 0.3, 1.4, 500);
    },
  };
  // Every call is a no-op until the first touch has unlocked audio.
  root.Sound = Object.fromEntries(['charge', 'release', 'slam', 'ignite', 'cleared', 'shatter', 'star', 'comedown', 'undo', 'gold', 'death', 'quiet']
    .map((k) => [k, (...a) => { if (ctx) api[k](...a); }]));
  Object.assign(root.Sound, {
    start, LAUGH, laugh, onbeat() {}, setOn: api.setOn, mood: api.mood, sleep: api.sleep, isOn: () => on, context: () => ctx,
  });
})(window);
