'use strict';

// ---------- constants ----------
const COLS = 10, ROWS = 40, VIS = 20, CELL = 30;
const COLORS = { I: '#42afe1', J: '#3b6fd8', L: '#f38927', O: '#f6d03c', S: '#51b84d', T: '#b94bc6', Z: '#eb4f65', G: '#6b7080' };
const BASE = {
  I: [[0, 1], [1, 1], [2, 1], [3, 1]],
  J: [[0, 0], [0, 1], [1, 1], [2, 1]],
  L: [[2, 0], [0, 1], [1, 1], [2, 1]],
  O: [[1, 0], [2, 0], [1, 1], [2, 1]],
  S: [[1, 0], [2, 0], [0, 1], [1, 1]],
  T: [[1, 0], [0, 1], [1, 1], [2, 1]],
  Z: [[0, 0], [1, 0], [1, 1], [2, 1]],
};
const BOX = { I: 4, O: 4, J: 3, L: 3, S: 3, T: 3, Z: 3 };
const ROT = {};
for (const t in BASE) {
  let c = BASE[t];
  ROT[t] = [c];
  for (let i = 1; i < 4; i++) {
    if (t !== 'O') c = c.map(([x, y]) => [BOX[t] - 1 - y, x]);
    ROT[t].push(c);
  }
}

// NES (Nintendo Rotation System): offsets from the pivot, y down. Index 0 is the spawn
// orientation, each next index is one clockwise turn. No wall kicks.
const NROT = {
  I: [[[-2, 0], [-1, 0], [0, 0], [1, 0]], [[0, -2], [0, -1], [0, 0], [0, 1]]],
  O: [[[-1, 0], [0, 0], [-1, 1], [0, 1]]],
  S: [[[0, 0], [1, 0], [-1, 1], [0, 1]], [[0, -1], [0, 0], [1, 0], [1, 1]]],
  Z: [[[-1, 0], [0, 0], [0, 1], [1, 1]], [[1, -1], [0, 0], [1, 0], [0, 1]]],
  T: [[[-1, 0], [0, 0], [1, 0], [0, 1]]],
  J: [[[-1, 0], [0, 0], [1, 0], [1, 1]]],
  L: [[[-1, 0], [0, 0], [1, 0], [-1, 1]]],
};
for (const t in NROT) {
  const r = NROT[t];
  if (r.length === 1 && t !== 'O') for (let i = 1; i < 4; i++) r.push(r[i - 1].map(([x, y]) => [-y, x]));
  while (r.length < 4) r.push(r[r.length - (t === 'O' ? 1 : 2)]);
}
const NES_FRAME = 1000 / 60.0988;
const NES_GRAV = [48, 43, 38, 33, 28, 23, 18, 13, 8, 6, 5, 5, 5, 4, 4, 4, 3, 3, 3];
const nesGravity = L => L < 19 ? NES_GRAV[L] : L < 29 ? 2 : 1;
const NES_SCORE = [0, 40, 100, 300, 1200];
// NES randomizer: roll 0-7; on the dummy 7 or a repeat of the previous piece, roll 0-7 again,
// add the previous piece's spawn orientation ID and take it mod 7 (a repeat can still happen)
const NES_TYPES = 'TJZOSLI';
const NES_SPAWN_ID = { T: 2, J: 7, Z: 8, O: 10, S: 11, L: 14, I: 18 };
function nesRoll(prev) {
  let i = Math.floor(Math.random() * 8);
  if (i === 7 || NES_TYPES[i] === prev) i = (Math.floor(Math.random() * 8) + (NES_SPAWN_ID[prev] || 0)) % 7;
  return NES_TYPES[i];
}

// SRS kick tables, [dx, dy] with y pointing up. Keys are "from"+"to" rotation states.
const KICKS = {
  JLSTZ: {
    '01': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '10': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    '12': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    '21': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '23': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
    '32': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '30': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '03': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
  },
  I: {
    '01': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
    '10': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
    '12': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
    '21': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
    '23': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
    '32': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
    '30': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
    '03': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
  },
  R180: {
    '02': [[0, 0], [0, 1], [1, 1], [-1, 1], [1, 0], [-1, 0]],
    '20': [[0, 0], [0, -1], [-1, -1], [1, -1], [-1, 0], [1, 0]],
    '13': [[0, 0], [1, 0], [1, 2], [1, 1], [0, 2], [0, 1]],
    '31': [[0, 0], [-1, 0], [-1, 2], [-1, 1], [0, 2], [0, 1]],
  },
};

// Quick Play: climb a tower measured in meters. Altitude rises with time and with attack
// (lines that would be sent to an opponent), both scaled by climb speed. Attack fills the climb
// speed bar; a full bar ranks climb speed up, an empty one ranks it down. Garbage arrives on a
// random timer that gets shorter, bigger and messier on higher floors.
const FLOORS = [
  [0, 'HALL OF BEGINNINGS'], [50, 'THE HOTEL'], [150, 'THE CASINO'], [300, 'THE ARENA'],
  [450, 'THE MUSEUM'], [650, 'ABANDONED OFFICES'], [850, 'THE LABORATORY'], [1100, 'THE CORE'],
  [1350, 'CORRUPTION'], [1650, 'PLATFORM OF THE GODS'],
];
const floorAt = alt => FLOORS.filter(f => alt >= f[0]).length;
const ATK_NONE = [0, 0, 1, 2, 4];
const ATK_MINI = [0, 0, 1];
const ATK_FULL = [0, 2, 4, 6];
const ATK_COMBO = [0, 0, 1, 1, 1, 2, 2, 3, 3, 4, 4, 4, 5];
const ATK_ALL_CLEAR = 10;
const CLIMB_PASSIVE = 0.4;   // meters per second at climb speed 1
const CLIMB_ATTACK = 2;      // meters per line of attack at climb speed 1
const climbMult = rank => 1 + 0.25 * (rank - 1);
const climbNeed = rank => 4 + 4 * rank;                  // attack to rank up
const climbDecay = rank => 0.25 + 0.15 * (rank - 1);    // bar drain per second
const GARBAGE_DELAY = 1000;  // ms before incoming garbage can enter the board
const GARBAGE_CAP = 8;       // most garbage rows that enter after one piece
const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const garbageInterval = f => (8 - 0.6 * (f - 1) + Math.random() * (6 - 0.4 * (f - 1))) * 1000;
const garbageSize = f => randInt(1 + Math.floor((f - 1) / 3), 2 + Math.floor((f - 1) / 2));
const garbageMess = f => 0.05 * (f - 1); // chance each row moves its hole

