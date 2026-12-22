// THE ASTRONOMER'S VAULT — a one-room escape game in a single frame.
// Search a lamplit observatory study, fill your inventory, and open all
// three locks on the great door: a brass padlock, a 4-digit keypad whose
// code is hidden in plain sight in the star chart, and a 3-wheel symbol
// dial whose order is split between a torn note and the cat's collar tag.
// Mouse: click hotspots / inventory. Keyboard: Tab cycles hotspots,
// Enter interacts, 0-9 type on the keypad, H hint, M mute, R restart.
'use strict';

const W = 1280, H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
canvas.width = W; canvas.height = H;

// ---------------------------------------------------------------- data
const SYMBOLS = ['sun', 'moon', 'star', 'comet'];
const SYM_GLYPH = { sun: '☀', moon: '☾', star: '★', comet: '☄' };
const ITEMS = {
  trowel: { name: 'Garden trowel', icon: '⛏', blurb: 'Good for digging in soft soil.' },
  note:   { name: 'Torn note', icon: '✉', blurb: 'Half a dial order, in shaky ink.' },
  key:    { name: 'Brass key', icon: '🗝', blurb: 'Heavy, warm, smells of earth.' },
  tag:    { name: 'Collar tag', icon: '◉', blurb: 'Engraved with one small symbol.' },
  lens:   { name: 'Star lens', icon: '◎', blurb: 'Makes faint stars blaze.' },
};
const HINTS = [
  'Start with the desk drawer — astronomers hoard useful clutter.',
  'Something glints in the plant pot, under the soil.',
  'Count the stars in each constellation on the star chart, left to right.',
  'The torn note names two dial symbols. The cat wears the third.',
  'Padlock wants the brass key. Keypad wants the star count. Dial wants the symbol order.',
];
// Hotspots: id, rect, label. Order is Tab order.
const HOTSPOTS = [
  ['shelf',   36, 118, 252, 442, 'Bookshelf — 214 star atlases'],
  ['window',  318, 96,  238, 252, 'Arched window — full moon'],
  ['chart',   584, 96,  300, 150, 'Star chart — four constellations'],
  ['clock',   912, 92,  104, 218, 'Pendulum clock'],
  ['board',   584, 262, 300, 92,  'Pinned notes & comet sketches'],
  ['desk',    540, 404, 360, 150, 'Oak desk'],
  ['drawer',  566, 452, 150, 62,  'Desk drawer'],
  ['lamp',    806, 330, 84,  110, 'Brass desk lamp'],
  ['scope',   430, 300, 190, 190, 'Telescope'],
  ['globe',   300, 420, 96,  130, 'Celestial globe'],
  ['plant',   918, 420, 96,  140, 'Potted moonfern'],
  ['rug',     380, 566, 430, 66,  'Woven star rug'],
  ['cat',     640, 548, 120, 70,  'Nix, the observatory cat'],
  ['chest',   150, 500, 150, 62,  'Cedar chest'],
  ['candle',  548, 378, 70,  74,  'Candle cluster'],
  ['teapot',  740, 398, 76,  52,  'Teapot — still warm'],
  ['padlock', 1062, 236, 92, 104, 'LOCK 1 · Brass padlock'],
  ['keypad',  1052, 352, 112, 128, 'LOCK 2 · Number keypad'],
  ['dial',    1052, 490, 112, 104, 'LOCK 3 · Symbol dial'],
  ['door',    1036, 92,  216, 508, 'The great vault door'],
];
let CODE = [7, 3, 9, 1];                      // stars per constellation (per theme)
let DIAL_ORDER = ['moon', 'star', 'comet'];   // note names two · tag the third

// ---------------------------------------------------------------- state
function freshState() {
  return {
    screen: 'room',            // room | keypad | dial | chart | note | end
    inv: [], selected: null,
    flags: {},                 // drawer, dug, catTag, lens, lampOn...
    locks: { padlock: false, keypad: false, dial: false },
    pad: '', dialWheels: [0, 0, 0], dialMsg: '',
    msg: 'Locked in! Open all 3 locks on the vault door. Click anything that glints.',
    msgT: 0, hintsUsed: 0, clicks: 0, wrong: 0,
    timeLeft: 600, startedAt: performance.now(), escapedAt: 0,
    hover: null, focusIdx: -1, shake: 0, flash: 0, muted: false,
    particles: [], log: [],
  };
}
let S = freshState();
const params = new URLSearchParams(location.search);

// ---------------------------------------------------------------- audio
let AC = null;
function beep(freq, dur = 0.12, type = 'sine', gain = 0.08, when = 0) {
  if (S.muted) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const t = AC.currentTime + when;
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur);
  } catch (e) { /* audio is decoration */ }
}
const sfx = {
  click: () => beep(660, 0.06, 'triangle', 0.05),
  pickup: () => { beep(880, 0.1, 'sine', 0.07); beep(1320, 0.14, 'sine', 0.06, 0.08); },
  unlock: () => { [523, 659, 784, 1046].forEach((f, i) => beep(f, 0.16, 'triangle', 0.08, i * 0.09)); },
  wrong: () => beep(160, 0.22, 'sawtooth', 0.06),
  meow: () => { beep(740, 0.16, 'sine', 0.07); beep(560, 0.2, 'sine', 0.07, 0.13); },
  win: () => { [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => beep(f, 0.3, 'triangle', 0.09, i * 0.13)); },
};

// ---------------------------------------------------------------- helpers
function say(text) {
  S.msg = text; S.msgT = performance.now();
  S.log.push(text); if (S.log.length > 6) S.log.shift();
  if (statusEl) statusEl.textContent = text;
}
function has(item) { return S.inv.includes(item); }
function give(item) {
  if (!has(item)) { S.inv.push(item); burst(640, 640, '#ffd76a', 14); }
  sfx.pickup();
}
function locksOpen() { return Object.values(S.locks).filter(Boolean).length; }
function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) S.particles.push({
    x, y, vx: (Math.random() - 0.5) * 5, vy: -Math.random() * 4 - 1,
    life: 1, color, r: 2 + Math.random() * 3,
  });
}
function openLock(name, x, y) {
  S.locks[name] = true; S.flash = 1; sfx.unlock(); burst(x, y, '#7dff9a', 42);
  if (locksOpen() === 3) say('ALL 3 LOCKS OPEN! The vault door swings wide — click the doorway to escape!');
  else say(`CLUNK! ${name} lock open — ${locksOpen()} of 3. ${3 - locksOpen()} to go.`);
}
function score() {
  const base = 1000 + Math.max(0, Math.floor(S.timeLeft)) * 2;
  return Math.max(50, base - S.hintsUsed * 75 - S.wrong * 40 - S.clicks * 2);
}

