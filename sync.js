// Keeps two devices equal. They meet in a private room on a relay, which only passes on messages it cannot read.
// The room's name and the keys all come from one secret that the pairing code carries. No DOM in here, so Node can test it.
(function (root) {
  const L = root.Logic;
  const CODE = /^habithell:\/\/([A-Za-z0-9.-]+(?::\d+)?)\/([A-Za-z0-9_-]{43})$/;
  const PING_MS = 45e3, PONG_MS = 8e3;
  const text = new TextEncoder(), words = new TextDecoder();

  const to64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const from64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const secret = () => to64(crypto.getRandomValues(new Uint8Array(32)));
  const code = (host, key) => `habithell://${host}/${key}`;
  const parse = (s) => { const m = CODE.exec(String(s).trim()); return m && { host: m[1], secret: m[2] }; };

  // One key for each direction, so a message can never be sent back to the side it came from.
  async function keysOf(link, role) {
    const base = await crypto.subtle.importKey('raw', from64(link.secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const make = async (label) => new Uint8Array(await crypto.subtle.sign('HMAC', base, text.encode('habithell ' + label)));
    const aes = async (label, use) => crypto.subtle.importKey('raw', await make(label), 'AES-GCM', false, [use]);
    const other = role === 'pc' ? 'phone' : 'pc';
    return { room: to64(await make('room')).slice(0, 22), out: await aes('from ' + role, 'encrypt'), in: await aes('from ' + other, 'decrypt') };
  }
  async function seal(key, message) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, text.encode(JSON.stringify(message))));
    const all = new Uint8Array(12 + body.length);
    all.set(iv); all.set(body, 12);
    return all;
  }
  // Null when it was not made with this secret.
  async function unseal(key, data) {
    try {
      const all = new Uint8Array(data);
      return JSON.parse(words.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, key, all.slice(12))));
    } catch { return null; }
  }

  // One connection that comes back by itself until stop(). `there` and `gone` tell about the other device.
  function connect(link, role, { there, gone = () => {}, message, open = (url) => new WebSocket(url) }) {
    let ws = null, keys = null, stopped = false, delay = 1, retry = 0, check = 0, again = false, heard = 0, count = 0, met = false, inbox = Promise.resolve(), outbox = Promise.resolve();
    const leave = () => { if (met) { met = false; gone(); } };
    async function start() {
      clearTimeout(retry);
      keys = keys || await keysOf(link, role);
      if (stopped || ws) return;
      // Only a relay on this same machine goes without TLS.
      const mine = ws = open(`${link.host.startsWith('127.0.0.1') ? 'ws' : 'wss'}://${link.host}/${role}/${keys.room}`);
      mine.binaryType = 'arraybuffer';
      heard = Date.now();
      mine.onmessage = ({ data }) => {
        if (mine !== ws) return;
        heard = Date.now(); count++; delay = 1;
        if (data === 'on') { met = true; there(); } else if (data === 'off') leave();
        if (typeof data === 'string') return;
        inbox = inbox.then(async () => { const m = await unseal(keys.in, data); if (m && !stopped) await message(m); }).catch((e) => console.error(e));
      };
      mine.onclose = mine.onerror = (e) => {
        if (mine !== ws) return;
        ws = null; leave();
        // 4000: another connection of this same device took over.
        if (!stopped) retry = setTimeout(start, (e && e.code === 4000 ? 60 : delay) * 1000);
        delay = Math.min(60, delay * 2);
      };
    }
    function drop() { const old = ws; ws = null; clearTimeout(check); check = 0; leave(); if (old) try { old.close(); } catch { /* already closed */ } }
    // A phone that slept or changed networks keeps a connection that looks open and is dead.
    // The relay answers every ping at once, so silence means it is time for a new connection.
    function probe(ms = PONG_MS) {
      if (!ws) return;
      if (check && ms === PONG_MS) { again = true; return; }
      const asked = ws, before = count;
      if (ws.readyState === 1) ws.send('ping'); else if (Date.now() - heard < PONG_MS) return;
      clearTimeout(check);
      again = false;
      check = setTimeout(() => { check = 0; if (ws === asked && count === before) { drop(); start(); } else if (again) probe(); }, ms);
      if (check.unref) check.unref();
    }
    const beat = setInterval(() => probe(), PING_MS);
    if (beat.unref) beat.unref(); // in Node, a waiting link does not keep the tests open
    start();
    return {
      send(m) {
        outbox = outbox.then(async () => { const data = await seal(keys.out, m); if (ws && ws.readyState === 1) { ws.send(data); probe(); } }).catch(() => {});
        return outbox;
      },
      // Skips the wait, now that someone is looking.
      hurry() { if (!ws && !stopped) { delay = 1; start(); } else probe(3000); },
      stop() { stopped = true; clearInterval(beat); clearTimeout(check); clearTimeout(retry); drop(); },
    };
  }

  // Keeps `get()` and `put(state)` equal on both sides. `status(on)` is true once the other device has answered.
  // `name` is what this device is called. `named(name)` hears the name of the other one.
  function start({ link, role, name, get, put, status, dropped, named = () => {}, open }) {
    let on = false, sent = null;
    // A copy, because the page goes on changing its state in place and every change must show against this one.
    const keep = (state) => { sent = structuredClone(state); };
    const show = (v) => { if (v !== on) { on = v; status(on); } };
    const line = connect(link, role, {
      open,
      there() { keep(get()); line.send({ state: sent, all: true, name }); },
      gone() { show(false); },
      message(m) {
        if (m.bye) { stop(); dropped(); return; }
        if (m.name && typeof m.name === 'string') named(m.name.slice(0, 40));
        if (!m.state) return;
        const mine = get(), merged = L.merge(mine, m.state), gap = L.missing(merged, m.state, !!m.all);
        if (!L.same(mine, merged)) put(merged);
        keep(merged);
        if (gap) line.send({ state: gap });
        show(true);
      },
    });
    function stop() { line.stop(); show(false); }
    return {
      // Call after every change here. Only the days that changed travel.
      push() {
        const now = get();
        const gap = sent ? L.missing(now, sent, true) : now;
        keep(now);
        if (gap) line.send({ state: gap });
      },
      hurry: line.hurry,
      async forget() { await line.send({ bye: true }); setTimeout(stop, 400); },
      stop,
    };
  }

  // The PC shows a code and waits. The phone answers with a new secret, so a photo of the code is worthless later.
  function offer(host, done, open) {
    const link = { host, secret: secret() };
    const line = connect(link, 'pc', {
      open, there() {},
      async message(m) {
        if (!/^[A-Za-z0-9_-]{43}$/.test(m.pair || '')) return;
        await line.send({ paired: true });
        setTimeout(line.stop, 1500);
        done({ host, secret: m.pair });
      },
    });
    return { code: code(host, link.secret), stop: line.stop };
  }
  function accept(scanned, done, fail, open) {
    const once = parse(scanned);
    if (!once) { fail('That is not a HabitHell code.'); return; }
    const link = { host: once.host, secret: secret() };
    const late = setTimeout(() => { line.stop(); fail('Your PC did not answer. Show a new code and scan it again.'); }, 20000);
    const line = connect(once, 'phone', {
      open,
      there() { line.send({ pair: link.secret }); },
      message(m) { if (m.paired) { clearTimeout(late); line.stop(); done(link); } },
    });
  }

  root.Sync = { start, offer, accept, parse, secret, keysOf };
})(globalThis);