// ---------- settings ----------
const ACTIONS = [
  ['left', 'Move left'], ['right', 'Move right'], ['softDrop', 'Soft drop'], ['hardDrop', 'Hard drop'],
  ['cw', 'Rotate CW'], ['ccw', 'Rotate CCW'], ['r180', 'Rotate 180'], ['hold', 'Hold'],
];
const DEFAULTS = {
  das: 167, arr: 33, sdf: 6, ghost: true, grid: true, light: false, nesLevel: 0,
  keys: {
    left: ['ArrowLeft'], right: ['ArrowRight'], softDrop: ['ArrowDown'], hardDrop: ['Space'],
    cw: ['ArrowUp', 'KeyX'], ccw: ['KeyZ'], r180: ['KeyA'], hold: ['KeyC', 'ShiftLeft', 'ShiftRight'],
  },
};
let settings = loadSettings();
let gridColor = '#141a26';
let boardBgColor = '#07090d';
function applyTheme() {
  document.documentElement.dataset.theme = settings.light ? 'light' : 'dark';
  const cs = getComputedStyle(document.documentElement);
  gridColor = cs.getPropertyValue('--grid').trim();
  boardBgColor = cs.getPropertyValue('--board').trim();
}

function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem('tetrclone.settings'));
    if (s) return { ...structuredClone(DEFAULTS), ...s, keys: { ...DEFAULTS.keys, ...s.keys } };
  } catch (e) {}
  return structuredClone(DEFAULTS);
}
function saveSettings() {
  try { localStorage.setItem('tetrclone.settings', JSON.stringify(settings)); } catch (e) {}
}
function loadPB() {
  try { return JSON.parse(localStorage.getItem('tetrclone.pb')) || {}; } catch (e) { return {}; }
}
function savePB(pb) {
  try { localStorage.setItem('tetrclone.pb', JSON.stringify(pb)); } catch (e) {}
}

// ---------- state ----------
const $ = id => document.getElementById(id);
const boardCtx = $('board').getContext('2d');
const holdCtx = $('hold').getContext('2d');
const nextCtx = $('next').getContext('2d');

const down = new Set();
let G = null;          // current game
let mode = 'sprint';
let state = 'menu';    // menu | countdown | play | over
let flashes = [];
let undoStack = [];

const isDown = a => settings.keys[a].some(k => down.has(k));
const emptyRow = () => new Array(COLS).fill(0);

function newGame(m) {
  mode = m;
  G = {
    board: Array.from({ length: ROWS }, emptyRow),
    queue: [], piece: null, hold: null, holdUsed: false,
    time: 0, score: 0, lines: 0, level: m === 'nes' ? settings.nesLevel : 1, pieces: 0,
    start: settings.nesLevel,
    combo: -1, b2b: false,
    gravAcc: 0, lockT: 0, resets: 0, lowest: 0, lastRot: false, kick: 0,
    dasDir: 0, dasTime: 0, arrTime: 0, dasCharged: false,
    cd: 3000,
    // NES mode: frame clock, fall timer, soft drop timer and points, entry delay, DAS counter
    frameAcc: 0, fall: 0, sdT: 0, push: 0, are: 0, das: 0, dasNew: 0,
    rec: m === 'sprint' ? [] : null, // per-frame snapshots for the replay video
    // Quick Play: altitude, climb speed rank and bar, incoming garbage, time to the next garbage
    alt: 0, rank: 1, climb: 0, pending: [], gTimer: garbageInterval(1),
  };
  $('hold').parentElement.style.display = m === 'nes' ? 'none' : '';
  $('speedStat').style.display = m === 'quick' ? '' : 'none';
  $('scoreLabel').textContent = m === 'quick' ? 'ALTITUDE' : 'SCORE';
  $('levelLabel').textContent = m === 'quick' ? 'FLOOR' : 'LEVEL';
  flashes = [];
  undoStack = [];
  fillQueue();
  $('action').innerHTML = '';
  $('center').textContent = '';
  $('goalLabel').textContent = mode === 'sprint' ? 'LINES LEFT' : 'LINES';
  showOverlay(null);
  state = 'countdown';
  // keys already held when the round starts count for DAS
  const l = isDown('left'), r = isDown('right');
  if (l || r) { G.dasDir = r && !l ? 1 : -1; G.dasCharged = false; G.dasNew = G.dasDir; }
  updateHUD();
}

function fillQueue() {
  if (mode === 'nes') {
    while (G.queue.length < 2) G.queue.push(nesRoll(G.queue[G.queue.length - 1]));
    return;
  }
  while (G.queue.length < 14) {
    const bag = [...'IJLOSTZ'];
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    G.queue.push(...bag);
  }
}

// ---------- piece helpers ----------
const rotTable = () => mode === 'nes' ? NROT : ROT;
const cellsOf = p => rotTable()[p.type][p.rot].map(([x, y]) => [p.x + x, p.y + y]);
function collides(p) {
  for (const [x, y] of cellsOf(p)) {
    if (x < 0 || x >= COLS || y >= ROWS || (y >= 0 && G.board[y][x])) return true;
  }
  return false;
}
const grounded = () => collides({ ...G.piece, y: G.piece.y + 1 });

