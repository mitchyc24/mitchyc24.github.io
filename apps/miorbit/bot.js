// Computer player: tries a handful of shots on a copy of the board and keeps the best one.
import { C, clone, step, shoot, orbit, forecast, canShoot } from './sim.js';

export const LEVELS = {
  easy:   { tries: 5,  slip: 0.13, wait: [2.5, 5.0] },
  normal: { tries: 14, slip: 0.055, wait: [1.0, 2.5] },
  hard:   { tries: 36, slip: 0.012, wait: [0.3, 0.8] },
};
const LOOK = 10;           // seconds it thinks ahead
const rnd = (a, b) => a + Math.random() * (b - a);

function worth(s, me) {
  let v = 0;
  const has = [[0, 0, 0], [0, 0, 0]];
  for (const m of s.marbles) {
    const f = forecast(orbit(m.x, m.y, m.vx, m.vy));
    if (!f.ok) continue;
    const w = m.lit ? 2.4 : 0.8 + 1.2 * Math.min(1, Math.abs(m.sw) / 6.3);
    has[m.o][f.shell] = Math.max(has[m.o][f.shell], w);
    v += (m.o === me ? 0.35 : -0.35) * w;
  }
  const sum = has.map(h => h[0] + h[1] + h[2] + (h.every(x => x > 2) ? 4 : 0));
  return v + sum[me] - 1.15 * sum[1 - me];
}
function ahead(s, secs) {
  const dt = 1 / 40;
  for (let t = 0; t < secs && s.winner < 0; t += dt) { step(s, dt); s.ev.length = 0; }
  return s;
}
export function pick(s, me, level) {
  const L = LEVELS[level];
  if (!canShoot(s, me)) return null;
  let best = null, top = worth(ahead(clone(s), LOOK), me) + 0.3;   // must beat doing nothing
  for (let i = 0; i < L.tries; i++) {
    const wild = Math.random() < 0.35, r = rnd(3, 9.4);
    const v = Math.sqrt(C.GM / r) * (wild ? rnd(0.75, 1.25) : rnd(0.97, 1.03));
    const a = wild ? rnd(-0.7, 0.7) : 0, side = Math.random() < 0.5 ? -1 : 1;
    const c = { r, vx: side * v * Math.cos(a), vy: v * Math.sin(a) };
    const t = clone(s);
    shoot(t, me, c.r, c.vx, c.vy);
    const w = worth(ahead(t, LOOK), me);
    if (w > top) { top = w; best = c; }
  }
  if (!best) return null;
  const n = () => 1 + rnd(-L.slip, L.slip);
  return { r: best.r, vx: best.vx * n(), vy: best.vy + rnd(-L.slip, L.slip) * 3 };
}
export class Bot {
  constructor(me, level) { this.me = me; this.level = level; this.next = 1; }
  think(s, dt) {
    if ((this.next -= dt) > 0) return null;
    const shot = pick(s, this.me, this.level);
    this.next = shot ? rnd(...LEVELS[this.level].wait) : 0.5;
    return shot;
  }
}