// ---------------------------------------------------------------- logic
function interact(id) {
  S.clicks++;
  const f = S.flags;
  switch (id) {
    case 'drawer':
      if (!f.drawer) {
        f.drawer = true; give('trowel'); give('note');
        say('Drawer: a garden trowel and a torn note. Note reads: “dial: ' + SYM_GLYPH[DIAL_ORDER[0]] + ' then ' + SYM_GLYPH[DIAL_ORDER[1]] + ' then…” — torn off!');
      } else say('Drawer is empty but for ink pots and string.');
      break;
    case 'plant':
      if (!f.dug && has('trowel')) {
        f.dug = true; give('key');
        say('You dig in the moonfern soil… a BRASS KEY! It was hidden in plain sight.');
      } else if (!f.dug) say('The soil looks freshly disturbed. You need something to dig with.');
      else say('Moonfern leaves shimmer silver-green. Nothing else buried here.');
      break;
    case 'cat':
      sfx.meow();
      if (!f.catTag) {
        f.catTag = true; give('tag');
        say('Nix purrs. Her collar tag is engraved with a ' + DIAL_ORDER[2] + ' ' + SYM_GLYPH[DIAL_ORDER[2]] + ' — the dial’s last symbol!');
      } else say('Nix slow-blinks at you. “You have everything you need,” she implies.');
      break;
    case 'chart': S.screen = 'chart'; sfx.click(); break;
    case 'board':
      say('Pinned notes: “Count what the chart shows, left to right. The sky keeps the code.”');
      break;
    case 'shelf':
      if (!f.lens) { f.lens = true; give('lens'); say('Between atlases: a star lens! The chart’s faint stars will blaze through it.'); }
      else say('214 atlases. One is titled “Doors: A Memoir”. Not helpful.');
      break;
    case 'scope':
      say(f.lens ? 'Through the lens, the moon’s craters spell nothing. But the chart stars look countable now.'
                : 'The telescope aims at the moon. Its eyepiece lens is missing…');
      break;
    case 'window': say('Full moon over rooftops. Freedom is three locks away.'); break;
    case 'clock': say('The pendulum ticks. It is always almost midnight in the vault.'); break;
    case 'lamp':
      f.lampOn = !f.lampOn; sfx.click();
      say(f.lampOn ? 'Lamp on — the room glows amber.' : 'Lamp off — moonlight takes over.');
      break;
    case 'desk': say('Star maps, a cold supper, and a note: “Back by dawn. Don’t touch the dial.”'); break;
    case 'globe': say('You spin the celestial globe. It stops, rudely, on “locked”.'); break;
    case 'rug': say('Under the rug: dust, and a chalk arrow pointing at the plant pot.'); break;
    case 'chest': say('Cedar chest: winter cloaks and a very judgmental moth.'); break;
    case 'candle': say('Candles gutter. One flame leans toward the star chart.'); break;
    case 'teapot': say('Chamomile. Whoever locked you in has manners.'); break;
    case 'padlock':
      if (S.locks.padlock) say('Padlock hangs open, defeated.');
      else if (has('key')) { openLock('padlock', 1108, 288); }
      else { sfx.wrong(); say('LOCK 1 · Brass padlock. It wants a brass key. Where would an astronomer bury one?'); }
      break;
    case 'keypad':
      if (S.locks.keypad) say('Keypad glows green: ACCEPTED.');
      else { S.screen = 'keypad'; S.pad = ''; sfx.click(); }
      break;
    case 'dial':
      if (S.locks.dial) say('Dial wheels rest on ' + DIAL_ORDER.map(s => SYM_GLYPH[s]).join(' ') + ', unlocked.');
      else { S.screen = 'dial'; S.dialMsg = ''; sfx.click(); }
      break;
    case 'door':
      if (locksOpen() === 3) escape();
      else say(`The vault door. ${locksOpen()} of 3 locks open — padlock, keypad, dial. All three, or no dawn.`);
      break;
    default: sfx.click();
  }
}
function escape() {
  S.screen = 'end'; S.escapedAt = performance.now(); sfx.win();
  for (let i = 0; i < 5; i++) burst(200 + i * 220, 240, ['#ffd76a', '#7dff9a', '#7ac7ff', '#ff9ad5'][i % 4], 46);
  say('YOU ESCAPED THE ASTRONOMER’S VAULT!');
}
function padKey(d) {
  if (d === 'C') { S.pad = ''; sfx.click(); return; }
  if (d === 'OK') {
    if (S.pad === CODE.join('')) { S.screen = 'room'; openLock('keypad', 1108, 416); }
    else {
      S.wrong++; S.shake = 1; sfx.wrong(); S.pad = '';
      say('Keypad buzzes red: WRONG CODE. Count the chart stars again.');
    }
    return;
  }
  if (S.pad.length < 4) { S.pad += d; beep(500 + Number(d) * 40, 0.07, 'square', 0.04); }
}
function dialSubmit() {
  const cur = S.dialWheels.map(i => SYMBOLS[i]);
  if (cur.join() === DIAL_ORDER.join()) { S.screen = 'room'; openLock('dial', 1108, 542); }
  else {
    S.wrong++; S.shake = 1; sfx.wrong();
    S.dialMsg = 'The wheels grind and reset… wrong order.';
    say('Dial: wrong symbol order. Note + collar tag hold the sequence.');
  }
}
function useHint() {
  const h = HINTS[Math.min(S.hintsUsed, HINTS.length - 1)];
  S.hintsUsed++; say('HINT: ' + h); beep(990, 0.12, 'sine', 0.06);
}