function spawn(type) {
  if (mode === 'nes') {
    // pivot at column 5 of the top visible row, fall timer restarts
    G.piece = { type, rot: 0, x: 5, y: VIS };
    G.fall = 0;
    if (collides(G.piece)) endGame(false);
    return;
  }
  G.piece = { type, rot: 0, x: 3, y: 19 };
  G.lastRot = false; G.kick = 0; G.lockT = 0; G.resets = 0; G.gravAcc = 0;
  if (collides(G.piece)) { endGame(false); return; }
  G.lowest = G.piece.y;
  if (!grounded()) { G.piece.y++; G.lowest = G.piece.y; }
}

function nextPiece() {
  const t = G.queue.shift();
  fillQueue();
  G.holdUsed = false;
  spawn(t);
}

// a successful move/rotate while on the stack refreshes lock delay (up to 15 times)
function onAdjust() {
  if ((grounded() || G.lockT > 0) && G.resets < 15) { G.lockT = 0; G.resets++; }
}

function tryMove(dx, dy, user) {
  const np = { ...G.piece, x: G.piece.x + dx, y: G.piece.y + dy };
  if (collides(np)) return false;
  G.piece = np;
  G.lastRot = false;
  if (np.y > G.lowest) { G.lowest = np.y; G.resets = 0; G.lockT = 0; }
  if (user) onAdjust();
  return true;
}

function rotate(delta) {
  const p = G.piece;
  if (p.type === 'O') return;
  const to = (p.rot + delta) % 4;
  if (mode === 'nes') {
    const np = { ...p, rot: to };
    if (!collides(np)) G.piece = np;
    return;
  }
  const table = delta === 2 ? KICKS.R180 : (p.type === 'I' ? KICKS.I : KICKS.JLSTZ);
  const kicks = table['' + p.rot + to];
  for (let i = 0; i < kicks.length; i++) {
    const np = { ...p, rot: to, x: p.x + kicks[i][0], y: p.y - kicks[i][1] };
    if (!collides(np)) {
      G.piece = np; G.lastRot = true; G.kick = i;
      if (np.y > G.lowest) { G.lowest = np.y; G.resets = 0; G.lockT = 0; }
      onAdjust();
      return;
    }
  }
}

function hardDrop() {
  let d = 0;
  while (tryMove(0, 1)) d++;
  G.score += d * 2;
  lock();
}

function doHold() {
  if (G.holdUsed) return;
  const cur = G.piece.type;
  if (G.hold) { const h = G.hold; G.hold = cur; spawn(h); }
  else { G.hold = cur; nextPiece(); }
  G.holdUsed = true;
}

function ghostY() {
  let p = G.piece;
  while (!collides({ ...p, y: p.y + 1 })) p = { ...p, y: p.y + 1 };
  return p.y;
}

// ---------- locking / scoring ----------
function detectSpin(p) {
  const occ = (x, y) => x < 0 || x >= COLS || y >= ROWS || G.board[y][x];
  const c = (dx, dy) => occ(p.x + dx, p.y + dy);
  const corners = { a: c(0, 0), b: c(2, 0), c: c(0, 2), d: c(2, 2) };
  const n = Object.values(corners).filter(Boolean).length;
  if (n < 3) return 'none';
  const front = [['a', 'b'], ['b', 'd'], ['c', 'd'], ['a', 'c']][p.rot];
  const frontFull = corners[front[0]] && corners[front[1]];
  return frontFull || G.kick === 4 ? 'full' : 'mini';
}

const SCORE_NONE = [0, 100, 300, 500, 800];
const SCORE_MINI = [100, 200, 400];
const SCORE_FULL = [400, 800, 1200, 1600];
const LINE_NAMES = ['', 'SINGLE', 'DOUBLE', 'TRIPLE', 'QUAD'];

function snapshot() {
  undoStack.push({
    board: G.board.map(r => r.slice()), queue: G.queue.slice(), hold: G.hold, holdUsed: G.holdUsed,
    score: G.score, lines: G.lines, level: G.level, pieces: G.pieces, combo: G.combo, b2b: G.b2b,
    type: G.piece.type,
  });
  if (undoStack.length > 200) undoStack.shift();
}

function undo() {
  if (mode !== 'zen' || !undoStack.length || (state !== 'play' && state !== 'over')) return;
  const { type, ...s } = undoStack.pop();
  Object.assign(G, s);
  flashes = [];
  $('action').innerHTML = '';
  showOverlay(null);
  state = 'play';
  spawn(type);
  updateHUD();
}

