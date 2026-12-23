/* miStarCrafty AI: alpha-beta search over the rules engine.
   Loads as a browser global (AI), in a Web Worker, or in Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'));
  else root.AI = factory(root.Engine);
})(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';

  var UNITS = E.UNITS;
  var WIN = 100000;

  var VALUE = {
    forager: 3, acolyte: 3, rig: 3,
    biter: 2.4, leaper: 6.2, ravager: 10.5,
    sentinel: 7.5, lancer: 9.5, paragon: 14,
    gunner: 5.5, mortar: 8.5, titan: 12
  };
  var HP_VALUE = 11;

  var LEVELS = {
    easy:   { depth: 1, ms: 300,  noise: 3 },
    normal: { depth: 2, ms: 900,  noise: 0.6 },
    hard:   { depth: 4, ms: 2200, noise: 0.15 }
  };

  function cheb(ax, ay, bx, by) { return Math.max(Math.abs(ax - bx), Math.abs(ay - by)); }
  /* What a worker standing on spring f is worth: roughly its next eight turns of mining. */
  function fieldWorth(s, f) { return Math.min(s.fields[f], s.m.springs[f].v * 8) * 0.5; }

  /* Walking distance between every pair of squares on a map, around rocks and up ramps.
     Worked out once per map; 60 means there is no way through. */
  function walk(m) {
    if (m._walk) return m._walk;
    var n = m.n, nn = n * n, D = new Uint8Array(nn * nn).fill(60), queue = new Int16Array(nn);
    for (var from = 0; from < nn; from++) {
      if (m.rock[from]) continue;
      var head = 0, tail = 0, row = from * nn;
      D[row + from] = 0; queue[tail++] = from;
      while (head < tail) {
        var q = queue[head++], x = q % n, y = (q / n) | 0, d = D[row + q] + 1;
        for (var i = 0; i < 8; i++) {
          var nx = x + E.DIRS.all[i][0], ny = y + E.DIRS.all[i][1];
          if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
          var t = ny * n + nx;
          if (m.rock[t] || D[row + t] <= d || Math.abs(m.H[t] - m.H[q]) > 1) continue;
          D[row + t] = d; queue[tail++] = t;
        }
      }
    }
    return (m._walk = D);
  }

  /* Score for one side: material, income, base health, and how well placed the pieces are. */
  function sideScore(s, p) {
    var m = s.m, N = m.n, NN = N * N, D = walk(m);
    var pl = s.players[p], score = 0, i, u, d;
    var enemyBase = E.baseOf(s, 1 - p), myBase = E.baseOf(s, p);
    var eq = enemyBase ? enemyBase.y * N + enemyBase.x : 0;
    var workers = 0, army = 0;
    // the longer the game runs, the harder the army leans on the enemy base
    var push = 0.12 + 0.4 * Math.min(1, s.turnNo / 90);
    var mx = myBase ? myBase.x : 0, my = myBase ? myBase.y : 0, guards = 0;
    score += (myBase ? myBase.hp : 0) * HP_VALUE;
    if (pl.tech) score += 4;

    // banked mineral water only counts while there is somewhere to spawn
    var free = 0;
    if (myBase) for (i = 0; i < 8; i++) {
      var sx = myBase.x + E.DIRS.all[i][0], sy = myBase.y + E.DIRS.all[i][1];
      if (sx >= 0 && sy >= 0 && sx < N && sy < N && !m.rock[sy * N + sx] && !s.g[sy * N + sx]) free++;
    }
    score += Math.min(pl.crystals, 20) * (free ? 0.5 : 0.1) + Math.min(free, 2) * 0.4;

    for (i = 0; i < s.units.length; i++) {
      u = s.units[i];
      if (u.owner !== p || u.hp !== undefined) continue;
      d = UNITS[u.type];
      var v = VALUE[u.type], uq = u.y * N + u.x;
      if (d.role === 'worker') {
        workers++;
        var f = m.F[uq];
        if (f >= 0 && s.fields[f] > 0) { score += v + fieldWorth(s, f); continue; }
        // walking: credit the best free spring within reach, fading with distance
        var best = 0;
        for (var c = 0; c < m.springs.length; c++) {
          var cr = m.springs[c], cq = cr.y * N + cr.x;
          if (s.fields[c] <= 0 || s.g[cq]) continue;
          var pot = fieldWorth(s, c) - 0.7 * D[uq * NN + cq] - 0.3 * Math.max(0, 5 - D[cq * NN + eq]);
          if (pot > best) best = pot;
        }
        score += v + best * 0.55;
      } else {
        army++;
        if (u.shield === false) v *= 0.6;
        score += v + push * (N - 1 - Math.min(D[uq * NN + eq], 2 * N));
        // the first two pieces standing near home are worth extra: someone has to answer raids
        if (guards < 2 && cheb(u.x, u.y, mx, my) <= 2) { guards++; score += 1.6 + push * 3; }
      }
    }
    if (workers > 6) score -= (workers - 6) * 3;
    if (army === 0) score -= 4;
    return score;
  }

  /* The best capture the side to move has waiting: a cheap stand-in for one more ply of search. */
  function threat(s, p) {
    var best = 0, m = s.m, N = m.n;
    for (var i = 0; i < s.units.length; i++) {
      var u = s.units[i];
      if (u.owner !== p || u.hp !== undefined || UNITS[u.type].role === 'worker') continue;
      var t = E.unitTargets(s, u);
      for (var j = 0; j < t.length; j++) {
        if (!t[j].atk) continue;
        var o = s.g[t[j].y * N + t[j].x], g;
        if (o.hp !== undefined) g = o.hp <= 1 ? 400 : HP_VALUE;
        else if (o.shield) g = VALUE[o.type] * 0.25;
        else g = VALUE[o.type] + (m.F[o.y * N + o.x] >= 0 && UNITS[o.type].role === 'worker' ? fieldWorth(s, m.F[o.y * N + o.x]) : 0);
        if (g > best) best = g;
      }
    }
    return best;
  }

  function evaluate(s, p) {
    if (s.winner !== null) return s.winner === 'draw' ? 0 : (s.winner === p ? WIN : -WIN);
    var v = sideScore(s, p) - sideScore(s, 1 - p);
    var th = threat(s, s.turn) * 0.7;
    return s.turn === p ? v + th : v - th;
  }

  function order(s, acts) {
    for (var i = 0; i < acts.length; i++) {
      var a = acts[i], k = 0;
      if (a.t === 'm') {
        if (a.atk) {
          var t = s.g[a.y * s.m.n + a.x];
          k = t.hp !== undefined ? 60 : 20 + (VALUE[t.type] || 0);
        }
      } else if (a.t === 'b') k = 6 + (UNITS[a.u].cost || 0) * 0.3;
      else if (a.t === 'r') k = 7;
      a._k = k;
    }
    acts.sort(function (x, y) { return y._k - x._k; });
    return acts;
  }

  function Timeout() {}

  function search(s, depth, alpha, beta, p, ctx) {
    if (s.winner !== null) return s.winner === 'draw' ? 0 : (s.winner === p ? WIN + depth : -WIN - depth); // sooner wins score higher
    if (depth === 0) return evaluate(s, p);
    if ((++ctx.nodes & 255) === 0 && Date.now() > ctx.deadline) throw new Timeout();
    var acts = order(s, E.legalActions(s, s.turn));
    var best = -Infinity;
    for (var i = 0; i < acts.length; i++) {
      var c = E.clone(s);
      E.apply(c, acts[i]);
      var v = -search(c, depth - 1, -beta, -alpha, 1 - p, ctx);
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  }

  /* Picks an action for the player to move.
     opts: level ('easy' | 'normal' | 'hard'), avoid (an action that would undo the AI's last move),
           rng (function returning 0..1), depth and ms to override the level. */
  function choose(state, opts) {
    opts = opts || {};
    var lv = LEVELS[opts.level] || LEVELS.normal;
    var maxDepth = opts.depth || lv.depth, ms = opts.ms || lv.ms;
    var noise = opts.noise !== undefined ? opts.noise : lv.noise;
    var rng = opts.rng || Math.random;
    var p = state.turn;
    var s = state.fog ? E.fogView(state, p) : state;
    var acts = order(s, E.legalActions(s, p));
    if (acts.length === 1) return strip(acts[0]);
    var ctx = { nodes: 0, deadline: Date.now() + ms };
    var scored = null;

    for (var depth = 1; depth <= maxDepth; depth++) {
      var cur = [];
      try {
        var alpha = -Infinity;
        for (var i = 0; i < acts.length; i++) {
          var c = E.clone(s);
          E.apply(c, acts[i]);
          // a window slightly wider than alpha keeps near-equal moves comparable for the noise below
          var v = -search(c, depth - 1, -Infinity, -(alpha - noise - 0.01), 1 - p, ctx);
          cur.push({ a: acts[i], v: v });
          if (v > alpha) alpha = v;
        }
      } catch (e) {
        if (!(e instanceof Timeout)) throw e;
        break;
      }
      scored = cur;
      scored.sort(function (x, y) { return y.v - x.v; });
      acts = scored.map(function (x) { return x.a; });
      if (scored[0].v > WIN / 2) break;
    }
    if (!scored) return strip(acts[0]);

    var bestV = -Infinity, bestA = scored[0].a;
    for (var j = 0; j < scored.length; j++) {
      var a = scored[j].a, val = scored[j].v;
      if (val < scored[0].v - noise - 0.01 && val < WIN / 2) continue;
      val += rng() * noise;
      if (opts.avoid && a.t === 'm' && a.id === opts.avoid.id && a.x === opts.avoid.x && a.y === opts.avoid.y) val -= 1.2;
      if (val > bestV) { bestV = val; bestA = a; }
    }
    return strip(bestA);
  }

  function strip(a) {
    if (a.t === 'm') return { t: 'm', id: a.id, x: a.x, y: a.y };
    if (a.t === 'b') return { t: 'b', u: a.u, x: a.x, y: a.y };
    return { t: a.t };
  }

  return { choose: choose, evaluate: evaluate, LEVELS: LEVELS, VALUE: VALUE };
});
