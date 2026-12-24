// Saltmere Vale — a small original open world game.
// One valley, bigger than the screen: walk it on foot or ride the
// market cart, follow the dashed route on the minimap, gather the
// five star shards the storm scattered, and carry them to the
// lighthouse before dusk. WASD / arrows move, Shift runs, E rides
// or leaves the cart, M toggles the big map, R restarts.
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = 1280, H = 720;
const WORLD = { w: 3400, h: 2300 };
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

// Deterministic scatter so screenshots and every run share a world.
let seed = 20261224;
function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
function rr(a, b) { return a + rnd() * (b - a); }

const LANDMARKS = [
  { name: 'Saltmere Village', x: 620, y: 1500, kind: 'village' },
  { name: 'Old Windmill', x: 1150, y: 620, kind: 'windmill' },
  { name: 'Mirror Lake', x: 2050, y: 1450, kind: 'lake' },
  { name: 'Pinewatch Forest', x: 700, y: 480, kind: 'forest' },
  { name: 'Stone Circle', x: 2500, y: 650, kind: 'stones' },
  { name: 'Harbour Lighthouse', x: 3050, y: 1750, kind: 'lighthouse' },
  { name: 'Turnip Farm', x: 1650, y: 1950, kind: 'farm' },
  { name: 'Market Crossroads', x: 1650, y: 1150, kind: 'market' },
];
// Roads join the landmarks; the cart is fastest on them.
const ROADS = [[0, 7], [7, 1], [7, 6], [7, 2], [2, 5], [1, 4], [4, 2], [0, 3], [3, 1]];
const SHARD_SPOTS = [
  { x: 1180, y: 700, where: 'under the windmill sails' },
  { x: 720, y: 430, where: 'deep in Pinewatch Forest' },
  { x: 2100, y: 1330, where: 'on the Mirror Lake shore' },
  { x: 2520, y: 620, where: 'inside the Stone Circle' },
  { x: 1680, y: 1880, where: 'between the turnip rows' },
];
const trees = [], flowers = [], rocks = [], houses = [];
for (let i = 0; i < 260; i++) {
  const inForest = i < 130;
  trees.push({
    x: inForest ? rr(250, 1150) : rr(80, WORLD.w - 80),
    y: inForest ? rr(180, 850) : rr(80, WORLD.h - 80),
    s: rr(0.8, 1.5), hue: rr(0, 30),
  });
}
for (let i = 0; i < 420; i++) flowers.push({ x: rr(40, WORLD.w - 40), y: rr(40, WORLD.h - 40), c: ['#ffd166', '#ef476f', '#f8f4ec', '#c77dff'][i % 4] });
for (let i = 0; i < 70; i++) rocks.push({ x: rr(60, WORLD.w - 60), y: rr(60, WORLD.h - 60), s: rr(8, 26) });
for (let i = 0; i < 9; i++) houses.push({ x: 470 + (i % 3) * 170 + rr(-25, 25), y: 1360 + Math.floor(i / 3) * 165 + rr(-20, 20), roof: ['#b5542d', '#8c4a6b', '#43617a'][i % 3] });

const npcs = [
  { name: 'Mara the baker', x: 640, y: 1430, c: '#ef476f', line: 'Five shards, love. The lighthouse misses its light.' },
  { name: 'Old Tobin', x: 1660, y: 1090, c: '#4361ee', line: 'Take my cart. Roads are quicker than boots.' },
  { name: 'Fenn', x: 2020, y: 1360, c: '#2a9d8f', line: 'Saw something glitter by the lake shore.' },
  { name: 'Keeper Wren', x: 2980, y: 1680, c: '#f4a261', line: 'Bring all five and I will light the lamp.' },
];
npcs.forEach((n, i) => { n.home = { x: n.x, y: n.y }; n.phase = i * 1.7; });