function lock() {
  if (mode === 'zen') snapshot();
  const p = G.piece;
  const cells = cellsOf(p);
  const spin = mode !== 'nes' && p.type === 'T' && G.lastRot ? detectSpin(p) : 'none';
  for (const [x, y] of cells) G.board[y][x] = p.type;
  G.pieces++;
  const lockOut = cells.every(([, y]) => y < VIS);

  const full = [];
  for (let y = 0; y < ROWS; y++) if (G.board[y].every(Boolean)) full.push(y);
  const n = full.length;

  if (n) {
    for (const y of full) flashes.push({ row: y, t: 0 });
    G.board = G.board.filter((_, i) => !full.includes(i));
    while (G.board.length < ROWS) G.board.unshift(emptyRow());
  }

  const lines = [];
  let pts = 0;
  const difficult = n > 0 && (n === 4 || spin !== 'none');
  if (spin !== 'none') lines.push(`T-SPIN${spin === 'mini' ? ' MINI' : ''}${n ? ' ' + LINE_NAMES[n] : ''}`);
  else if (n) lines.push(LINE_NAMES[n]);

  if (mode === 'nes') {
    // line clears scale with level + 1; soft drop adds 1 per row pushed down
    pts = NES_SCORE[n] * (G.level + 1) + G.push;
    G.push = 0;
  } else {
    if (mode === 'quick' && n) {
      let atk = (spin === 'full' ? ATK_FULL : spin === 'mini' ? ATK_MINI : ATK_NONE)[n];
      if (difficult && G.b2b) atk++;
      atk += ATK_COMBO[Math.min(G.combo + 1, ATK_COMBO.length - 1)];
      if (G.board.every(r => r.every(c => !c))) atk += ATK_ALL_CLEAR;
      if (atk) { lines.push(`+${atk} ATTACK`); climbAttack(atk, lines); }
    }
    if (spin === 'full') pts = SCORE_FULL[n];
    else if (spin === 'mini') pts = SCORE_MINI[n];
    else pts = SCORE_NONE[n];
    pts *= G.level;

    if (n) {
      if (difficult && G.b2b) { pts = Math.floor(pts * 1.5); lines.push('BACK-TO-BACK'); }
      G.b2b = difficult ? true : false;
      G.combo++;
      if (G.combo > 0) { pts += 50 * G.combo * G.level; lines.push(`${G.combo} COMBO`); }
    } else {
      G.combo = -1;
    }

    const pc = n > 0 && G.board.every(r => r.every(c => !c));
    if (pc) { pts += 3500 * G.level; lines.push('ALL CLEAR'); }
  }
  G.score += pts;
  G.lines += n;
  if (mode === 'nes') {
    // the first level up comes after min(start*10+10, max(100, start*10-50)) lines, then every 10
    const first = Math.min(G.start * 10 + 10, Math.max(100, G.start * 10 - 50));
    G.level = G.lines < first ? G.start : G.start + 1 + Math.floor((G.lines - first) / 10);
  }
  else if (mode !== 'sprint' && mode !== 'quick') G.level = 1 + Math.floor(G.lines / 10);

  if (lines.length) popup(lines);
  G.piece = null;

  if (mode === 'sprint' && G.lines >= 40) { endGame(true); return; }
  if (lockOut && !n) { endGame(false); return; }
  // garbage waits while you keep clearing lines
  if (mode === 'quick' && !n && !takeGarbage()) { endGame(false); return; }
  if (mode === 'nes') {
    // entry delay: 10 frames in the bottom two rows, +2 per 4 rows higher, plus the line clear animation
    const h = ROWS - 1 - p.y;
    G.are = 10 + 2 * Math.min(4, Math.floor((h + 2) / 4)) + (n ? 18 : 0);
    return;
  }
  nextPiece();
}

function popup(lines) {
  const el = $('action');
  el.innerHTML = lines.map((l, i) => `<div class="a${Math.min(i + 1, 3)}">${l}</div>`).join('');
  el.classList.remove('pop');
  void el.offsetWidth;
  el.classList.add('pop');
}

// ---------- quick play ----------
// a new floor is announced in msgs when given (the line clear popup), else in its own popup
function climb(meters, msgs) {
  const before = floorAt(G.alt);
  G.alt += meters;
  G.level = floorAt(G.alt);
  if (G.level === before) return;
  const m = [`FLOOR ${G.level}`, FLOORS[G.level - 1][1]];
  if (msgs) msgs.unshift(...m); else popup(m);
}

// attack cancels incoming garbage first, and all of it lifts you and fills the climb speed bar
function climbAttack(atk, msgs) {
  climb(atk * CLIMB_ATTACK * climbMult(G.rank), msgs);
  let left = atk;
  while (left && G.pending.length) {
    const e = G.pending[0], k = Math.min(left, e.lines);
    e.lines -= k; left -= k;
    if (!e.lines) G.pending.shift();
  }
  G.climb += atk;
  while (G.climb >= climbNeed(G.rank)) { G.climb -= climbNeed(G.rank); G.rank++; }
}

function updateQuick(dt) {
  climb(dt / 1000 * CLIMB_PASSIVE * climbMult(G.rank));
  G.climb -= dt / 1000 * climbDecay(G.rank);
  if (G.climb < 0) {
    if (G.rank > 1) { G.rank--; G.climb = climbNeed(G.rank) / 2; }
    else G.climb = 0;
  }
  for (const e of G.pending) e.t -= dt;
  G.gTimer -= dt;
  if (G.gTimer <= 0) {
    G.pending.push({ lines: garbageSize(G.level), hole: randInt(0, COLS - 1), t: GARBAGE_DELAY });
    G.gTimer = garbageInterval(G.level);
  }
}

// raise garbage that finished its delay into the board; false when it pushes blocks out the top
function takeGarbage() {
  let cap = GARBAGE_CAP;
  while (cap && G.pending.length && G.pending[0].t <= 0) {
    const e = G.pending[0];
    for (; cap && e.lines; cap--, e.lines--) {
      if (G.board[0].some(Boolean)) return false;
      if (Math.random() < garbageMess(G.level)) e.hole = (e.hole + randInt(1, COLS - 1)) % COLS;
      G.board.shift();
      G.board.push(Array.from({ length: COLS }, (_, x) => x === e.hole ? 0 : 'G'));
    }
    if (!e.lines) G.pending.shift();
  }
  return true;
}

