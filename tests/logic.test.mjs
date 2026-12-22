// Headless logic test: stubs the DOM/canvas, loads the real game module,
// then plays the full escape chain in all three vault themes.
import assert from 'node:assert';

const ctxStub = new Proxy({}, {
  get: (t, k) => {
    if (k === 'createLinearGradient' || k === 'createRadialGradient')
      return () => ({ addColorStop() {} });
    if (k === 'measureText') return () => ({ width: 100 });
    return typeof k === 'string' ? () => {} : undefined;
  },
  set: () => true,
});
const canvasStub = {
  width: 0, height: 0, style: {},
  getContext: () => ctxStub,
  addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
};
globalThis.document = {
  getElementById: id => (id === 'game' ? canvasStub : { textContent: '' }),
  title: '',
};
globalThis.window = globalThis;
globalThis.location = { search: '' };
globalThis.addEventListener = () => {};
globalThis.requestAnimationFrame = () => {};
globalThis.performance = { now: () => 1000 };

await import('../game/src/main.js');
const V = globalThis.__vault;
assert.ok(V, 'test hook exposed');
assert.equal(V.HOTSPOTS.length, 20, '20 hotspots');
assert.equal(V.THEMES.length, 3, '3 vault themes');

const SYMBOLS = ['sun', 'moon', 'star', 'comet'];
for (let theme = 0; theme < 3; theme++) {
  V.applyTheme(theme);
  V.restart();
  const S = () => V.state;

  // locked door refuses, padlock refuses without key
  V.interact('door'); assert.equal(S().screen, 'room');
  V.interact('padlock'); assert.equal(S().locks.padlock, false);
  // plant refuses without trowel
  V.interact('plant'); assert.ok(!S().inv.includes('key'));
  // chain: drawer -> trowel+note, plant -> key, cat -> tag, shelf -> lens
  V.interact('drawer');
  assert.ok(S().inv.includes('trowel') && S().inv.includes('note'), 'drawer loot');
  V.interact('plant'); assert.ok(S().inv.includes('key'), 'key dug up');
  V.interact('cat'); assert.ok(S().inv.includes('tag'), 'collar tag');
  V.interact('shelf'); assert.ok(S().inv.includes('lens'), 'star lens');
  assert.equal(S().inv.length, 5, 'full inventory');
  // lock 1
  V.interact('padlock'); assert.equal(S().locks.padlock, true, 'padlock open');
  // lock 2: wrong code first, then the real star-count code
  V.interact('keypad'); assert.equal(S().screen, 'keypad');
  '0000'.split('').forEach(d => V.padKey(d)); V.padKey('OK');
  assert.equal(S().locks.keypad, false, 'wrong code rejected');
  assert.equal(S().wrong, 1);
  V.CODE.forEach(d => V.padKey(String(d))); V.padKey('OK');
  assert.equal(S().locks.keypad, true, 'keypad open with code ' + V.CODE.join(''));
  assert.equal(S().screen, 'room');
  // lock 3: wrong dial order, then note+tag order
  V.interact('dial'); assert.equal(S().screen, 'dial');
  S().dialWheels = [0, 0, 0]; V.dialSubmit();
  assert.equal(S().locks.dial, false, 'wrong dial rejected');
  S().dialWheels = V.DIAL_ORDER.map(s => SYMBOLS.indexOf(s));
  V.dialSubmit();
  assert.equal(S().locks.dial, true, 'dial open ' + V.DIAL_ORDER.join(','));
  // escape
  V.interact('door');
  assert.equal(S().screen, 'end', 'escaped theme ' + theme);
  console.log(`theme ${theme} ${V.THEMES[theme].name}: code=${V.CODE.join('')} dial=${V.DIAL_ORDER.join('>')} ESCAPED clicks=${S().clicks}`);
}
console.log('ALL LOGIC TESTS PASSED');
