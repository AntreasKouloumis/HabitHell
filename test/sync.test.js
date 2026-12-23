const test = require('node:test');
const assert = require('node:assert');
require('../logic.js');
require('../sync.js');
const L = globalThis.Logic, S = globalThis.Sync;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const now = new Date(2026, 11, 22, 9).getTime(), day = L.dayKey(now);
async function until(check) { for (let i = 0; i < 1500; i++) { if (check()) return; await wait(10); } assert.fail('Took too long'); }

// The relay in memory: the same rules as the real one, and it keeps what passes through.
function relay() {
  const rooms = {}, seen = [];
  const open = (url) => {
    const [, role, room] = /\/(pc|phone)\/([\w-]{22})$/.exec(url), r = rooms[room] = rooms[room] || {}, other = role === 'pc' ? 'phone' : 'pc';
    const ws = {
      readyState: 0,
      say(data) { setTimeout(() => ws.readyState === 1 && !ws.dead && ws.onmessage({ data })); },
      send(data) { if (ws.dead) return; if (data === 'ping') { ws.say('pong'); return; } seen.push(data); if (r[other]) r[other].say(data.buffer.slice(0)); },
      close(code) { if (ws.readyState === 3) return; ws.readyState = 3; if (r[role] === ws) { delete r[role]; if (r[other]) r[other].say('off'); } setTimeout(() => ws.onclose({ code })); },
    };
    setTimeout(() => {
      if (r[role]) r[role].close(4000);
      r[role] = ws; ws.readyState = 1;
      ws.say(r[other] ? 'on' : 'off');
      if (r[other]) r[other].say('on');
    });
    return ws;
  };
  return { open, seen, rooms };
}
function device(role, link, net, state) {
  const d = { state, on: false, dropped: false, puts: 0 };
  d.sync = S.start({ link, role, open: net.open, get: () => d.state, put: (s) => { d.state = s; d.puts++; }, status: (on) => { d.on = on; }, dropped: () => { d.dropped = true; } });
  // The page changes its state in place, so this does too.
  d.tick = (id) => { L.tick(d.state, now + d.puts, id, () => .9); d.sync.push(); };
  d.undo = (id) => { L.untick(d.state, day, id, now + d.puts); d.sync.push(); };
  return d;
}
const newLink = () => ({ host: 'relay.test', secret: S.secret() });

test('two devices meet, exchange both days and then every tick', async () => {
  const net = relay(), link = newLink();
  const a = L.freshState(now), b = L.freshState(now);
  L.tick(a, now, 'c0s0', () => .9); L.tick(b, now, 'c0s1', () => .9);
  const pc = device('pc', link, net, a), phone = device('phone', link, net, b);
  await until(() => pc.on && phone.on && L.same(pc.state, phone.state));
  assert.equal(pc.state.days[day].done, 2);
  phone.tick('c0s2');
  await until(() => L.ticksOf(pc.state, day).c0s2);
  const count = net.seen.length;
  await wait(80);
  assert.equal(net.seen.length, count, 'equal devices stay quiet');
  assert.equal(net.seen.some((d) => Buffer.from(d).toString('latin1').includes('Morning make bed')), false, 'the relay sees no habit');
  pc.sync.stop(); phone.sync.stop();
});

test('several ticks and undos in a row all arrive, in both directions', async () => {
  const net = relay(), link = newLink();
  const pc = device('pc', link, net, L.freshState(now)), phone = device('phone', link, net, L.freshState(now));
  await until(() => pc.on && phone.on);
  for (const [from, to] of [[pc, phone], [phone, pc]]) {
    for (const id of ['c0s0', 'c0s1']) { from.tick(id); await until(() => L.ticksOf(to.state, day)[id]); }
    for (const id of ['c0s1', 'c0s0']) { from.undo(id); await until(() => !L.ticksOf(to.state, day)[id]); }
    from.tick('c0s2'); from.undo('c0s2'); from.tick('c0s3');
    await until(() => L.same(from.state, to.state));
    from.undo('c0s3');
    await until(() => L.same(from.state, to.state) && !L.ticksOf(to.state, day).c0s3);
  }
  pc.sync.stop(); phone.sync.stop();
});