// ---------- game flow ----------
function fmtTime(ms) {
  const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60, f = Math.floor(ms % 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(f).padStart(3, '0')}`;
}

function endGame(win) {
  state = 'over';
  const pb = loadPB();
  let title, body, newPB = false;
  const pps = (G.pieces / (G.time / 1000 || 1)).toFixed(2);
  if (mode === 'sprint') {
    if (win) {
      if (!pb.sprint || G.time < pb.sprint) { pb.sprint = G.time; newPB = true; }
      title = '40 LINES COMPLETE';
      body = `<b>${fmtTime(G.time)}</b><br>${G.pieces} pieces · ${pps} PPS`;
    } else {
      title = 'TOPPED OUT';
      body = `${G.lines} / 40 lines<br>${fmtTime(G.time)}`;
    }
  } else if (mode === 'blitz' || mode === 'nes') {
    if (!pb[mode] || G.score > pb[mode]) { pb[mode] = G.score; newPB = true; }
    title = win ? 'TIME!' : mode === 'nes' ? 'GAME OVER' : 'TOPPED OUT';
    body = `<b>${G.score.toLocaleString()}</b><br>${G.lines} lines · level ${G.level} · ${pps} PPS`;
  } else if (mode === 'quick') {
    if (!pb.quick || G.alt > pb.quick) { pb.quick = G.alt; newPB = true; }
    title = 'TOPPED OUT';
    body = `<b>${Math.floor(G.alt).toLocaleString()} m</b><br>floor ${G.level} · ${FLOORS[G.level - 1][1]}` +
      `<br>${G.lines} lines · ${pps} PPS<br>${fmtTime(G.time)}`;
  } else {
    title = 'TOPPED OUT';
    body = `<b>${G.score.toLocaleString()}</b><br>${G.lines} lines · level ${G.level}<br>${fmtTime(G.time)}`;
  }
  if (newPB) { body += '<br>NEW PERSONAL BEST!'; savePB(pb); }
  G.piece = null;
  lastReplay = null;
  if (mode === 'sprint' && win && G.rec && G.time < REPLAY_MAX_MS && canReplay) {
    recordFrame();
    lastReplay = G.rec;
  }
  $('resReplay').style.display = lastReplay ? '' : 'none';
  $('resTitle').textContent = title;
  $('resBody').innerHTML = body;
  showOverlay('result');
  updateHUD();
}

function showMenu() {
  state = 'menu';
  $('center').textContent = '';
  const pb = loadPB();
  $('pbs').innerHTML =
    (pb.sprint ? `40 LINES best: ${fmtTime(pb.sprint)}<br>` : '') +
    (pb.blitz ? `BLITZ best: ${pb.blitz.toLocaleString()}<br>` : '') +
    (pb.quick ? `QUICK PLAY best: ${Math.floor(pb.quick).toLocaleString()} m<br>` : '') +
    (pb.nes ? `NES best: ${pb.nes.toLocaleString()}` : '');
  showOverlay('menu');
}

function showOverlay(id) {
  for (const o of ['menu', 'result', 'settings']) $(o).classList.toggle('hidden', o !== id);
}

function gravityMs() {
  if (mode === 'sprint' || mode === 'zen') return 1000;
  const L = G.level;
  return Math.max(1, Math.pow(0.8 - (L - 1) * 0.007, L - 1) * 1000);
}

// ---------- input ----------
function actionsFor(code) {
  return ACTIONS.map(a => a[0]).filter(a => settings.keys[a].includes(code));
}

function pressDir(dir) {
  G.dasDir = dir; G.dasTime = 0; G.arrTime = 0; G.dasCharged = false; G.dasNew = dir;
  if (state === 'play' && G.piece && mode !== 'nes') tryMove(dir, 0, true);
}

function releaseDir(dir) {
  if (G.dasDir !== dir) return;
  const other = dir === -1 ? isDown('right') : isDown('left');
  if (other) { G.dasDir = -dir; G.dasTime = 0; G.arrTime = 0; G.dasCharged = false; G.dasNew = G.dasDir; }
  else G.dasDir = 0;
}

let rebinding = null;

addEventListener('keydown', e => {
  if (rebinding) {
    e.preventDefault();
    if (e.code !== 'Escape') {
      settings.keys[rebinding.action] = [e.code];
      saveSettings();
    }
    rebinding = null;
    buildKeyUI();
    return;
  }
  if (e.target.tagName === 'INPUT') return;
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); undo(); return; }
  const acts = actionsFor(e.code);
  if (acts.length || e.code === 'Escape' || e.code === 'KeyR') e.preventDefault();
  if (e.repeat) return;
  down.add(e.code);

  if (e.code === 'Escape') { showMenu(); return; }
  if (e.code === 'KeyR' && state !== 'menu') { newGame(mode); return; }
  if (!G || (state !== 'play' && state !== 'countdown')) return;

  for (const a of acts) {
    if (a === 'left') pressDir(-1);
    else if (a === 'right') pressDir(1);
    else if (state === 'play' && G.piece) {
      if (a === 'cw') rotate(1);
      else if (a === 'ccw') rotate(3);
      else if (mode === 'nes') continue; // NES has no 180 rotation, hold or hard drop
      else if (a === 'r180') rotate(2);
      else if (a === 'hold') doHold();
      else if (a === 'hardDrop') hardDrop();
    }
    if (state !== 'play') break;
  }
});

addEventListener('keyup', e => {
  down.delete(e.code);
  if (!G) return;
  for (const a of actionsFor(e.code)) {
    if (a === 'left') releaseDir(-1);
    if (a === 'right') releaseDir(1);
  }
});

addEventListener('blur', () => { down.clear(); if (G) G.dasDir = 0; });

// ---------- update ----------
function update(dt) {
  if (state === 'countdown') {
    G.cd -= dt;
    const n = Math.ceil(G.cd / 1000);
    $('center').textContent = G.cd > 0 ? n : '';
    if (G.cd <= 0) { state = 'play'; nextPiece(); }
    return;
  }
  if (state !== 'play') return;
  if (mode === 'nes') { updateNES(dt); return; }
  if (!G.piece) return;

  G.time += dt;
  if (mode === 'blitz' && G.time >= 120000) { G.time = 120000; endGame(true); return; }
  if (mode === 'quick') updateQuick(dt);

  // DAS / ARR
  if (G.dasDir) {
    G.dasTime += dt;
    if (!G.dasCharged && G.dasTime >= settings.das) { G.dasCharged = true; G.arrTime = settings.arr; }
    if (G.dasCharged) {
      if (settings.arr === 0) { while (tryMove(G.dasDir, 0, true)); }
      else {
        G.arrTime += dt;
        let guard = 0;
        while (G.arrTime >= settings.arr && guard++ < 20) {
          G.arrTime -= settings.arr;
          if (!tryMove(G.dasDir, 0, true)) { G.arrTime = 0; break; }
        }
      }
    }
  }

  // gravity & soft drop
  const sd = isDown('softDrop');
  if (sd && settings.sdf > 40) {
    while (tryMove(0, 1)) G.score++;
  } else {
    const grav = gravityMs();
    const iv = sd ? Math.min(grav, 400) / settings.sdf : grav;
    G.gravAcc += dt;
    let guard = 0;
    while (G.gravAcc >= iv && guard++ < 60) {
      if (tryMove(0, 1)) { G.gravAcc -= iv; if (sd) G.score++; }
      else { G.gravAcc = 0; break; }
    }
  }

  // lock delay
  if (grounded()) {
    G.lockT += dt;
    if (G.lockT >= 500) lock();
  }
  for (const f of flashes) f.t += dt;
  flashes = flashes.filter(f => f.t < 250);
  updateHUD();
}

// NES mode runs on the console's 60.0988 Hz frame clock
function updateNES(dt) {
  G.time += dt;
  G.frameAcc += dt;
  while (G.frameAcc >= NES_FRAME && state === 'play') {
    G.frameAcc -= NES_FRAME;
    nesFrame();
  }
  for (const f of flashes) f.t += dt;
  flashes = flashes.filter(f => f.t < 250);
  updateHUD();
}

function nesFrame() {
  if (!G.piece) {
    if (--G.are <= 0) nextPiece();
    return;
  }
  const l = isDown('left'), r = isDown('right'), d = isDown('softDrop');

  // shift: move on press, then after 16 frames every 6 frames; ignored while down is held.
  // A blocked shift leaves DAS fully charged.
  if (!d) {
    if (G.dasNew) { const dir = G.dasNew; G.dasNew = 0; G.das = 0; if (!tryMove(dir, 0)) G.das = 16; }
    else if (G.dasDir && ++G.das >= 16) { G.das = 10; if (!tryMove(G.dasDir, 0)) G.das = 16; }
  }

  // drop: soft drop (down alone) moves 1 row per 2 frames; gravity by level.
  // The piece locks as soon as a drop is blocked (no lock delay).
  let drop = false, soft = false;
  if (d && !l && !r) { if (++G.sdT >= 2) { G.sdT = 0; drop = soft = true; } }
  else { G.sdT = 0; G.push = 0; }
  if (++G.fall >= nesGravity(G.level)) drop = true;
  if (drop) {
    G.fall = 0;
    if (tryMove(0, 1)) { if (soft) G.push++; }
    else lock();
  }
}

// ---------- rendering ----------
function drawCell(ctx, x, y, color, size, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = 'rgba(255,255,255,.28)';
  ctx.fillRect(x, y, size, 3);
  ctx.fillRect(x, y, 3, size);
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.fillRect(x, y + size - 3, size, 3);
  ctx.fillRect(x + size - 3, y, 3, size);
  ctx.globalAlpha = 1;
}

// what the board and side panels show right now
function viewOf() {
  const p = G.piece && state === 'play' ? G.piece : null;
  return {
    board: G.board,
    piece: p && {
      type: p.type, cells: cellsOf(p),
      ghost: settings.ghost && mode !== 'nes' ? cellsOf({ ...p, y: ghostY() }) : null,
    },
    flashes: flashes.map(f => ({ ...f })),
    hold: G.hold, holdUsed: G.holdUsed, queue: G.queue.slice(0, mode === 'nes' ? 1 : 5),
    garbage: G.pending.map(e => ({ lines: e.lines, ready: e.t <= 0 })),
  };
}

function render() {
  const v = G && viewOf();
  drawBoard(boardCtx, v);
  if (!v) return;
  holdCtx.clearRect(0, 0, 120, 90);
  nextCtx.clearRect(0, 0, 120, 330);
  drawMini(holdCtx, 120, 90, v.hold ? [v.hold] : [], v.holdUsed);
  drawMini(nextCtx, 120, 330, v.queue, false);
}

function drawBoard(c, v) {
  c.clearRect(0, 0, 300, 600);
  c.fillStyle = boardBgColor;
  c.fillRect(0, 0, 300, 600);
  if (settings.grid) {
    c.strokeStyle = gridColor;
    c.lineWidth = 1;
    c.beginPath();
    for (let i = 1; i < COLS; i++) { c.moveTo(i * CELL + .5, 0); c.lineTo(i * CELL + .5, 600); }
    for (let i = 1; i < VIS; i++) { c.moveTo(0, i * CELL + .5); c.lineTo(300, i * CELL + .5); }
    c.stroke();
  }
  if (!v) return;
  for (let y = VIS; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      const t = v.board[y][x];
      if (t) drawCell(c, x * CELL, (y - VIS) * CELL, COLORS[t], CELL);
    }
  const p = v.piece;
  if (p) {
    if (p.ghost) for (const [x, y] of p.ghost) if (y >= VIS) drawCell(c, x * CELL, (y - VIS) * CELL, COLORS[p.type], CELL, .28);
    for (const [x, y] of p.cells) if (y >= VIS) drawCell(c, x * CELL, (y - VIS) * CELL, COLORS[p.type], CELL);
  }
  for (const f of v.flashes) {
    if (f.row < VIS) continue;
    c.fillStyle = `rgba(255,255,255,${0.7 * (1 - f.t / 250)})`;
    c.fillRect(0, (f.row - VIS) * CELL, 300, CELL);
  }
  // incoming garbage meter along the left edge, oldest at the bottom; red once it can enter
  let gy = 600;
  for (const g of v.garbage || []) {
    const h = Math.min(g.lines * CELL, gy);
    if (h <= 0) break;
    gy -= h;
    c.fillStyle = g.ready ? '#ff3b4f' : '#f3a33a';
    c.fillRect(0, gy + 1, 5, h - 2);
  }
}

function drawMini(ctx, w, h, types, dim, table = rotTable()) {
  const s = 22, slot = 66;
  types.forEach((t, i) => {
    const cells = table[t][0];
    const xs = cells.map(c => c[0]), ys = cells.map(c => c[1]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const ox = (w - (maxX - minX + 1) * s) / 2 - minX * s;
    const oy = i * slot + (slot - (maxY - minY + 1) * s) / 2 - minY * s + (h === 90 ? 12 : 0);
    for (const [x, y] of cells) drawCell(ctx, ox + x * s, oy + y * s, dim ? '#555c6e' : COLORS[t], s);
  });
}

function updateHUD() {
  if (!G) return;
  $('time').textContent = mode === 'blitz' ? fmtTime(Math.max(0, 120000 - G.time)) : fmtTime(G.time);
  $('lines').textContent = mode === 'sprint' ? Math.max(0, 40 - G.lines) : G.lines;
  $('score').textContent = mode === 'quick' ? `${Math.floor(G.alt).toLocaleString()} m` : G.score.toLocaleString();
  $('level').textContent = G.level;
  if (mode === 'quick') {
    $('speed').textContent = `${G.rank} · ×${climbMult(G.rank).toFixed(2)}`;
    $('climbBar').style.width = `${Math.min(100, G.climb / climbNeed(G.rank) * 100)}%`;
  }
  $('pieces').textContent = G.pieces;
  $('pps').textContent = (G.time > 0 ? G.pieces / (G.time / 1000) : 0).toFixed(2);
}

let last = performance.now();
function frame(t) {
  const dt = Math.min(t - last, 100);
  last = t;
  if (G) update(dt);
  if (G && G.rec && state === 'play') recordFrame();
  render();
  requestAnimationFrame(frame);
}

// ---------- replay video ----------
// A 40 lines run records what was on screen every frame; a finish under REPLAY_MAX_MS can be
// downloaded as a video, made by drawing the frames again on a hidden canvas.
const REPLAY_MAX_MS = 60000;
const REPLAY_HOLD_MS = 2500; // final screen shown at the end of the video
const RW = 644, RH = 644, REPLAY_FPS = 60;
const replayMime = typeof MediaRecorder === 'undefined' ? null :
  ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t));
const canReplay = !!replayMime || typeof VideoEncoder !== 'undefined';
let lastReplay = null;
let exporting = false;

function recordFrame() {
  if (G.time >= REPLAY_MAX_MS) { G.rec = null; return; }
  const v = viewOf();
  const prev = G.rec[G.rec.length - 1];
  // the board only changes when a piece locks, so frames between locks share one copy
  v.board = prev && prev.ver === G.pieces ? prev.board : G.board.map(r => r.slice());
  v.ver = G.pieces;
  v.time = G.time; v.lines = G.lines; v.pieces = G.pieces;
  G.rec.push(v);
}

function drawReplayFrame(ctx, f, done) {
  const cs = getComputedStyle(document.documentElement);
  const css = k => cs.getPropertyValue(k).trim();
  ctx.fillStyle = css('--bg');
  ctx.fillRect(0, 0, RW, RH);
  const panel = (x, y, w, h, title) => {
    ctx.fillStyle = css('--panel');
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = css('--border');
    ctx.lineWidth = 1;
    ctx.strokeRect(x + .5, y + .5, w - 1, h - 1);
    if (title) {
      ctx.fillStyle = css('--muted');
      ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(title, x + w / 2, y + 20);
    }
  };

  // hold and next
  panel(20, 20, 136, 124, 'HOLD');
  ctx.save(); ctx.translate(28, 46);
  drawMini(ctx, 120, 90, f.hold ? [f.hold] : [], f.holdUsed, ROT);
  ctx.restore();
  panel(488, 20, 136, 364, 'NEXT');
  ctx.save(); ctx.translate(496, 46);
  drawMini(ctx, 120, 330, f.queue, false, ROT);
  ctx.restore();

  // stats
  const pps = f.time > 0 ? f.pieces / (f.time / 1000) : 0;
  panel(20, 156, 136, 208);
  ctx.textAlign = 'right';
  [['TIME', fmtTime(f.time), 24], ['LINES LEFT', Math.max(0, 40 - f.lines), 20],
   ['PIECES', f.pieces, 20], ['PPS', pps.toFixed(2), 20]].forEach(([label, val, size], i) => {
    const y = 180 + i * 48;
    ctx.fillStyle = css('--muted');
    ctx.font = '10px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(label, 148, y);
    ctx.fillStyle = css('--text');
    ctx.font = `${size}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillText(String(val), 148, y + size + 2);
  });
  ctx.fillStyle = css('--muted');
  ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('TETR CLONE · 40 LINES', 624, 404);

  // board
  ctx.fillStyle = css('--boardborder');
  ctx.fillRect(170, 20, 304, 604);
  ctx.save(); ctx.translate(172, 22);
  drawBoard(ctx, f);
  if (done) {
    ctx.fillStyle = css('--overlay');
    ctx.fillRect(0, 0, 300, 600);
    ctx.textAlign = 'center';
    ctx.fillStyle = css('--text');
    ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('40 LINES COMPLETE', 150, 270);
    ctx.fillStyle = css('--yellow');
    ctx.font = '700 38px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(fmtTime(f.time), 150, 320);
    ctx.fillStyle = css('--text');
    ctx.font = '15px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`${f.pieces} pieces · ${pps.toFixed(2)} PPS`, 150, 350);
  }
  ctx.restore();
}

