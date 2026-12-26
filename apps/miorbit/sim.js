// miOrbit rules and physics. No DOM, no rendering: runs the same in the browser and in Node.
// The board is a plane with the star at (0,0). Player 0's rail points to -y, player 1's to +y.

export const C = {
  GM: 36,            // star's pull: lower is slower
  G: 0.12,           // marble-to-marble pull
  DT: 1 / 120,
  STAR: 1.0,
  R: 0.34,           // marble radius
  EDGE: 11.2,        // past this a marble is lost
  BANDS: [2.2, 4.7, 7.2, 9.9],   // shell limits, by average orbit distance
  RAIL: [2.4, 9.8],
  VMAX: 5.4,
  BOUNCE: 0.6,       // 1 is a perfect bounce, 0 is a dead thud
  HEAVY: 4,          // a lit marble weighs this much more than a loose one
  KNOCK: 1.0,        // a bump that changes a marble's speed by less than this does not put it out
  MAG: 1, RELOAD: 5,
  MAXLIVE: 3,        // per player
  GOAL: 100,         // points to win; a lit marble earns 1 a second, 2 with all orbits held
};
export const SHELLS = ['Inner', 'Middle', 'Outer'];
const TAU = Math.PI * 2;

export function newRound(opts = {}) {
  return {
    tick: 0, nextId: 1, marbles: [], goal: opts.goal ?? C.GOAL,
    p: [0, 1].map(() => ({ mag: C.MAG, load: 0, held: [false, false, false], lit: 0, pts: 0, all: false })),
    winner: -1, ev: [],
  };
}

export const clone = s => ({
  ...s, ev: [], marbles: s.marbles.map(m => ({ ...m })),
  p: s.p.map(q => ({ ...q, held: [...q.held] })),
});

// Average distance (semi-major axis), nearest and farthest point of the orbit through (x,y,vx,vy).
export function orbit(x, y, vx, vy) {
  const r = Math.hypot(x, y), v2 = vx * vx + vy * vy;
  const inv = 2 / r - v2 / C.GM;
  if (inv <= 1e-6) return { a: Infinity, e: 1, near: 0, far: Infinity };
  const a = 1 / inv, h = x * vy - y * vx;
  const e = Math.sqrt(Math.max(0, 1 - h * h / (C.GM * a)));
  return { a, e, near: a * (1 - e), far: a * (1 + e) };
}
export function shellOf(a) {
  const b = C.BANDS;
  return a < b[0] || a >= b[3] ? -1 : a < b[1] ? 0 : a < b[2] ? 1 : 2;
}
// What a shot will do if nothing touches it.
export function forecast(o) {
  if (o.near < C.STAR + C.R) return { ok: false, shell: -1, text: 'Falls into the star' };
  if (o.far > C.EDGE) return { ok: false, shell: -1, text: 'Flies off the board' };
  const s = shellOf(o.a);
  return s < 0 ? { ok: false, shell: -1, text: 'Too close to the star' } : { ok: true, shell: s, text: SHELLS[s] + ' orbit' };
}

export function canShoot(s, who) { return s.winner < 0 && s.p[who].mag > 0; }

export const mass = m => (m.lit ? C.HEAVY : 1);
// The marble a new shot would replace: the oldest loose one, or the oldest lit one if all are lit.
export function nextOut(s, who) {
  const mine = s.marbles.filter(m => m.o === who);
  return mine.length < C.MAXLIVE ? null : mine.find(m => !m.lit) || mine[0];
}

export function shoot(s, who, r, vx, vy) {
  if (!canShoot(s, who) || ![r, vx, vy].every(Number.isFinite)) return null;
  r = Math.min(C.RAIL[1], Math.max(C.RAIL[0], r));
  const v = Math.hypot(vx, vy);
  if (v > C.VMAX) { vx *= C.VMAX / v; vy *= C.VMAX / v; }
  const old = nextOut(s, who);
  if (old) {
    s.marbles.splice(s.marbles.indexOf(old), 1);
    s.ev.push({ k: 'retire', x: old.x, y: old.y, o: who });
  }
  const m = { id: s.nextId++, o: who, x: 0, y: who ? r : -r, vx, vy, lit: false, sw: 0, sh: -1 };
  s.marbles.push(m);
  s.p[who].mag--;
  s.ev.push({ k: 'shoot', x: m.x, y: m.y, o: who, id: m.id });
  return m;
}

function pull(ms, ax, ay) {
  const n = ms.length;
  for (let i = 0; i < n; i++) {
    const m = ms[i], r2 = m.x * m.x + m.y * m.y, k = -C.GM / (r2 * Math.sqrt(r2));
    ax[i] = m.x * k; ay[i] = m.y * k;
  }
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const dx = ms[j].x - ms[i].x, dy = ms[j].y - ms[i].y;
    const d2 = dx * dx + dy * dy + 0.2, k = C.G / (d2 * Math.sqrt(d2));
    const mi = mass(ms[i]) * k, mj = mass(ms[j]) * k;
    ax[i] += dx * mj; ay[i] += dy * mj; ax[j] -= dx * mi; ay[j] -= dy * mi;
  }
}
const AX = new Float64Array(64), AY = new Float64Array(64);

