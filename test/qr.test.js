const test = require('node:test');
const assert = require('node:assert');
require('../qr.js');

test('the pairing code fits and has the right frame', () => {
  const m = globalThis.Qr.encode('habithell://launchwick-relay.someone-long.workers.dev/' + 'A'.repeat(43));
  assert.equal(m.length, 37 + 4 * (m.length === 41));
  const corner = m.slice(0, 7).map((r) => r.slice(0, 7).map(Number).join(''));
  assert.deepEqual(corner, ['1111111', '1000001', '1011101', '1011101', '1011101', '1000001', '1111111']);
  assert.equal(globalThis.Qr.encode('x'.repeat(200)), null);
});