// Fast path: draw each frame and hand it to the browser's video encoder with its own timestamp,
// so the export runs as fast as the encoder allows and keeps going in a background tab.
const AVC_CODECS = ['avc1.640028', 'avc1.4d0028', 'avc1.42001f'];
async function webCodecsConfig() {
  if (typeof VideoEncoder === 'undefined' || typeof Mp4Muxer === 'undefined') return null;
  for (const codec of AVC_CODECS) {
    const cfg = { codec, width: RW, height: RH, bitrate: 8e6, framerate: REPLAY_FPS, avc: { format: 'avc' } };
    try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return cfg; } catch (e) {}
  }
  return null;
}

async function encodeFast(rec, ctx, cfg, end, progress) {
  const muxer = new Mp4Muxer.Muxer({
    target: new Mp4Muxer.ArrayBufferTarget(),
    video: { codec: 'avc', width: RW, height: RH, frameRate: REPLAY_FPS },
    fastStart: 'in-memory',
  });
  let err = null;
  const enc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: e => { err = e; } });
  enc.configure(cfg);
  const n = Math.ceil((end + REPLAY_HOLD_MS) / 1000 * REPLAY_FPS), us = 1e6 / REPLAY_FPS;
  for (let k = 0, i = 0; k <= n; k++) {
    const t = k * 1000 / REPLAY_FPS;
    while (i < rec.length - 1 && rec[i + 1].time <= t) i++;
    drawReplayFrame(ctx, rec[i], t >= end);
    const vf = new VideoFrame(ctx.canvas, { timestamp: Math.round(k * us), duration: Math.round(us) });
    enc.encode(vf, { keyFrame: k % (REPLAY_FPS * 2) === 0 });
    vf.close();
    // flushing every half second bounds memory and lets the page update the progress label
    if (k % 30 === 29) { await enc.flush(); if (err) throw err; progress(k / n); }
  }
  await enc.flush();
  if (err) throw err;
  enc.close();
  muxer.finalize();
  return new Blob([muxer.target.buffer], { type: 'video/mp4' });
}