export function step(s, dt = C.DT) {
  const ms = s.marbles;
  if (ms.length) {
    pull(ms, AX, AY);                        // kick - drift - kick keeps orbits closed
    for (let i = 0; i < ms.length; i++) {
      const m = ms[i], ox = m.x, oy = m.y;
      m.vx += AX[i] * dt / 2; m.vy += AY[i] * dt / 2;
      m.x += m.vx * dt; m.y += m.vy * dt;
      m.sw += Math.atan2(ox * m.y - oy * m.x, ox * m.x + oy * m.y);
    }
    pull(ms, AX, AY);
    for (let i = 0; i < ms.length; i++) { ms[i].vx += AX[i] * dt / 2; ms[i].vy += AY[i] * dt / 2; }

    for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) {
      const a = ms[i], b = ms[j], dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
      if (d2 >= 4 * C.R * C.R) continue;
      const d = Math.sqrt(d2) || 1e-6, nx = dx / d, ny = dy / d, gap = (2 * C.R - d) / 2 + 1e-4;
      a.x -= nx * gap; a.y -= ny * gap; b.x += nx * gap; b.y += ny * gap;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel >= 0) continue;
      const ma = mass(a), mb = mass(b), J = -(1 + C.BOUNCE) * rel / (1 / ma + 1 / mb), ka = J / ma, kb = J / mb;
      a.vx -= ka * nx; a.vy -= ka * ny; b.vx += kb * nx; b.vy += kb * ny;
      const out = (a.lit && ka >= C.KNOCK) || (b.lit && kb >= C.KNOCK);
      s.ev.push({ k: 'hit', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, f: -rel, u: out });
      if (ka >= C.KNOCK) { a.lit = false; a.sw = 0; }
      if (kb >= C.KNOCK) { b.lit = false; b.sw = 0; }
    }
    for (let i = ms.length - 1; i >= 0; i--) {
      const m = ms[i], r = Math.hypot(m.x, m.y);
      if (r < C.STAR + C.R * 0.6) { s.ev.push({ k: 'burn', x: m.x, y: m.y, o: m.o }); ms.splice(i, 1); }
      else if (r > C.EDGE) { s.ev.push({ k: 'lost', x: m.x, y: m.y, o: m.o }); ms.splice(i, 1); }
    }
  }
  s.tick++;
  const now = [[false, false, false], [false, false, false]], lit = [0, 0];
  for (const m of ms) {
    m.sh = shellOf(orbit(m.x, m.y, m.vx, m.vy).a);
    if (!m.lit && Math.abs(m.sw) >= TAU && m.sh >= 0) {
      m.lit = true; s.ev.push({ k: 'lit', x: m.x, y: m.y, o: m.o, sh: m.sh });
    }
    if (m.lit && m.sh >= 0) { now[m.o][m.sh] = true; lit[m.o]++; }
  }
  if (s.winner >= 0) return;
  for (let w = 0; w < 2; w++) {
    const p = s.p[w], all = now[w].every(Boolean);
    if (all && !p.all) s.ev.push({ k: 'all', x: 0, y: 0, o: w });
    p.held = now[w]; p.lit = lit[w]; p.all = all;
    p.pts += lit[w] * (all ? 2 : 1) * dt;
    if (p.mag < C.MAG && (p.load += dt / C.RELOAD) >= 1) { p.load = 0; p.mag++; }
  }
  const [a, b] = s.p;
  if (Math.max(a.pts, b.pts) >= s.goal) {
    s.winner = a.pts >= b.pts ? 0 : 1;
    s.ev.push({ k: 'win', x: 0, y: 0, o: s.winner });
  }
}

// Compact form for the network.
const q = n => Math.round(n * 1e4) / 1e4;
export const pack = s => [s.tick, s.goal, s.winner,
  s.p.map(p => [p.mag, q(p.load), p.held.map(Number), p.lit, q(p.pts), +p.all]),
  s.marbles.map(m => [m.id, m.o, q(m.x), q(m.y), q(m.vx), q(m.vy), +m.lit, q(m.sw), m.sh])];
export function unpack(a) {
  return {
    tick: a[0], goal: a[1], winner: a[2], nextId: 1e6, ev: [],
    p: a[3].map(p => ({ mag: p[0], load: p[1], held: p[2].map(Boolean), lit: p[3], pts: p[4], all: !!p[5] })),
    marbles: a[4].slice(0, 20).map(m => ({ id: m[0], o: m[1], x: m[2], y: m[3], vx: m[4], vy: m[5], lit: !!m[6], sw: m[7], sh: m[8] })),
  };
}