test('a device that was away catches up', async () => {
  const net = relay(), link = newLink();
  const pc = device('pc', link, net, L.freshState(now));
  pc.tick('c0s0');
  await wait(40);
  assert.equal(pc.on, false);
  const phone = device('phone', link, net, L.freshState(now));
  await until(() => L.ticksOf(phone.state, day).c0s0);
  phone.sync.stop();
  await until(() => !pc.on);
  pc.tick('c0s1');
  const back = device('phone', link, net, phone.state);
  await until(() => L.ticksOf(back.state, day).c0s1);
  pc.sync.stop(); back.sync.stop();
});

test('a phone whose connection died in its sleep gets the PC\'s change once it wakes', async () => {
  const net = relay(), link = newLink();
  const pc = device('pc', link, net, L.freshState(now)), phone = device('phone', link, net, L.freshState(now));
  await until(() => pc.on && phone.on);
  Object.values(net.rooms)[0].phone.dead = true;
  pc.tick('c0s0');
  await wait(100);
  assert.equal(!!L.ticksOf(phone.state, day).c0s0, false, 'the dead connection swallowed it');
  const from = Date.now();
  phone.sync.hurry();
  await until(() => L.ticksOf(phone.state, day).c0s0);
  assert.ok(Date.now() - from < 5000);
  pc.sync.stop(); phone.sync.stop();
});

test('a PC whose connection died sends its change again by itself', async () => {
  const net = relay(), link = newLink();
  const pc = device('pc', link, net, L.freshState(now)), phone = device('phone', link, net, L.freshState(now));
  await until(() => pc.on && phone.on);
  Object.values(net.rooms)[0].pc.dead = true;
  pc.tick('c0s0');
  await until(() => L.ticksOf(phone.state, day).c0s0);
  pc.sync.stop(); phone.sync.stop();
});

test('a scanned code pairs once and gives a new secret', async () => {
  const net = relay();
  let pc, phone, failed;
  const offer = S.offer('relay.test', (l) => { pc = l; }, net.open);
  S.accept(offer.code, (l) => { phone = l; }, (e) => { failed = e; }, net.open);
  await until(() => pc && phone);
  assert.deepEqual(pc, phone);
  assert.equal(offer.code.includes(pc.secret), false);
  S.accept('https://example.com', () => {}, (e) => { failed = e; }, net.open);
  assert.equal(failed, 'That is not a HabitHell code.');
  offer.stop();
});

test('a message with the wrong key changes nothing, and unpairing reaches the other side', async () => {
  const net = relay(), link = newLink();
  const pc = device('pc', link, net, L.freshState(now)), phone = device('phone', link, net, L.freshState(now));
  await until(() => pc.on && phone.on);
  const room = Object.values(net.rooms)[0], before = JSON.stringify(pc.state);
  room.pc.say(crypto.getRandomValues(new Uint8Array(200)).buffer);
  await wait(30);
  assert.equal(JSON.stringify(pc.state), before);
  phone.sync.forget();
  await until(() => pc.dropped);
  await wait(450);
  pc.sync.stop();
});

test('each device learns the name of the other', async () => {
  const net = relay(), link = newLink(), heard = {};
  const side = (role, name) => S.start({ link, role, name, open: net.open, get: () => L.freshState(now), put() {}, status() {}, dropped() {}, named: (n) => { heard[role] = n; } });
  const pc = side('pc', 'MSI'), phone = side('phone', 'x'.repeat(60));
  await until(() => heard.pc && heard.phone);
  assert.deepEqual(heard, { phone: 'MSI', pc: 'x'.repeat(40) });
  pc.stop(); phone.stop();
});