// Fallback: play the replay on the canvas in real time and record it. Needs the tab visible.
function recordRealtime(rec, ctx, end, progress) {
  return new Promise(resolve => {
    drawReplayFrame(ctx, rec[0], false);
    const mr = new MediaRecorder(ctx.canvas.captureStream(REPLAY_FPS), { mimeType: replayMime, videoBitsPerSecond: 8e6 });
    const chunks = [];
    mr.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    // A hidden tab gets no animation frames while the recorder keeps running, which would freeze
    // the video on one frame. Pause the recorder while hidden, and advance the replay clock only by
    // the time between drawn frames (capped) so it never jumps ahead after a stall.
    const onVis = () => {
      if (document.hidden && mr.state === 'recording') mr.pause();
      else if (!document.hidden && mr.state === 'paused') mr.resume();
    };
    document.addEventListener('visibilitychange', onVis);
    mr.onstop = () => {
      document.removeEventListener('visibilitychange', onVis);
      resolve(new Blob(chunks, { type: replayMime.split(';')[0] }));
    };
    mr.start();
    const total = end + REPLAY_HOLD_MS;
    let prev = performance.now(), t = 0, i = 0;
    const step = now => {
      t += Math.min(Math.max(0, now - prev), 100);
      prev = now;
      while (i < rec.length - 1 && rec[i + 1].time <= t) i++;
      drawReplayFrame(ctx, rec[i], t >= end);
      progress(t / total, ' · keep this tab open');
      if (t < total) requestAnimationFrame(step);
      else mr.stop();
    };
    requestAnimationFrame(step);
  });
}