const state = {
  mode: 'title', t: 0, timeLeft: 300, shards: SHARD_SPOTS.map(s => ({ ...s, got: false })),
  player: { x: 620, y: 1560, vx: 0, vy: 0, dir: 1, step: 0 },
  cart: { x: 760, y: 1520, riding: false },
  bigMap: false, msg: '', msgT: 0, won: false,
};
const keys = {};
addEventListener('keydown', e => {
  keys[e.key.toLowerCase()] = true;
  if (state.mode === 'title' && (e.key === 'Enter' || e.key === ' ')) state.mode = 'play';
  if (e.key.toLowerCase() === 'm') state.bigMap = !state.bigMap;
  if (e.key.toLowerCase() === 'r') location.reload();
  if (e.key.toLowerCase() === 'e') toggleCart();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key.toLowerCase())) e.preventDefault();
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
cv.addEventListener('pointerdown', () => { if (state.mode === 'title') state.mode = 'play'; });

function say(text) { state.msg = text; state.msgT = 4; }
function toggleCart() {
  const p = state.player, c = state.cart;
  if (c.riding) { c.riding = false; p.x = c.x + 34; p.y = c.y + 10; say('You hop off the cart.'); }
  else if (Math.hypot(p.x - c.x, p.y - c.y) < 70) { c.riding = true; say('Riding the market cart — much faster on roads.'); }
}
function onRoad(x, y) {
  for (const [a, b] of ROADS) {
    const A = LANDMARKS[a], B = LANDMARKS[b];
    const dx = B.x - A.x, dy = B.y - A.y, L2 = dx * dx + dy * dy;
    let t = ((x - A.x) * dx + (y - A.y) * dy) / L2; t = Math.max(0, Math.min(1, t));
    if (Math.hypot(x - (A.x + dx * t), y - (A.y + dy * t)) < 46) return true;
  }
  return false;
}
function gotCount() { return state.shards.filter(s => s.got).length; }
function target() {
  const left = state.shards.filter(s => !s.got);
  if (!left.length) return { x: 3050, y: 1750, label: 'Harbour Lighthouse' };
  left.sort((a, b) => Math.hypot(a.x - state.player.x, a.y - state.player.y) - Math.hypot(b.x - state.player.x, b.y - state.player.y));
  return { ...left[0], label: 'Star shard ' + left[0].where };
}

function update(dt) {
  state.t += dt;
  if (state.msgT > 0) state.msgT -= dt;
  if (state.mode !== 'play' || state.won) return;
  state.timeLeft -= dt;
  const p = state.player;
  let dx = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
  let dy = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0);
  const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
  const road = onRoad(p.x, p.y);
  let speed = state.cart.riding ? (road ? 430 : 250) : (keys.shift ? 265 : 175);
  if (dx || dy) { p.step += dt * (state.cart.riding ? 4 : 9); if (dx) p.dir = Math.sign(dx); }
  p.x = Math.max(30, Math.min(WORLD.w - 30, p.x + dx * speed * dt));
  p.y = Math.max(30, Math.min(WORLD.h - 30, p.y + dy * speed * dt));
  if (state.cart.riding) { state.cart.x = p.x; state.cart.y = p.y; }
  for (const s of state.shards) {
    if (!s.got && Math.hypot(p.x - s.x, p.y - s.y) < 44) {
      s.got = true;
      say(`Star shard ${gotCount()}/5 — found ${s.where}.`);
    }
  }
  if (gotCount() === 5 && Math.hypot(p.x - 3050, p.y - 1750) < 120) {
    state.won = true; state.mode = 'win';
  }
  if (state.timeLeft <= 0) { state.mode = 'dusk'; }
}