// ---------------------------------------------------------------- drawing
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function box(x, y, w, h, fill, stroke, r = 8) {
  rr(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
}
function text(str, x, y, size, color, align = 'left', weight = '700') {
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
function seeded(n) { let a = n; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function drawRoom(now) {
  // wall + wainscot + floor
  const wall = ctx.createLinearGradient(0, 64, 0, 540);
  wall.addColorStop(0, THEME.wall[0]); wall.addColorStop(1, THEME.wall[1]);
  ctx.fillStyle = wall; ctx.fillRect(0, 64, W, 476);
  ctx.fillStyle = 'rgba(255,215,106,0.10)';
  const rnd = seeded(42);
  for (let i = 0; i < 90; i++) { ctx.beginPath(); ctx.arc(rnd() * W, 70 + rnd() * 440, 1.6, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#4a2f1d'; ctx.fillRect(0, 512, W, 28);
  const floor = ctx.createLinearGradient(0, 540, 0, 640);
  floor.addColorStop(0, '#7a4b26'); floor.addColorStop(1, '#5a3517');
  ctx.fillStyle = floor; ctx.fillRect(0, 540, W, 100);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2;
  for (let i = 0; i <= 12; i++) { ctx.beginPath(); ctx.moveTo(i * 120 - 60, 540); ctx.lineTo(i * 150 - 160, 640); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(0, 578); ctx.lineTo(W, 578); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 612); ctx.lineTo(W, 612); ctx.stroke();

  drawShelf(); drawWindow(now); drawChart(584, 96, 300, 150, false);
  drawClock(now); drawBoard(); drawGlobe(); drawScope(); drawDesk(now);
  drawPlant(); drawRug(); drawCat(now); drawChest(); drawDoor(now);
  drawExtraDecor(now);
  // warm lamp glow
  const glow = ctx.createRadialGradient(848, 380, 10, 848, 380, 420);
  glow.addColorStop(0, 'rgba(255,190,90,0.34)'); glow.addColorStop(1, 'rgba(255,190,90,0)');
  ctx.fillStyle = glow; ctx.fillRect(400, 64, 700, 576);
}
function drawShelf() {
  box(36, 118, 252, 442, '#5a3a20', '#2e1c0e', 6);
  const cols = ['#b03a3a', '#2e6fb0', '#3a9e5f', '#c98a2d', '#7a4fb0', '#2da8a0', '#c25b7a', '#8a6d2d'];
  const rnd = seeded(7);
  for (let shelf = 0; shelf < 5; shelf++) {
    const y = 140 + shelf * 84;
    let x = 50;
    while (x < 262) {
      const bw = 14 + rnd() * 16, bh = 52 + rnd() * 18;
      ctx.fillStyle = cols[Math.floor(rnd() * cols.length)];
      ctx.fillRect(x, y + 66 - bh, bw, bh);
      ctx.fillStyle = 'rgba(255,230,160,0.85)';
      ctx.fillRect(x + 3, y + 66 - bh + 8, bw - 6, 3);
      ctx.fillRect(x + 3, y + 66 - bh + 16, bw - 6, 3);
      x += bw + 3;
    }
    ctx.fillStyle = '#3d2712'; ctx.fillRect(44, y + 66, 236, 8);
  }
  text('STAR ATLASES', 162, 132, 15, '#ffd76a', 'center');
}
function drawWindow(now) {
  box(318, 96, 238, 252, '#0a1430', '#6b4a26', 90);
  const rnd = seeded(99);
  ctx.fillStyle = '#cfe4ff';
  for (let i = 0; i < 46; i++) { ctx.beginPath(); ctx.arc(336 + rnd() * 202, 112 + rnd() * 220, 1 + rnd() * 1.8, 0, 7); ctx.fill(); }
  ctx.beginPath(); ctx.arc(486, 158, 34, 0, 7); ctx.fillStyle = '#f6ead0'; ctx.fill();
  ctx.beginPath(); ctx.arc(472, 148, 7, 0, 7); ctx.arc(498, 170, 5, 0, 7); ctx.fillStyle = '#ddcdaa'; ctx.fill();
  ctx.strokeStyle = '#6b4a26'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(437, 96); ctx.lineTo(437, 348); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(318, 222); ctx.lineTo(556, 222); ctx.stroke();
  ctx.fillStyle = '#101c3f';
  ctx.beginPath(); ctx.moveTo(318, 348); ctx.lineTo(370, 300); ctx.lineTo(430, 348); ctx.lineTo(500, 306); ctx.lineTo(556, 348); ctx.closePath(); ctx.fill();
  // curtains
  ctx.fillStyle = '#7a2440';
  ctx.beginPath(); ctx.moveTo(318, 96); ctx.quadraticCurveTo(366, 220, 340, 348); ctx.lineTo(318, 348); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(556, 96); ctx.quadraticCurveTo(508, 220, 534, 348); ctx.lineTo(556, 348); ctx.closePath(); ctx.fill();
}
function constellation(x, y, w, h, count, seedN, big) {
  // Stars sit on a shuffled grid so none overlap: the count IS the code,
  // so every star must be individually countable at a glance.
  const rnd = seeded(seedN), pts = [];
  const cols = Math.ceil(Math.sqrt(count * w / h)), rows = Math.ceil(count / cols);
  const cells = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push([c, r]);
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  for (let i = 0; i < count; i++) {
    const [c, r] = cells[i];
    pts.push([x + (c + 0.5) * w / cols + (rnd() - 0.5) * w / cols * 0.36,
              y + (r + 0.5) * h / rows + (rnd() - 0.5) * h / rows * 0.36]);
  }
  ctx.strokeStyle = 'rgba(160,200,255,0.75)'; ctx.lineWidth = big ? 2.4 : 1.4;
  ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
  pts.forEach(p => {
    ctx.beginPath(); ctx.arc(p[0], p[1], big ? 6 : 3.6, 0, 7);
    ctx.fillStyle = '#ffe98a'; ctx.fill();
    ctx.strokeStyle = '#fff6d8'; ctx.lineWidth = 1.4; ctx.stroke();
  });
}
function drawChart(x, y, w, h, big) {
  box(x, y, w, h, '#12244d', '#c9a24a', 8);
  text(THEME.chartTitle, x + w / 2, y + (big ? 30 : 20), big ? 26 : 16, '#ffd76a', 'center');
  const names = ['LYRA', 'CYGNUS', 'ORION', 'VELA'];
  for (let i = 0; i < 4; i++) {
    const cw = w / 4, cx = x + i * cw;
    if (i) { ctx.strokeStyle = 'rgba(201,162,74,0.5)'; ctx.beginPath(); ctx.moveTo(cx, y + 34); ctx.lineTo(cx, y + h - 26); ctx.stroke(); }
    constellation(cx, y + (big ? 46 : 34), cw, h - (big ? 96 : 66), CODE[i], 100 + i * 17, big);
    text(names[i], cx + cw / 2, y + h - (big ? 24 : 14), big ? 19 : 12, '#bcd6ff', 'center');
  }
}
function drawClock(now) {
  box(912, 92, 104, 218, '#5a3a20', '#2e1c0e', 10);
  ctx.beginPath(); ctx.arc(964, 146, 40, 0, 7); ctx.fillStyle = '#f3e5c3'; ctx.fill();
  ctx.strokeStyle = '#2e1c0e'; ctx.lineWidth = 4; ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    ctx.beginPath(); ctx.arc(964 + Math.sin(a) * 31, 146 - Math.cos(a) * 31, 2.6, 0, 7);
    ctx.fillStyle = '#2e1c0e'; ctx.fill();
  }
  ctx.strokeStyle = '#2e1c0e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(964, 146); ctx.lineTo(964 + 18, 146 - 16); ctx.stroke();
  ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(964, 146); ctx.lineTo(964 - 4, 146 - 28); ctx.stroke();
  const swing = Math.sin(now / 520) * 0.42;
  ctx.strokeStyle = '#c9a24a'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(964, 196);
  ctx.lineTo(964 + Math.sin(swing) * 78, 196 + Math.cos(swing) * 78); ctx.stroke();
  ctx.beginPath(); ctx.arc(964 + Math.sin(swing) * 84, 196 + Math.cos(swing) * 84, 13, 0, 7);
  ctx.fillStyle = '#ffd76a'; ctx.fill(); ctx.strokeStyle = '#8a6d2d'; ctx.stroke();
}
function drawBoard() {
  box(584, 262, 300, 92, '#8a6a42', '#5a3f22', 6);
  const notes = [['count the', 'chart →'], ['☾ ★ …', 'dial?'], ['feed Nix!', ''], ['comet', 'returns']];
  notes.forEach((n, i) => {
    const x = 598 + i * 72;
    ctx.save(); ctx.translate(x + 30, 308); ctx.rotate((i % 2 ? -1 : 1) * 0.05);
    box(-30, -36, 60, 72, i === 1 ? '#ffe9a8' : '#f6efdc', '#b09a6a', 3);
    text(n[0], 0, -12, 13, '#333', 'center'); text(n[1], 0, 8, 13, '#333', 'center');
    ctx.beginPath(); ctx.arc(0, -30, 4, 0, 7); ctx.fillStyle = '#c23a3a'; ctx.fill();
    ctx.restore();
  });
}
function drawGlobe() {
  ctx.strokeStyle = '#c9a24a'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(348, 478, 42, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.arc(348, 478, 42, 0, 7); ctx.fillStyle = '#1c3f7a'; ctx.fill();
  const rnd = seeded(5); ctx.fillStyle = '#ffe98a';
  for (let i = 0; i < 22; i++) { ctx.beginPath(); ctx.arc(318 + rnd() * 60, 448 + rnd() * 60, 2, 0, 7); ctx.fill(); }
  ctx.strokeStyle = 'rgba(160,200,255,0.6)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.ellipse(348, 478, 18, 42, 0, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(348, 478, 42, 15, 0, 0, 7); ctx.stroke();
  ctx.fillStyle = '#5a3a20'; ctx.fillRect(338, 520, 20, 22);
  ctx.fillRect(316, 540, 64, 10);
}
function drawScope() {
  ctx.save(); ctx.translate(520, 392); ctx.rotate(-0.62);
  box(-16, -128, 34, 150, '#b08a3a', '#6e5320', 10);
  box(-20, -142, 42, 26, '#7a5c22', '#4a380f', 8);
  box(-11, 18, 24, 30, '#3a3f4a', '#171a20', 6);
  ctx.restore();
  ctx.strokeStyle = '#4a3420'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  [[520, 402, 462, 540], [520, 402, 528, 540], [520, 402, 588, 540]].forEach(l => {
    ctx.beginPath(); ctx.moveTo(l[0], l[1]); ctx.lineTo(l[2], l[3]); ctx.stroke();
  });
}
function drawDesk(now) {
  box(540, 432, 360, 20, '#6e4525', '#3d2712', 4);
  box(552, 452, 336, 102, '#5a3a20', '#2e1c0e', 6);
  // drawer
  box(566, 462, 150, 52, S.flags.drawer ? '#3d2712' : '#6e4525', '#c9a24a', 5);
  if (S.flags.drawer) { ctx.fillStyle = '#241605'; ctx.fillRect(576, 472, 130, 34); }
  ctx.beginPath(); ctx.arc(641, 488, 8, 0, 7); ctx.fillStyle = '#ffd76a'; ctx.fill();
  text('DRAWER', 641, 530, 12, '#e8cf9a', 'center');
  // papers, books, teapot, candles
  ctx.save(); ctx.translate(686, 420); ctx.rotate(-0.08); box(-52, -14, 104, 28, '#f6efdc', '#b09a6a', 2); ctx.restore();
  ctx.save(); ctx.translate(694, 414); ctx.rotate(0.1); box(-44, -12, 88, 24, '#e9dfc6', '#b09a6a', 2);
  text('☾ ★ ☄ ?', 0, 0, 15, '#555', 'center'); ctx.restore();
  ['#b03a3a', '#2e6fb0', '#3a9e5f'].forEach((c, i) => box(730, 424 - i * 13, 62, 12, c, '#222', 2));
  ctx.beginPath(); ctx.arc(778, 424, 19, 0, 7); ctx.fillStyle = '#2da8a0'; ctx.fill();
  ctx.fillStyle = '#2da8a0'; ctx.fillRect(792, 410, 18, 7);
  [556, 576, 596].forEach((x, i) => {
    const hh = 34 + i * 9;
    box(x, 452 - hh, 13, hh, '#f3e5c3', '#b09a6a', 3);
    const fl = Math.sin(now / 130 + i * 2) * 2;
    ctx.beginPath(); ctx.ellipse(x + 6 + fl, 444 - hh, 5, 10, 0, 0, 7);
    ctx.fillStyle = '#ffb84a'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 6 + fl, 447 - hh, 2.4, 5, 0, 0, 7);
    ctx.fillStyle = '#fff3b0'; ctx.fill();
  });
  // lamp
  ctx.strokeStyle = '#8a6d2d'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(848, 438); ctx.lineTo(848, 372); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(822, 438); ctx.lineTo(874, 438); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(816, 372); ctx.lineTo(880, 372); ctx.lineTo(864, 332); ctx.lineTo(832, 332); ctx.closePath();
  ctx.fillStyle = S.flags.lampOn === false ? '#5a6a7a' : '#ffb84a'; ctx.fill();
  ctx.strokeStyle = '#8a6d2d'; ctx.lineWidth = 3; ctx.stroke();
}
function drawPlant() {
  ctx.beginPath(); ctx.moveTo(934, 500); ctx.lineTo(1000, 500); ctx.lineTo(990, 560); ctx.lineTo(944, 560); ctx.closePath();
  ctx.fillStyle = '#b05a35'; ctx.fill(); ctx.strokeStyle = '#6e3418'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#3a2413'; ctx.beginPath(); ctx.ellipse(967, 500, 33, 8, 0, 0, 7); ctx.fill();
  for (let i = 0; i < 11; i++) {
    const a = -Math.PI / 2 + (i - 5) * 0.3, len = 52 + (i % 3) * 18;
    ctx.strokeStyle = i % 2 ? '#3a9e5f' : '#57c47e'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(967, 498);
    ctx.quadraticCurveTo(967 + Math.cos(a) * len * 0.6, 498 + Math.sin(a) * len * 0.7,
      967 + Math.cos(a) * len, 498 + Math.sin(a) * len + 16); ctx.stroke();
  }
  if (!S.flags.dug) { text('✦', 967, 492, 20, '#ffd76a', 'center'); }
}
function drawRug() {
  ctx.beginPath(); ctx.ellipse(595, 600, 230, 34, 0, 0, 7);
  ctx.fillStyle = '#6e2440'; ctx.fill(); ctx.strokeStyle = '#c9a24a'; ctx.lineWidth = 4; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(595, 600, 180, 24, 0, 0, 7);
  ctx.strokeStyle = 'rgba(255,215,106,0.65)'; ctx.lineWidth = 2.4; ctx.stroke();
  text('★  ☾  ★  ☀  ★  ☾  ★', 595, 600, 20, '#ffd76a', 'center');
}
function drawCat(now) {
  const bob = Math.sin(now / 700) * 2;
  ctx.fillStyle = '#2b2f3a';
  ctx.beginPath(); ctx.ellipse(700, 588 + bob, 52, 26, 0, 0, 7); ctx.fill();       // body
  ctx.beginPath(); ctx.arc(648, 572 + bob, 24, 0, 7); ctx.fill();                  // head
  [[632, 552], [660, 550]].forEach(p => {                                            // ears
    ctx.beginPath(); ctx.moveTo(p[0] - 9, p[1] + 8); ctx.lineTo(p[0], p[1] - 12); ctx.lineTo(p[0] + 10, p[1] + 8); ctx.closePath(); ctx.fill();
  });
  const wag = Math.sin(now / 380) * 12;
  ctx.strokeStyle = '#2b2f3a'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(748, 592 + bob);
  ctx.quadraticCurveTo(786, 566 + wag, 778, 532 + wag); ctx.stroke();
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.arc(640, 570 + bob, 3.4, 0, 7); ctx.arc(656, 570 + bob, 3.4, 0, 7); ctx.fill();
  ctx.strokeStyle = '#c23a3a'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(648, 584 + bob, 17, 0.3, Math.PI - 0.3); ctx.stroke();  // collar
  if (!S.flags.catTag) { ctx.beginPath(); ctx.arc(648, 602 + bob, 7, 0, 7); ctx.fillStyle = '#ffd76a'; ctx.fill(); }
  text('Nix', 800, 588, 14, '#ffe9a8', 'center');
}
function drawChest() {
  box(150, 500, 150, 62, '#6e4525', '#3d2712', 8);
  box(150, 500, 150, 20, '#7d5230', '#3d2712', 8);
  [168, 268].forEach(x => { ctx.fillStyle = '#3a3f4a'; ctx.fillRect(x, 500, 14, 62); });
  box(212, 520, 26, 26, '#c9a24a', '#6e5320', 4);
  text('✦', 225, 534, 16, '#3d2712', 'center');
}
function drawDoor(now) {
  const open = locksOpen() === 3;
  box(1036, 92, 216, 508, '#3d2712', '#c9a24a', 26);
  if (open) {
    const g = ctx.createLinearGradient(1052, 108, 1236, 584);
    g.addColorStop(0, '#ffe9a8'); g.addColorStop(1, '#ffb84a');
    box(1052, 108, 184, 476, g, null, 18);
    text('☀ DAWN ☀', 1144, 250, 30, '#7a4a00', 'center');
    text('click to escape →', 1144, 300, 19, '#7a4a00', 'center');
    text('☾ ★ ☄', 1144, 420, 34, '#a86e00', 'center');
    return;
  }
  box(1052, 108, 184, 476, '#27407a', '#16264d', 18);
  ctx.strokeStyle = 'rgba(201,162,74,0.55)'; ctx.lineWidth = 3;
  [150, 330].forEach(y => { rr(1072, y, 144, 150, 14); ctx.stroke(); });
  text('VAULT', 1144, 132, 22, '#ffd76a', 'center');
  // great moon emblem filling the upper panel
  ctx.beginPath(); ctx.arc(1144, 196, 34, 0, 7);
  ctx.fillStyle = '#f6ead0'; ctx.fill(); ctx.strokeStyle = '#c9a24a'; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.arc(1158, 186, 28, 0, 7); ctx.fillStyle = '#27407a'; ctx.fill();
  text('★', 1096, 178, 20, '#ffe98a', 'center');
  text('★', 1196, 214, 16, '#ffe98a', 'center');
  text('THREE LOCKS', 1144, 244, 14, '#bcd6ff', 'center');
  // lock 1 padlock, centred on the door
  ctx.strokeStyle = '#d8dee8'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.arc(1144, 284, 22, Math.PI, 0); ctx.stroke();
  box(1110, 284, 68, 46, S.locks.padlock ? '#57c47e' : '#c9a24a', '#6e5320', 10);
  text(S.locks.padlock ? '✓' : '🗝', 1144, 308, 26, '#2e1c0e', 'center');
  text('1 · PADLOCK', 1144, 338, 15, '#ffe9a8', 'center');
  // lock 2 keypad mini
  box(1078, 356, 132, 112, '#141a28', '#c9a24a', 10);
  box(1090, 366, 108, 26, S.locks.keypad ? '#1d5c34' : '#0d2b3a', null, 5);
  text(S.locks.keypad ? '✓ OPEN' : '• • • •', 1144, 380, 17, S.locks.keypad ? '#7dff9a' : '#7ac7ff', 'center');
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++)
    box(1092 + c * 38, 400 + r * 22, 30, 17, '#2b3550', '#54648c', 4);
  text('2 · KEYPAD', 1144, 484, 15, '#ffe9a8', 'center');
  // lock 3 dial mini
  box(1078, 496, 132, 88, '#141a28', '#c9a24a', 10);
  S.dialWheels.forEach((wi, i) => {
    ctx.beginPath(); ctx.arc(1106 + i * 38, 532, 17, 0, 7);
    ctx.fillStyle = S.locks.dial ? '#1d5c34' : '#2b3550'; ctx.fill();
    ctx.strokeStyle = '#c9a24a'; ctx.lineWidth = 2.4; ctx.stroke();
    text(SYM_GLYPH[SYMBOLS[wi]], 1106 + i * 38, 533, 19, '#ffd76a', 'center');
  });
  text('3 · DIAL', 1144, 572, 15, '#ffe9a8', 'center');
}

// ---------------------------------------------------------------- HUD
function drawHUD(now) {
  box(0, 0, W, 64, '#101736', '#c9a24a', 0);
  text('🔭 ' + THEME.name, 18, 24, 23, '#ffd76a');
  text(THEME.sub, 18, 48, 14, '#bcd6ff', 'left', '400');
  // locks progress
  const names = [['padlock', '🗝 PADLOCK'], ['keypad', '⌨ KEYPAD'], ['dial', '☾ DIAL']];
  names.forEach((n, i) => {
    const x = 470 + i * 150;
    box(x, 10, 140, 44, S.locks[n[0]] ? '#1d5c34' : '#232c52', S.locks[n[0]] ? '#7dff9a' : '#54648c', 10);
    text((S.locks[n[0]] ? '✓ ' : '🔒 ') + n[1], x + 70, 33, 16, S.locks[n[0]] ? '#b6ffc9' : '#dbe6ff', 'center');
  });
  const t = Math.max(0, Math.ceil(S.timeLeft));
  const mm = String(Math.floor(t / 60)).padStart(2, '0'), ss = String(t % 60).padStart(2, '0');
  box(932, 10, 118, 44, t < 60 ? '#5c1d1d' : '#232c52', '#54648c', 10);
  text('⏳ ' + mm + ':' + ss, 991, 33, 21, t < 60 ? '#ffb0b0' : '#fff', 'center');
  box(1062, 10, 96, 44, '#7a4a00', '#ffd76a', 10);
  text('💡 HINT', 1110, 33, 17, '#ffe9a8', 'center');
  box(1168, 10, 96, 44, '#232c52', '#54648c', 10);
  text(S.muted ? '🔇 MUTED' : '🔊 SOUND', 1216, 33, 15, '#dbe6ff', 'center');
  // message strip + inventory
  box(0, 640, W, 80, '#101736', '#c9a24a', 0);
  text('🎒 INVENTORY', 18, 660, 15, '#ffd76a');
  const slots = 6;
  for (let i = 0; i < slots; i++) {
    const x = 18 + i * 92, item = S.inv[i];
    box(x, 672, 84, 42, item ? '#2b3550' : '#171f3d', S.selected === item && item ? '#ffd76a' : '#3a4670', 9);
    if (item) {
      text(ITEMS[item].icon, x + 20, 694, 24, '#fff', 'center');
      text(ITEMS[item].name.split(' ').pop(), x + 54, 694, 13, '#ffe9a8', 'center');
    } else text('·', x + 42, 694, 20, '#3a4670', 'center');
  }
  // speech / objective panel right of inventory
  box(584, 648, 678, 64, '#f6efdc', '#c9a24a', 10);
  wrapText(S.msg, 602, 664, 646, 17, '#2b2118', 2);
  // hover tooltip
  if (S.hover && S.screen === 'room') {
    const hs = HOTSPOTS.find(h => h[0] === S.hover);
    if (hs) {
      ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 3; ctx.setLineDash([8, 6]);
      rr(hs[1], hs[2], hs[3], hs[4], 10); ctx.stroke(); ctx.setLineDash([]);
      const label = hs[5];
      ctx.font = '700 17px Georgia, serif';
      const tw = ctx.measureText(label).width + 26;
      const tx = Math.min(W - tw - 8, Math.max(8, hs[1] + hs[3] / 2 - tw / 2));
      const ty = hs[2] > 150 ? hs[2] - 42 : hs[2] + hs[4] + 8;
      box(tx, ty, tw, 34, 'rgba(10,14,34,0.92)', '#ffd76a', 9);
      text(label, tx + tw / 2, ty + 18, 17, '#ffe9a8', 'center');
    }
  }
  if (S.focusIdx >= 0 && S.screen === 'room') {
    const hs = HOTSPOTS[S.focusIdx];
    ctx.strokeStyle = '#7ac7ff'; ctx.lineWidth = 3.4;
    rr(hs[1] - 3, hs[2] - 3, hs[3] + 6, hs[4] + 6, 12); ctx.stroke();
  }
}
function wrapText(str, x, y, maxW, size, color, maxLines) {
  ctx.font = `700 ${size}px Georgia, serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const words = str.split(' '); let line = '', lines = [];
  for (const w of words) {
    if (ctx.measureText(line + ' ' + w).width > maxW && line) { lines.push(line); line = w; }
    else line = line ? line + ' ' + w : w;
  }
  if (line) lines.push(line);
  lines.slice(0, maxLines).forEach((l, i) => { ctx.fillStyle = color; ctx.fillText(l, x, y + i * (size + 5)); });
}

// ---------------------------------------------------------------- panels
function dimPanel(w, h, title) {
  ctx.fillStyle = 'rgba(6,8,22,0.72)'; ctx.fillRect(0, 0, W, H);
  const x = (W - w) / 2, y = (H - h) / 2;
  const sh = S.shake > 0 ? Math.sin(performance.now() / 28) * 7 * S.shake : 0;
  box(x + sh, y, w, h, '#18224a', '#ffd76a', 18);
  text(title, W / 2 + sh, y + 38, 27, '#ffd76a', 'center');
  box(x + w - 52 + sh, y + 14, 38, 38, '#5c1d1d', '#ffb0b0', 9);
  text('✕', x + w - 33 + sh, y + 34, 20, '#fff', 'center');
  return [x + sh, y];
}
function drawKeypad() {
  const [x, y] = dimPanel(440, 560, '⌨ LOCK 2 · KEYPAD');
  text('Enter the 4-digit star code', W / 2, y + 74, 18, '#bcd6ff', 'center', '400');
  box(x + 70, y + 96, 300, 62, '#0d2b3a', '#7ac7ff', 10);
  text(S.pad ? S.pad.split('').join(' ') : '_ _ _ _', W / 2, y + 128, 38, '#aee6ff', 'center');
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK'];
  keys.forEach((k, i) => {
    const kx = x + 70 + (i % 3) * 104, ky = y + 178 + Math.floor(i / 3) * 82;
    box(kx, ky, 92, 70, k === 'OK' ? '#1d5c34' : k === 'C' ? '#5c1d1d' : '#2b3550',
      k === 'OK' ? '#7dff9a' : '#54648c', 12);
    text(k, kx + 46, ky + 36, 30, '#fff', 'center');
  });
  text('clue: count the chart stars, left → right', W / 2, y + 530, 16, '#ffe9a8', 'center', '400');
}
function drawDial() {
  const [x, y] = dimPanel(640, 500, '☾ LOCK 3 · SYMBOL DIAL');
  text('Click a wheel to turn it. Set the true order, then pull the lever.', W / 2, y + 76, 18, '#bcd6ff', 'center', '400');
  S.dialWheels.forEach((wi, i) => {
    const cx = x + 140 + i * 180, cy = y + 230;
    ctx.beginPath(); ctx.arc(cx, cy, 78, 0, 7);
    ctx.fillStyle = '#2b3550'; ctx.fill(); ctx.strokeStyle = '#c9a24a'; ctx.lineWidth = 6; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 58, 0, 7); ctx.strokeStyle = '#54648c'; ctx.lineWidth = 3; ctx.stroke();
    text(SYM_GLYPH[SYMBOLS[wi]], cx, cy + 2, 64, '#ffd76a', 'center');
    text(SYMBOLS[wi].toUpperCase(), cx, cy + 108, 17, '#bcd6ff', 'center');
    text('▲', cx, cy - 96, 20, '#7ac7ff', 'center');
  });
  box(x + 170, y + 386, 300, 58, '#7a4a00', '#ffd76a', 12);
  text('⚙ PULL THE LEVER', W / 2, y + 416, 22, '#ffe9a8', 'center');
  if (S.dialMsg) text(S.dialMsg, W / 2, y + 470, 17, '#ffb0b0', 'center');
  else text(has('note') || has('tag') ? 'your clues: torn note + collar tag' : 'you have no dial clues yet — search the room',
    W / 2, y + 470, 16, '#ffe9a8', 'center', '400');
}
function drawChartZoom() {
  const [x, y] = dimPanel(920, 520, '✦ THE STAR CHART — hidden in plain sight ✦');
  drawChart(x + 40, y + 84, 840, 320, true);
  text(S.flags.lens ? 'Through the star lens every star blazes. Count each constellation, left to right — that is the keypad code.'
                    : 'Four constellations. Count the stars in each, left to right — that is the keypad code.',
    W / 2, y + 446, 19, '#ffe9a8', 'center', '400');
  text('click anywhere to step back', W / 2, y + 482, 15, '#bcd6ff', 'center', '400');
}
function drawEnd(now) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2c4a8a'); g.addColorStop(0.55, '#c96a3a'); g.addColorStop(1, '#ffb84a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // fading stars, dawn clouds, birds, observatory dome silhouette
  const srnd = seeded(31); ctx.fillStyle = 'rgba(255,240,200,0.8)';
  for (let i = 0; i < 70; i++) { ctx.beginPath(); ctx.arc(srnd() * W, srnd() * 260, 1.6, 0, 7); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,210,170,0.55)';
  [[170, 150, 130], [1080, 120, 160], [240, 300, 100], [1040, 300, 120], [640, 84, 90]].forEach(c => {
    ctx.beginPath(); ctx.ellipse(c[0], c[1], c[2], 22, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(c[0] + 40, c[1] - 16, c[2] * 0.55, 18, 0, 0, 7); ctx.fill();
  });
  ctx.strokeStyle = '#1d2850'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  [[300, 210], [360, 240], [940, 200], [1000, 236], [880, 160]].forEach(b => {
    ctx.beginPath(); ctx.moveTo(b[0] - 14, b[1]); ctx.quadraticCurveTo(b[0] - 4, b[1] - 9, b[0], b[1]);
    ctx.quadraticCurveTo(b[0] + 4, b[1] - 9, b[0] + 14, b[1]); ctx.stroke();
  });
  ctx.beginPath(); ctx.arc(640, 520, 96, 0, 7); ctx.fillStyle = '#ffe9a8'; ctx.fill();
  ctx.fillStyle = '#1d2850';
  ctx.beginPath(); ctx.moveTo(0, 720); ctx.lineTo(0, 560); ctx.lineTo(180, 500); ctx.lineTo(330, 560);
  ctx.lineTo(520, 490); ctx.lineTo(700, 565); ctx.lineTo(900, 500); ctx.lineTo(1080, 560);
  ctx.lineTo(1280, 505); ctx.lineTo(1280, 720); ctx.closePath(); ctx.fill();
  const rnd = seeded(3); ctx.fillStyle = '#ffd76a';
  for (let i = 0; i < 60; i++) ctx.fillRect(rnd() * W, 540 + rnd() * 160, 5, 7);
  // observatory dome + telescope silhouette on the left roofline
  ctx.fillStyle = '#141d3d';
  ctx.fillRect(96, 470, 170, 130);
  ctx.beginPath(); ctx.arc(181, 470, 86, Math.PI, 0); ctx.fill();
  ctx.save(); ctx.translate(215, 420); ctx.rotate(-0.7);
  ctx.fillRect(-11, -95, 22, 105); ctx.restore();
  ctx.fillStyle = '#ffd76a';
  [[130, 520], [180, 545], [226, 518]].forEach(wp => ctx.fillRect(wp[0], wp[1], 13, 17));
  box(290, 70, 700, 330, 'rgba(13,18,44,0.96)', '#ffd76a', 20);
  text('☀ YOU ESCAPED! ☀', 640, 128, 46, '#ffd76a', 'center');
  text(THEME.name.charAt(0) + THEME.name.slice(1).toLowerCase() + ' gives up its dawn.', 640, 172, 20, '#bcd6ff', 'center', '400');
  const used = Math.floor((S.escapedAt - S.startedAt) / 1000);
  const rows = [
    ['⏳ Time', Math.floor(used / 60) + 'm ' + (used % 60) + 's'],
    ['🖱 Clicks', S.clicks], ['💡 Hints used', S.hintsUsed],
    ['✖ Wrong codes', S.wrong], ['🏆 SCORE', score()],
  ];
  rows.forEach((r, i) => {
    text(r[0], 430, 222 + i * 34, 20, '#dbe6ff');
    text(String(r[1]), 850, 222 + i * 34, 21, '#ffe9a8', 'right');
  });
  box(400, 428, 230, 62, '#1d5c34', '#7dff9a', 14);
  text('↻ PLAY AGAIN (R)', 515, 460, 21, '#b6ffc9', 'center');
  box(650, 428, 230, 62, '#7a4a00', '#ffd76a', 14);
  text('✦ NEXT VAULT (T)', 765, 460, 21, '#ffe9a8', 'center');
  text('Nix follows you out. Obviously.  ·  3 vaults to escape in all', 640, 528, 18, '#fff', 'center', '400');
}

// ---------------------------------------------------------------- input
function toGame(e) {
  const r = canvas.getBoundingClientRect();
  return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height];
}
function hotspotAt(x, y) {
  // door is last/biggest: check specific locks before it via list order,
  // so scan in list order but skip door until the end.
  for (const h of HOTSPOTS) {
    if (h[0] === 'door') continue;
    if (x >= h[1] && x <= h[1] + h[3] && y >= h[2] && y <= h[2] + h[4]) return h[0];
  }
  const d = HOTSPOTS.find(h => h[0] === 'door');
  if (x >= d[1] && x <= d[1] + d[3] && y >= d[2] && y <= d[2] + d[4]) return 'door';
  return null;
}
canvas.addEventListener('pointermove', e => {
  const [x, y] = toGame(e);
  S.hover = S.screen === 'room' ? hotspotAt(x, y) : null;
});
canvas.addEventListener('pointerdown', e => {
  const [x, y] = toGame(e);
  if (S.screen === 'end') {
    if (x > 400 && x < 630 && y > 428 && y < 490) restart();
    else if (x > 650 && x < 880 && y > 428 && y < 490) nextVault();
    return;
  }
  if (S.screen === 'chart') { S.screen = 'room'; sfx.click(); return; }
  if (S.screen === 'keypad') {
    const px = (W - 440) / 2, py = (H - 560) / 2;
    if (x > px + 388 && x < px + 426 && y > py + 14 && y < py + 52) { S.screen = 'room'; return; }
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK'];
    keys.forEach((k, i) => {
      const kx = px + 70 + (i % 3) * 104, ky = py + 178 + Math.floor(i / 3) * 82;
      if (x >= kx && x <= kx + 92 && y >= ky && y <= ky + 70) padKey(k);
    });
    return;
  }
  if (S.screen === 'dial') {
    const px = (W - 640) / 2, py = (H - 500) / 2;
    if (x > px + 588 && x < px + 626 && y > py + 14 && y < py + 52) { S.screen = 'room'; return; }
    S.dialWheels.forEach((wi, i) => {
      const cx = px + 140 + i * 180, cy = py + 230;
      if (Math.hypot(x - cx, y - cy) < 84) {
        S.dialWheels[i] = (wi + 1) % SYMBOLS.length;
        beep(420 + i * 120, 0.08, 'square', 0.05);
      }
    });
    if (x > px + 170 && x < px + 470 && y > py + 386 && y < py + 444) dialSubmit();
    return;
  }
  // room screen: HUD buttons, inventory, hotspots
  if (y < 64) {
    if (x > 1062 && x < 1158) useHint();
    else if (x > 1168) { S.muted = !S.muted; say(S.muted ? 'Sound off.' : 'Sound on.'); }
    return;
  }
  if (y > 640 && x < 580) {
    const i = Math.floor((x - 18) / 92), item = S.inv[i];
    if (item && x - 18 - i * 92 < 84) {
      S.selected = S.selected === item ? null : item;
      say(ITEMS[item].icon + ' ' + ITEMS[item].name + ' — ' + ITEMS[item].blurb);
      sfx.click();
    }
    return;
  }
  const id = hotspotAt(x, y);
  if (id) interact(id);
});
window.addEventListener('keydown', e => {
  if (e.key === 'Tab') {
    e.preventDefault();
    S.focusIdx = (S.focusIdx + (e.shiftKey ? -1 : 1) + HOTSPOTS.length) % HOTSPOTS.length;
    S.hover = HOTSPOTS[S.focusIdx][0];
  } else if (e.key === 'Enter' || e.key === ' ') {
    if (S.screen === 'room' && S.focusIdx >= 0) interact(HOTSPOTS[S.focusIdx][0]);
    else if (S.screen === 'keypad') padKey('OK');
    else if (S.screen === 'dial') dialSubmit();
    else if (S.screen === 'chart') S.screen = 'room';
    else if (S.screen === 'end') restart();
  } else if (/^[0-9]$/.test(e.key) && S.screen === 'keypad') padKey(e.key);
  else if (e.key === 'Backspace' && S.screen === 'keypad') S.pad = S.pad.slice(0, -1);
  else if (e.key === 'Escape') S.screen = S.screen === 'end' ? 'end' : 'room';
  else if (e.key.toLowerCase() === 'h') useHint();
  else if (e.key.toLowerCase() === 'm') S.muted = !S.muted;
  else if (e.key.toLowerCase() === 'r') restart();
  else if (e.key.toLowerCase() === 't') nextVault();
  else if (['1', '2', '3'].includes(e.key) && S.screen === 'dial') {
    const i = Number(e.key) - 1;
    S.dialWheels[i] = (S.dialWheels[i] + 1) % SYMBOLS.length;
  }
});
function restart() { const m = S.muted; S = freshState(); S.muted = m; say('Locked in again! Open all 3 locks on the vault door.'); }

// ---------------------------------------------------------------- shots
function applyShot(name) {
  if (name === 'room') {
    S.inv = ['trowel', 'note', 'key', 'tag', 'lens'];
    S.flags.drawer = S.flags.dug = S.flags.catTag = S.flags.lens = true;
    S.locks.padlock = true;
    say('Padlock open! Star chart counted, dial clues gathered — keypad and dial remain.');
  } else if (name === 'keypad') {
    S.inv = ['trowel', 'note', 'key', 'tag']; S.flags.drawer = true; S.flags.dug = true; S.flags.catTag = true;
    S.locks.padlock = true; S.screen = 'keypad'; S.pad = '739';
    say('Padlock open! Keypad: count the chart stars — 7, 3, 9, …');
  } else if (name === 'dial') {
    S.inv = ['trowel', 'note', 'key', 'tag', 'lens'];
    S.flags.drawer = S.flags.dug = S.flags.catTag = S.flags.lens = true;
    S.locks.padlock = S.locks.keypad = true;
    S.dialWheels = DIAL_ORDER.map(s => SYMBOLS.indexOf(s)); S.screen = 'dial';
    say('Two locks open! Dial order from note + collar tag: ' + DIAL_ORDER.map(s => SYM_GLYPH[s]).join(' '));
  } else if (name === 'chart') {
    S.inv = ['trowel', 'note', 'key', 'tag', 'lens'];
    S.flags.drawer = S.flags.dug = S.flags.catTag = S.flags.lens = true;
    S.locks.padlock = true; S.screen = 'chart';
    say('Count the stars in each constellation, left to right.');
  } else if (name === 'end') {
    S.inv = ['trowel', 'note', 'key', 'tag', 'lens'];
    S.locks = { padlock: true, keypad: true, dial: true };
    S.clicks = 23; S.hintsUsed = 1; S.timeLeft = 431;
    S.escapedAt = S.startedAt + 169000; S.screen = 'end';
  }
}
if (params.get('shot')) applyShot(params.get('shot'));

// ---------------------------------------------------------------- loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (S.screen !== 'end' && !params.get('shot')) {
    S.timeLeft -= dt;
    if (S.timeLeft <= 0) { S.timeLeft = 600; S.wrong++; say('Dawn bells! The vault resets its timer — keep going, locks stay as they are.'); }
  }
  if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 2.4);
  S.particles = S.particles.filter(p => p.life > 0);
  S.particles.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.life -= dt * 0.9; });

  ctx.clearRect(0, 0, W, H);
  if (S.screen === 'end') drawEnd(now);
  else {
    drawRoom(now);
    drawHUD(now);
    if (S.screen === 'keypad') drawKeypad();
    else if (S.screen === 'dial') drawDial();
    else if (S.screen === 'chart') drawChartZoom();
  }
  S.particles.forEach(p => {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fillStyle = p.color; ctx.fill();
  });
  ctx.globalAlpha = 1;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---------------------------------------------------------------- themes
// Three vaults share one room and one lock chain, but each re-skins the
// walls, re-counts the star chart and re-orders the dial, so a second
// escape is a genuinely new solve, not a replay. Theme is chosen with
// ?theme=0|1|2, the T key, or the NEXT VAULT button on the end screen.
const THEMES = [
  { name: 'THE ASTRONOMER’S VAULT', sub: 'one room · three locks · escape before dawn',
    wall: ['#2c3a6e', '#1d2850'], code: [7, 3, 9, 1], dial: ['moon', 'star', 'comet'],
    accent: '#ffd76a', chartTitle: '✦ STAR CHART ✦' },
  { name: 'THE BOTANIST’S VAULT', sub: 'one greenhouse room · three locks · escape before dawn',
    wall: ['#1e4d3a', '#123528'], code: [4, 8, 2, 6], dial: ['star', 'sun', 'moon'],
    accent: '#a8e063', chartTitle: '✦ SEED CHART ✦' },
  { name: 'THE CLOCKMAKER’S VAULT', sub: 'one workshop room · three locks · escape before midnight',
    wall: ['#4d2c4e', '#2e1a33'], code: [5, 1, 8, 3], dial: ['comet', 'moon', 'sun'],
    accent: '#ffb0d5', chartTitle: '✦ GEAR CHART ✦' },
];
let THEME = THEMES[0];
function applyTheme(i) {
  THEME = THEMES[((i % THEMES.length) + THEMES.length) % THEMES.length];
  CODE = THEME.code.slice();
  DIAL_ORDER = THEME.dial.slice();
  document.title = THEME.name + ' — Escape Room';
}
applyTheme(Number(params.get('theme') || 0));
if (params.get('shot')) applyShot(params.get('shot'));
function nextVault() {
  applyTheme(THEMES.indexOf(THEME) + 1);
  restart();
  say('A new vault, a new sky: ' + THEME.name + '. Same three locks — new codes. Search everything again!');
}

// Extra set dressing that fills the wall the first screenshot left bare:
// hanging star lanterns, a moon-phase strip under the window, floor
// stacks, a stool, wall sconces and drifting dust in the lamplight.
function drawExtraDecor(now) {
  // hanging lanterns from the ceiling beam
  [303, 568, 898, 1024].forEach((x, i) => {
    const sway = Math.sin(now / 900 + i * 1.7) * 5, len = 46 + (i % 2) * 26;
    ctx.strokeStyle = 'rgba(201,162,74,0.8)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(x, 64); ctx.lineTo(x + sway, 64 + len); ctx.stroke();
    const g = ctx.createRadialGradient(x + sway, 78 + len, 2, x + sway, 78 + len, 44);
    g.addColorStop(0, 'rgba(255,200,100,0.5)'); g.addColorStop(1, 'rgba(255,200,100,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x + sway, 78 + len, 44, 0, 7); ctx.fill();
    text('★', x + sway, 80 + len, 30, THEME.accent, 'center');
  });
  // moon-phase strip under the window (another clue in plain sight)
  box(326, 362, 222, 52, '#12244d', '#c9a24a', 8);
  for (let i = 0; i < 7; i++) {
    const cx = 352 + i * 29, cy = 388;
    ctx.beginPath(); ctx.arc(cx, cy, 11, 0, 7);
    ctx.fillStyle = '#26355e'; ctx.fill(); ctx.strokeStyle = '#c9a24a'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, 11, 0, 7); ctx.clip();
    ctx.beginPath(); ctx.arc(cx + (3 - i) * 4.4, cy, 10, 0, 7);
    ctx.fillStyle = '#f6ead0'; ctx.fill(); ctx.restore();
  }
  text('MOON PHASES', 437, 352, 11, '#bcd6ff', 'center');
  // framed comet sketch between shelf and window, low
  box(300, 448, 0, 0, '#000', null, 0);
  // floor book stacks + stool, left-centre
  const stackCols = ['#b03a3a', '#2e6fb0', '#c98a2d', '#3a9e5f', '#7a4fb0'];
  stackCols.forEach((c, i) => box(428 + (i % 2) * 6, 596 - i * 17, 76, 15, c, '#1c1206', 3));
  text('★', 466, 512, 18, '#ffd76a', 'center');
  box(322, 560, 74, 14, '#6e4525', '#3d2712', 5);
  ctx.strokeStyle = '#4a3420'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  [[334, 574, 326, 622], [384, 574, 392, 622]].forEach(l => {
    ctx.beginPath(); ctx.moveTo(l[0], l[1]); ctx.lineTo(l[2], l[3]); ctx.stroke();
  });
  // open atlas on the stool
  ctx.save(); ctx.translate(359, 552); ctx.rotate(-0.06);
  box(-34, -12, 68, 24, '#f6efdc', '#b09a6a', 3);
  ctx.strokeStyle = '#b09a6a'; ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, 12); ctx.stroke();
  text('✦ ☾', 0, 0, 14, '#555', 'center'); ctx.restore();
  // wall sconces either side of the chart
  [566, 902].forEach(x => {
    ctx.fillStyle = '#8a6d2d'; ctx.fillRect(x - 3, 150, 6, 34);
    const fl = Math.sin(now / 150 + x) * 1.6;
    ctx.beginPath(); ctx.ellipse(x + fl, 138, 6, 12, 0, 0, 7);
    ctx.fillStyle = '#ffb84a'; ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + fl, 142, 2.6, 6, 0, 0, 7);
    ctx.fillStyle = '#fff3b0'; ctx.fill();
  });
  // drifting dust motes in the lamplight
  const rnd = seeded(1234);
  ctx.fillStyle = 'rgba(255,230,170,0.55)';
  for (let i = 0; i < 34; i++) {
    const dx = 420 + rnd() * 620, dy = 120 + ((rnd() * 460 + now / 90 * (0.4 + rnd())) % 460);
    ctx.beginPath(); ctx.arc(dx + Math.sin(now / 800 + i) * 6, dy, 1.5, 0, 7); ctx.fill();
  }
  // pulsing sparkles on the spots that matter most right now
  const spots = [];
  if (!S.flags.drawer) spots.push([641, 452]);
  if (!S.flags.dug && has('trowel')) spots.push([967, 478]);
  if (!S.flags.catTag) spots.push([648, 540]);
  spots.push([734, 92]);
  if (has('key') && !S.locks.padlock) spots.push([1144, 228]);
  spots.forEach((p, i) => {
    const s = 15 + Math.sin(now / 260 + i * 2) * 4;
    text('✦', p[0], p[1], s, '#ffe98a', 'center');
  });
}

// Test hook: lets a headless check drive the real logic (no effect in play).
window.__vault = { get state() { return S; }, interact, padKey, dialSubmit, restart,
  get CODE() { return CODE; }, get DIAL_ORDER() { return DIAL_ORDER; },
  HOTSPOTS, THEMES, applyTheme, nextVault };