async function exportReplay(rec) {
  if (exporting || !rec) return;
  exporting = true;
  const label = $('resReplay').querySelector('small');
  const progress = (p, note = '') => { label.textContent = `Rendering ${Math.min(99, Math.floor(p * 100))}%${note}`; };
  const cv = document.createElement('canvas');
  cv.width = RW; cv.height = RH;
  const ctx = cv.getContext('2d');
  const end = rec[rec.length - 1].time;
  progress(0);
  let blob = null;
  const cfg = await webCodecsConfig();
  if (cfg) {
    try { blob = await encodeFast(rec, ctx, cfg, end, progress); }
    catch (e) { console.error('WebCodecs replay export failed', e); }
  }
  if (!blob && replayMime) blob = await recordRealtime(rec, ctx, end, progress);
  if (blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `tetrclone-40l-${fmtTime(end).replace(/[:.]/g, '-')}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  label.textContent = blob ? 'Video of this run' : 'Export failed in this browser';
  exporting = false;
}
$('resReplay').onclick = () => exportReplay(lastReplay);

// ---------- menu / settings UI ----------
document.querySelectorAll('#menu [data-mode]').forEach(b => b.onclick = () => newGame(b.dataset.mode));
function showNesLevel() {
  $('nesLevel').value = settings.nesLevel;
  document.querySelectorAll('.nesLevelV').forEach(e => e.textContent = settings.nesLevel);
}
showNesLevel();
$('nesLevel').oninput = () => {
  settings.nesLevel = +$('nesLevel').value;
  showNesLevel();
  saveSettings();
};
$('resRetry').onclick = () => newGame(mode);
$('resMenu').onclick = showMenu;
$('openSettings').onclick = () => { syncSettingsUI(); showOverlay('settings'); };
$('closeSettings').onclick = showMenu;
$('resetSettings').onclick = () => { settings = structuredClone(DEFAULTS); saveSettings(); applyTheme(); syncSettingsUI(); showNesLevel(); };

function syncSettingsUI() {
  for (const k of ['das', 'arr', 'sdf']) {
    $(k).value = settings[k];
    $(k + 'V').textContent = fmtSetting(k, settings[k]);
  }
  $('ghost').checked = settings.ghost;
  $('grid').checked = settings.grid;
  $('light').checked = settings.light;
  buildKeyUI();
}
function fmtSetting(k, v) {
  if (k === 'sdf') return v > 40 ? 'INF' : v + 'x';
  return v + ' ms';
}
for (const k of ['das', 'arr', 'sdf']) {
  $(k).oninput = () => {
    settings[k] = +$(k).value;
    $(k + 'V').textContent = fmtSetting(k, settings[k]);
    saveSettings();
  };
}
$('ghost').onchange = () => { settings.ghost = $('ghost').checked; saveSettings(); };
$('light').onchange = () => { settings.light = $('light').checked; saveSettings(); applyTheme(); };
$('grid').onchange = () => { settings.grid = $('grid').checked; saveSettings(); };

function prettyKey(code) {
  const m = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Shift' };
  return m[code] || code.replace(/^Key/, '').replace(/^Digit/, '');
}
function buildKeyUI() {
  const el = $('keys');
  el.innerHTML = '';
  for (const [a, label] of ACTIONS) {
    const span = document.createElement('span');
    span.textContent = label;
    const b = document.createElement('button');
    const names = [...new Set(settings.keys[a].map(prettyKey))];
    b.textContent = rebinding && rebinding.action === a ? 'press a key…' : names.join(' / ');
    if (rebinding && rebinding.action === a) b.classList.add('listening');
    b.onclick = () => { rebinding = { action: a }; buildKeyUI(); };
    el.append(span, b);
  }
}

applyTheme();
showMenu();
requestAnimationFrame(frame);