function cam() {
  return {
    x: Math.max(0, Math.min(WORLD.w - W, state.player.x - W / 2)),
    y: Math.max(0, Math.min(WORLD.h - H, state.player.y - H / 2)),
  };
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(str, x, y, size, color, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px Georgia, serif`; ctx.fillStyle = color;
  ctx.textAlign = align; ctx.fillText(str, x, y);
}

function drawWorld(c) {
  // Meadow with soft patches, then the lake and the sea edge.
  ctx.fillStyle = '#79a85b'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#86b668';
  for (let i = 0; i < 26; i++) {
    const x = ((i * 613) % WORLD.w) - c.x, y = ((i * 389) % WORLD.h) - c.y;
    ctx.beginPath(); ctx.ellipse(x, y, 260, 120, i, 0, 7); ctx.fill();
  }
  ctx.fillStyle = '#3d7ea6';
  ctx.beginPath(); ctx.ellipse(2050 - c.x, 1500 - c.y, 430, 270, 0.2, 0, 7); ctx.fill();
  ctx.fillStyle = '#57a7c7';
  ctx.beginPath(); ctx.ellipse(2000 - c.x, 1440 - c.y, 360, 210, 0.2, 0, 7); ctx.fill();
  ctx.fillStyle = '#2e6b96'; ctx.fillRect(3220 - c.x, -c.y, 400, WORLD.h);
  ctx.fillStyle = '#e8d8a8'; ctx.fillRect(3160 - c.x, -c.y, 70, WORLD.h);
  // Farm rows.
  ctx.fillStyle = '#8a6b42'; ctx.fillRect(1450 - c.x, 1780 - c.y, 460, 330);
  ctx.strokeStyle = '#6f5433'; ctx.lineWidth = 7;
  for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.moveTo(1460 - c.x, 1820 + i * 38 - c.y); ctx.lineTo(1900 - c.x, 1820 + i * 38 - c.y); ctx.stroke(); }
  ctx.fillStyle = '#e07a2f';
  for (let i = 0; i < 40; i++) { ctx.beginPath(); ctx.arc(1490 + (i % 8) * 54 - c.x, 1820 + Math.floor(i / 8) * 58 - c.y, 9, 0, 7); ctx.fill(); }
  // Roads.
  ctx.strokeStyle = '#d9c08a'; ctx.lineCap = 'round';
  for (const [a, b] of ROADS) {
    ctx.lineWidth = 54; ctx.beginPath();
    ctx.moveTo(LANDMARKS[a].x - c.x, LANDMARKS[a].y - c.y);
    ctx.lineTo(LANDMARKS[b].x - c.x, LANDMARKS[b].y - c.y); ctx.stroke();
  }
  ctx.strokeStyle = '#c9ab6d'; ctx.lineWidth = 3; ctx.setLineDash([16, 14]);
  for (const [a, b] of ROADS) {
    ctx.beginPath(); ctx.moveTo(LANDMARKS[a].x - c.x, LANDMARKS[a].y - c.y);
    ctx.lineTo(LANDMARKS[b].x - c.x, LANDMARKS[b].y - c.y); ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const f of flowers) { ctx.fillStyle = f.c; ctx.fillRect(f.x - c.x, f.y - c.y, 4, 4); }
  for (const r of rocks) {
    ctx.fillStyle = '#8d9299'; ctx.beginPath();
    ctx.ellipse(r.x - c.x, r.y - c.y, r.s, r.s * 0.7, 0, 0, 7); ctx.fill();
  }
  drawLandmarks(c);
  const sorted = [...trees].sort((a, b) => a.y - b.y);
  for (const t of sorted) drawTree(t.x - c.x, t.y - c.y, t.s, t.hue);
}

function drawTree(x, y, s, hue) {
  if (x < -80 || x > W + 80 || y < -120 || y > H + 80) return;
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(x + 8, y + 6, 26 * s, 9 * s, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#6b4a2f'; ctx.fillRect(x - 4 * s, y - 18 * s, 8 * s, 22 * s);
  ctx.fillStyle = `hsl(${128 + hue},42%,${26 + hue / 3}%)`;
  ctx.beginPath(); ctx.moveTo(x, y - 92 * s); ctx.lineTo(x - 30 * s, y - 14 * s); ctx.lineTo(x + 30 * s, y - 14 * s); ctx.closePath(); ctx.fill();
  ctx.fillStyle = `hsl(${128 + hue},45%,${34 + hue / 3}%)`;
  ctx.beginPath(); ctx.moveTo(x, y - 92 * s); ctx.lineTo(x - 18 * s, y - 30 * s); ctx.lineTo(x + 12 * s, y - 30 * s); ctx.closePath(); ctx.fill();
}

function drawLandmarks(c) {
  for (const h of houses) {
    const x = h.x - c.x, y = h.y - c.y;
    ctx.fillStyle = '#f2e3c6'; ctx.fillRect(x - 46, y - 34, 92, 68);
    ctx.fillStyle = h.roof; ctx.beginPath();
    ctx.moveTo(x - 56, y - 30); ctx.lineTo(x, y - 78); ctx.lineTo(x + 56, y - 30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5b3a29'; ctx.fillRect(x - 11, y - 4, 22, 38);
    ctx.fillStyle = '#ffe9a8'; ctx.fillRect(x - 36, y - 18, 16, 16); ctx.fillRect(x + 20, y - 18, 16, 16);
  }
  // Windmill with turning sails.
  let x = 1150 - c.x, y = 620 - c.y;
  ctx.fillStyle = '#e8dcc0'; ctx.beginPath();
  ctx.moveTo(x - 42, y + 90); ctx.lineTo(x - 24, y - 90); ctx.lineTo(x + 24, y - 90); ctx.lineTo(x + 42, y + 90); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8c4a2f'; ctx.beginPath(); ctx.moveTo(x - 34, y - 86); ctx.lineTo(x, y - 128); ctx.lineTo(x + 34, y - 86); ctx.closePath(); ctx.fill();
  ctx.save(); ctx.translate(x, y - 70); ctx.rotate(state.t * 0.45);
  ctx.fillStyle = '#f8f4ec';
  for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.fillRect(-7, -118, 26, 104); }
  ctx.restore();
  ctx.fillStyle = '#5b3a29'; ctx.beginPath(); ctx.arc(x, y - 70, 11, 0, 7); ctx.fill();
  // Market stalls at the crossroads.
  for (let i = 0; i < 4; i++) {
    const mx = 1560 + i * 62 - c.x, my = 1040 - c.y;
    ctx.fillStyle = '#a9744f'; ctx.fillRect(mx - 26, my, 52, 34);
    ctx.fillStyle = ['#d1495b', '#30638e', '#f4a261', '#2a9d8f'][i];
    ctx.beginPath(); ctx.moveTo(mx - 32, my + 2); ctx.lineTo(mx, my - 30); ctx.lineTo(mx + 32, my + 2); ctx.closePath(); ctx.fill();
  }
  // Stone circle.
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2, sx = 2500 + Math.cos(a) * 105 - c.x, sy = 650 + Math.sin(a) * 78 - c.y;
    ctx.fillStyle = '#7d848c'; roundRect(sx - 15, sy - 58, 30, 62, 8); ctx.fill();
    ctx.fillStyle = '#98a0a8'; roundRect(sx - 15, sy - 58, 13, 62, 8); ctx.fill();
  }
  // Lighthouse, lit once the shards are home.
  x = 3050 - c.x; y = 1750 - c.y;
  if (state.won || shot === 'win') {
    const g = ctx.createRadialGradient(x, y - 150, 10, x, y - 150, 420);
    g.addColorStop(0, 'rgba(255,236,170,.75)'); g.addColorStop(1, 'rgba(255,236,170,0)');
    ctx.fillStyle = g; ctx.fillRect(x - 430, y - 580, 860, 860);
  }
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#f8f4ec' : '#d1495b';
    const wTop = 30 - i * 2.4, wBot = 34 - i * 2.4, yy = y - i * 34;
    ctx.beginPath(); ctx.moveTo(x - wBot, yy); ctx.lineTo(x - wTop, yy - 34);
    ctx.lineTo(x + wTop, yy - 34); ctx.lineTo(x + wBot, yy); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#333'; ctx.fillRect(x - 20, y - 196, 40, 28);
  ctx.fillStyle = state.won || shot === 'win' ? '#ffe66d' : '#9fb6c3';
  ctx.beginPath(); ctx.arc(x, y - 182, 13, 0, 7); ctx.fill();
  ctx.fillStyle = '#333'; ctx.beginPath(); ctx.moveTo(x - 26, y - 196); ctx.lineTo(x, y - 226); ctx.lineTo(x + 26, y - 196); ctx.closePath(); ctx.fill();
  // Landmark name plates.
  for (const L of LANDMARKS) {
    const lx = L.x - c.x, ly = L.y - c.y - (L.kind === 'lighthouse' ? 245 : 105);
    if (lx < -160 || lx > W + 160 || ly < -40 || ly > H + 40) continue;
    ctx.font = '700 17px Georgia, serif';
    const w = ctx.measureText(L.name).width + 22;
    ctx.fillStyle = 'rgba(16,35,28,.72)'; roundRect(lx - w / 2, ly - 20, w, 27, 13); ctx.fill();
    text(L.name, lx, ly, 17, '#fdf6e3', 'center');
  }
}

function drawPerson(x, y, color, dir, step, hat) {
  ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(x, y + 24, 17, 6, 0, 0, 7); ctx.fill();
  const swing = Math.sin(step) * 8;
  ctx.strokeStyle = '#3b3b4f'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x - 7 + swing, y + 24); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x + 7 - swing, y + 24); ctx.stroke();
  ctx.fillStyle = color; roundRect(x - 13, y - 24, 26, 32, 9); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(x - 12, y - 16); ctx.lineTo(x - 19, y + 2 + swing * 0.6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 12, y - 16); ctx.lineTo(x + 19, y + 2 - swing * 0.6); ctx.stroke();
  ctx.fillStyle = '#f2c49b'; ctx.beginPath(); ctx.arc(x, y - 36, 12, 0, 7); ctx.fill();
  ctx.fillStyle = hat; ctx.beginPath(); ctx.ellipse(x, y - 45, 17, 6, 0, 0, 7); ctx.fill();
  ctx.fillRect(x - 10, y - 57, 20, 13);
  ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(x + dir * 5, y - 36, 2.2, 0, 7); ctx.fill();
}
function drawCart(x, y) {
  ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(x, y + 26, 52, 10, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#8a5a33'; roundRect(x - 48, y - 16, 96, 34, 6); ctx.fill();
  ctx.fillStyle = '#a9744f'; roundRect(x - 48, y - 24, 96, 14, 6); ctx.fill();
  ctx.fillStyle = '#e07a2f';
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(x - 32 + i * 16, y - 28, 9, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#5b3a29';
  for (const wx of [x - 34, x + 34]) { ctx.beginPath(); ctx.arc(wx, y + 22, 15, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#d9c08a';
  for (const wx of [x - 34, x + 34]) { ctx.beginPath(); ctx.arc(wx, y + 22, 6, 0, 7); ctx.fill(); }
  // The patient pony.
  ctx.fillStyle = '#7a4b2a'; ctx.beginPath(); ctx.ellipse(x + 78, y - 4, 30, 17, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + 104, y - 18, 15, 10, -0.5, 0, 7); ctx.fill();
  ctx.strokeStyle = '#7a4b2a'; ctx.lineWidth = 6;
  for (const lx of [62, 92]) { ctx.beginPath(); ctx.moveTo(x + lx, y + 8); ctx.lineTo(x + lx, y + 28); ctx.stroke(); }
  ctx.strokeStyle = '#4a2e18'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x + 50, y - 8); ctx.lineTo(x + 40, y + 16); ctx.stroke();
}
function drawShard(x, y) {
  const bob = Math.sin(state.t * 3 + x) * 5;
  const g = ctx.createRadialGradient(x, y + bob, 2, x, y + bob, 52);
  g.addColorStop(0, 'rgba(255,230,109,.85)'); g.addColorStop(1, 'rgba(255,230,109,0)');
  ctx.fillStyle = g; ctx.fillRect(x - 54, y + bob - 54, 108, 108);
  ctx.fillStyle = '#ffe66d'; ctx.strokeStyle = '#e0a100'; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 11 : 26;
    const px = x + Math.cos(a) * r, py = y + bob + Math.sin(a) * r;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
}

function drawMinimap(big) {
  const mw = big ? 760 : 252, mh = mw * WORLD.h / WORLD.w;
  const mx = big ? (W - mw) / 2 : W - mw - 18, my = big ? (H - mh) / 2 : 16;
  ctx.fillStyle = 'rgba(16,35,28,.88)'; roundRect(mx - 8, my - 8, mw + 16, mh + 16, 14); ctx.fill();
  ctx.fillStyle = '#5d8a4c'; roundRect(mx, my, mw, mh, 8); ctx.fill();
  const sx = v => mx + v / WORLD.w * mw, sy = v => my + v / WORLD.h * mh;
  ctx.fillStyle = '#3d7ea6'; ctx.beginPath(); ctx.ellipse(sx(2050), sy(1500), mw * 0.12, mh * 0.11, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#2e6b96'; ctx.fillRect(sx(3220), my, mw * 0.06, mh);
  ctx.strokeStyle = '#d9c08a'; ctx.lineWidth = big ? 5 : 3;
  for (const [a, b] of ROADS) {
    ctx.beginPath(); ctx.moveTo(sx(LANDMARKS[a].x), sy(LANDMARKS[a].y));
    ctx.lineTo(sx(LANDMARKS[b].x), sy(LANDMARKS[b].y)); ctx.stroke();
  }
  // Dashed route to the current target.
  const tg = target();
  ctx.strokeStyle = '#ffe66d'; ctx.lineWidth = 3; ctx.setLineDash([7, 6]);
  ctx.beginPath(); ctx.moveTo(sx(state.player.x), sy(state.player.y));
  ctx.lineTo(sx(tg.x), sy(tg.y)); ctx.stroke(); ctx.setLineDash([]);
  for (const L of LANDMARKS) {
    ctx.fillStyle = '#fdf6e3'; ctx.beginPath(); ctx.arc(sx(L.x), sy(L.y), big ? 5 : 3.4, 0, 7); ctx.fill();
    if (big) text(L.name, sx(L.x) + 9, sy(L.y) + 5, 16, '#fdf6e3');
  }
  for (const s of state.shards) if (!s.got) {
    ctx.fillStyle = '#ffe66d'; ctx.beginPath(); ctx.arc(sx(s.x), sy(s.y), 5, 0, 7); ctx.fill();
  }
  ctx.fillStyle = '#ef476f'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(sx(state.player.x), sy(state.player.y), 7, 0, 7); ctx.fill(); ctx.stroke();
  text(big ? 'Saltmere Vale — M to close' : 'MAP · M', mx + 8, my + 20, 14, '#fdf6e3');
}

function drawHUD() {
  ctx.fillStyle = 'rgba(16,35,28,.85)'; roundRect(16, 16, 430, 108, 14); ctx.fill();
  text('★ SALTMERE VALE', 34, 48, 24, '#ffe66d');
  const tg = target();
  text(gotCount() < 5 ? `Task: gather star shards  ${gotCount()}/5` : 'Task: carry the shards to the lighthouse', 34, 78, 18, '#fdf6e3', 'left', 400);
  text('Route: ' + tg.label, 34, 104, 16, '#bfe3c0', 'left', 400);
  const mins = Math.max(0, Math.floor(state.timeLeft / 60)), secs = Math.max(0, Math.floor(state.timeLeft % 60));
  ctx.fillStyle = 'rgba(16,35,28,.85)'; roundRect(16, H - 58, 560, 42, 12); ctx.fill();
  text(`WASD walk · Shift run · E ride cart · M map    Dusk in ${mins}:${String(secs).padStart(2, '0')}`, 30, H - 31, 16, '#fdf6e3', 'left', 400);
  // Shard pips.
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = state.shards[i].got ? '#ffe66d' : 'rgba(255,255,255,.25)';
    ctx.beginPath(); ctx.arc(480 + i * 34, 42, 11, 0, 7); ctx.fill();
  }
  if (state.msgT > 0) {
    ctx.font = '700 19px Georgia, serif';
    const w = ctx.measureText(state.msg).width + 36;
    ctx.fillStyle = 'rgba(16,35,28,.9)'; roundRect((W - w) / 2, H - 118, w, 40, 20); ctx.fill();
    text(state.msg, W / 2, H - 92, 19, '#ffe66d', 'center');
  }
  // Nearby villager line.
  for (const n of npcs) {
    if (Math.hypot(state.player.x - n.x, state.player.y - n.y) < 120) {
      ctx.font = 'italic 17px Georgia, serif';
      const w = ctx.measureText(n.name + ': ' + n.line).width + 34;
      ctx.fillStyle = 'rgba(253,246,227,.95)'; roundRect((W - w) / 2, 140, w, 38, 19); ctx.fill();
      text(`${n.name}: ${n.line}`, W / 2, 165, 17, '#333', 'center', 400);
    }
  }
}

function draw() {
  const c = cam();
  drawWorld(c);
  for (const s of state.shards) if (!s.got) drawShard(s.x - c.x, s.y - c.y);
  drawCart(state.cart.x - c.x, state.cart.y - c.y);
  for (const n of npcs) {
    const nx = n.home.x + Math.sin(state.t * 0.35 + n.phase) * 46;
    const ny = n.home.y + Math.cos(state.t * 0.28 + n.phase) * 26;
    n.x = nx; n.y = ny;
    drawPerson(nx - c.x, ny - c.y, n.c, 1, state.t * 5 + n.phase, '#5b3a29');
  }
  if (!state.cart.riding) drawPerson(state.player.x - c.x, state.player.y - c.y, '#30638e', state.player.dir, state.player.step, '#d1495b');
  else drawPerson(state.player.x - c.x - 6, state.player.y - c.y - 34, '#30638e', 1, 0, '#d1495b');
  // Dusk tint as time runs down.
  const dusk = Math.max(0, 1 - state.timeLeft / 300) * 0.32;
  ctx.fillStyle = `rgba(38,32,84,${dusk})`; ctx.fillRect(0, 0, W, H);
  if (state.mode === 'play') { drawHUD(); drawMinimap(state.bigMap); }
  if (state.mode === 'title') {
    ctx.fillStyle = 'rgba(10,26,20,.55)'; ctx.fillRect(0, 0, W, H);
    text('SALTMERE VALE', W / 2, 240, 86, '#ffe66d', 'center');
    text('An open world errand: five star shards, one dark lighthouse.', W / 2, 292, 26, '#fdf6e3', 'center', 400);
    ctx.fillStyle = 'rgba(16,35,28,.88)'; roundRect(W / 2 - 360, 330, 720, 168, 18); ctx.fill();
    text('Walk the whole valley — village, windmill, lake, stone circle, farm.', W / 2, 374, 20, '#fdf6e3', 'center', 400);
    text('Ride Tobin\'s cart on the roads. Follow the dashed route on the map.', W / 2, 408, 20, '#fdf6e3', 'center', 400);
    text('Gather all 5 shards and reach the lighthouse before dusk.', W / 2, 442, 20, '#fdf6e3', 'center', 400);
    text('WASD / arrows · Shift run · E ride · M map', W / 2, 478, 18, '#bfe3c0', 'center');
    text('Press Enter or click to set out', W / 2, 562, 24, '#ffe66d', 'center');
  }
  if (state.mode === 'win' || state.mode === 'dusk') {
    ctx.fillStyle = 'rgba(10,26,20,.5)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(16,35,28,.92)'; roundRect(W / 2 - 380, 210, 760, 270, 20); ctx.fill();
    if (state.mode === 'win') {
      text('THE LAMP IS LIT ★', W / 2, 300, 54, '#ffe66d', 'center');
      text('All five star shards are home. Ships can see Saltmere again.', W / 2, 352, 22, '#fdf6e3', 'center', 400);
      const used = 300 - Math.max(0, state.timeLeft);
      text(`Crossed the vale in ${Math.floor(used / 60)}:${String(Math.floor(used % 60)).padStart(2, '0')} — press R to wander again.`, W / 2, 396, 20, '#bfe3c0', 'center', 400);
    } else {
      text('DUSK FALLS', W / 2, 300, 54, '#c77dff', 'center');
      text(`You found ${gotCount()}/5 shards. The vale keeps its secrets tonight.`, W / 2, 352, 22, '#fdf6e3', 'center', 400);
      text('Press R to try again at dawn.', W / 2, 396, 20, '#bfe3c0', 'center', 400);
    }
  }
}

// Screenshot staging: place the player where each shot reads best.
if (shot === 'start') { state.mode = 'title'; }
if (shot === 'play') {
  state.mode = 'play'; state.player.x = 900; state.player.y = 1420;
  state.cart.x = 900; state.cart.y = 1420; state.cart.riding = true;
  state.shards[0].got = true; state.timeLeft = 262;
  say('Riding the market cart — much faster on roads.');
}
if (shot === 'lighthouse') {
  state.mode = 'play'; state.player.x = 2620; state.player.y = 1620;
  state.cart.x = 2620; state.cart.y = 1620; state.cart.riding = true;
  state.shards.forEach((s, i) => { s.got = i < 4; }); state.timeLeft = 150;
}
if (shot === 'win') {
  state.mode = 'win'; state.won = true;
  state.player.x = 2980; state.player.y = 1720;
  state.cart.x = 2900; state.cart.y = 1780;
  state.shards.forEach(s => { s.got = true; }); state.timeLeft = 118;
}
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  update(dt); draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
