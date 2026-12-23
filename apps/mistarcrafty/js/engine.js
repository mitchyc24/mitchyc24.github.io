/* miStarCrafty rules engine.
   Pure and deterministic: the same state and action always give the same result,
   so two phones can stay in step by exchanging actions only.
   Loads as a browser global (Engine), in a Web Worker, or in Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./maps.js'));
  else root.Engine = factory(root.Maps);
})(typeof self !== 'undefined' ? self : this, function (Maps) {
  'use strict';

  var TECH_COST = 8;
  var BASE_HP = 5;
  var START_CRYSTALS = 4;
  var VISION = 2;

  var DIRS = {
    orth: [[1, 0], [-1, 0], [0, 1], [0, -1]],
    diag: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
    all: [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]],
    knight: [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]
  };

  /* move:   slides along dirs up to max squares, blocked by any piece, rock or cliff;
             jump lands on its square whatever lies between or how high it is
     melee:  captures by moving onto an enemy at the end of a move line
     ranged: fires along dirs between min and max squares and stays put;
             lob fires over pieces, rocks and cliffs, otherwise the first one blocks
     shield: the first hit breaks the shield instead of capturing

     Terrain (see maps.js): squares are low (0), ramp (1) or high (2). A step may change height by 1 at most,
     so high ground is reached over ramps. A gun cannot fire at or across ground higher than its own, and
     reaches 1 square further at anything standing lower. With fog, high ground sees 1 square further. */
  /* Keys are internal and stay put (saves, sprites and online play use them); `name` is what players see. */
  var UNITS = {
    hive:     { faction: 'swarm', name: 'Snackery', role: 'base' },
    forager:  { faction: 'swarm', name: 'Droan', role: 'worker', cost: 4, move: { dirs: 'all', max: 1 } },
    biter:    { faction: 'swarm', name: 'Zlurgling', role: 'basic', cost: 4, pair: true, move: { dirs: 'all', max: 1 }, melee: true },
    leaper:   { faction: 'swarm', name: 'Hopralisk', role: 'special', cost: 6, move: { dirs: 'knight', max: 1, jump: true }, melee: true },
    ravager:  { faction: 'swarm', name: 'Ultrarisk', role: 'power', cost: 10, move: { dirs: 'all', max: 3 }, melee: true },

    citadel:  { faction: 'vanguard', name: 'Breadbox', role: 'base' },
    acolyte:  { faction: 'vanguard', name: 'Crumb', role: 'worker', cost: 4, move: { dirs: 'all', max: 1 } },
    sentinel: { faction: 'vanguard', name: 'Zealoaf', role: 'basic', cost: 7, move: { dirs: 'all', max: 1 }, melee: true, shield: true },
    lancer:   { faction: 'vanguard', name: 'Baguettor', role: 'special', cost: 10, move: { dirs: 'diag', max: 3 }, melee: true, shield: true },
    paragon:  { faction: 'vanguard', name: 'Archcrust', role: 'power', cost: 14, move: { dirs: 'all', max: 4 }, melee: true, shield: true },

    forge:    { faction: 'foundry', name: 'Complaint Center', role: 'base' },
    rig:      { faction: 'foundry', name: 'SUV', role: 'worker', cost: 4, move: { dirs: 'all', max: 1 } },
    gunner:   { faction: 'foundry', name: 'Mehrine', role: 'basic', cost: 5, move: { dirs: 'all', max: 1 }, ranged: { dirs: 'orth', min: 1, max: 3 } },
    mortar:   { faction: 'foundry', name: 'Sewage Tank', role: 'special', cost: 7, move: { dirs: 'orth', max: 1 }, ranged: { dirs: 'orth', min: 2, max: 4, lob: true } },
    titan:    { faction: 'foundry', name: 'Battlebruiser', role: 'power', cost: 10, move: { dirs: 'all', max: 1 }, ranged: { dirs: 'all', min: 1, max: 3 } }
  };

  var FACTIONS = {
    swarm:    { name: 'Zlurg', base: 'hive', worker: 'forager', build: ['forager', 'biter', 'leaper', 'ravager'],
                army: [['biter', 'S0'], ['biter', 'S1']],
                blurb: 'Hungry bugs, sold in pairs. Flood the board and trade up.' },
    vanguard: { name: 'Protoast', base: 'citadel', worker: 'acolyte', build: ['acolyte', 'sentinel', 'lancer', 'paragon'],
                army: [['sentinel', 'A']],
                blurb: 'Noble, ancient, lightly toasted. Few and crusty, so never trade evenly.' },
    foundry:  { name: 'Errans', base: 'forge', worker: 'rig', build: ['rig', 'gunner', 'mortar', 'titan'],
                army: [['gunner', 'A']],
                blurb: 'Humans, badly managed. They complain, then shoot you from range.' }
  };

  /* Springs run dry (s.fields holds what each has left), so the whole game is fought over a fixed supply. */

  function side(m, p, q) { return p === 0 ? [q[0], q[1]] : [m.n - 1 - q[0], m.n - 1 - q[1]]; }

  /* Attaches what is derived from the state and never saved: m, its map, and g, the piece on each square. */
  function index(s) {
    var m = Maps.get(s.map);
    if (!m) throw new Error('Unknown map: ' + s.map);
    var g = new Array(m.n * m.n).fill(null);
    for (var i = 0; i < s.units.length; i++) { var u = s.units[i]; g[u.y * m.n + u.x] = u; }
    Object.defineProperty(s, 'g', { value: g, writable: true, enumerable: false, configurable: true });
    Object.defineProperty(s, 'm', { value: m, writable: true, enumerable: false, configurable: true });
    return s;
  }

  function add(s, owner, type, x, y) {
    var u = { id: s.nextId++, owner: owner, type: type, x: x, y: y };
    var d = UNITS[type];
    if (d.role === 'base') u.hp = BASE_HP;
    if (d.shield) u.shield = true;
    s.units.push(u);
    s.g[y * s.m.n + x] = u;
    return u;
  }

  function newGame(opts) {
    opts = opts || {};
    var factions = opts.factions || ['swarm', 'foundry'];
    var m = Maps.get(opts.map || Maps.DEFAULT);
    if (!m) throw new Error('Unknown map: ' + opts.map);
    var s = {
      map: m.id, turn: opts.first === 1 ? 1 : 0, turnNo: 1, fog: !!opts.fog,
      players: [
        { faction: factions[0], crystals: START_CRYSTALS, tech: false },
        { faction: factions[1], crystals: START_CRYSTALS, tech: false }
      ],
      units: [], fields: m.springs.map(function (c) { return c.cap; }),
      nextId: 1, winner: null, last: null
    };
    index(s);
    var st = m.start, slots = { A: st.A, S0: st.S[0], S1: st.S[1] };
    for (var p = 0; p < 2; p++) {
      var f = FACTIONS[factions[p]], q;
      q = side(m, p, st.base); add(s, p, f.base, q[0], q[1]);
      q = side(m, p, st.workers[0]); add(s, p, f.worker, q[0], q[1]);
      q = side(m, p, st.workers[1]); add(s, p, f.worker, q[0], q[1]);
      for (var i = 0; i < f.army.length; i++) {
        q = side(m, p, slots[f.army[i][1]]); add(s, p, f.army[i][0], q[0], q[1]);
      }
    }
    collect(s, s.turn);
    return s;
  }

  function clone(s) {
    var units = new Array(s.units.length);
    for (var i = 0; i < units.length; i++) {
      var u = s.units[i], c = { id: u.id, owner: u.owner, type: u.type, x: u.x, y: u.y };
      if (u.hp !== undefined) c.hp = u.hp;
      if (u.shield !== undefined) c.shield = u.shield;
      units[i] = c;
    }
    var a = s.players[0], b = s.players[1];
    return index({
      map: s.map, turn: s.turn, turnNo: s.turnNo, fog: s.fog,
      players: [{ faction: a.faction, crystals: a.crystals, tech: a.tech }, { faction: b.faction, crystals: b.crystals, tech: b.tech }],
      units: units, fields: s.fields.slice(), nextId: s.nextId, winner: s.winner, last: s.last
    });
  }

  function baseOf(s, p) {
    for (var i = 0; i < s.units.length; i++) { var u = s.units[i]; if (u.owner === p && u.hp !== undefined) return u; }
    return null;
  }
  function unitById(s, id) {
    for (var i = 0; i < s.units.length; i++) if (s.units[i].id === id) return s.units[i];
    return null;
  }

  /* What player p will mine at the start of their next turn. */
  function income(s, p) {
    var m = s.m, sum = 0;
    for (var i = 0; i < s.units.length; i++) {
      var u = s.units[i], f;
      if (u.owner === p && (f = m.F[u.y * m.n + u.x]) >= 0 && UNITS[u.type].role === 'worker')
        sum += Math.min(m.springs[f].v, s.fields[f]);
    }
    return sum;
  }
  function collect(s, p) {
    var m = s.m, sum = 0;
    for (var i = 0; i < s.units.length; i++) {
      var u = s.units[i], f;
      if (u.owner === p && (f = m.F[u.y * m.n + u.x]) >= 0 && UNITS[u.type].role === 'worker') {
        var take = Math.min(m.springs[f].v, s.fields[f]);
        s.fields[f] -= take; sum += take;
      }
    }
    s.players[p].crystals += sum;
    return sum;
  }

  function spawnSquares(s, p) {
    var b = baseOf(s, p), m = s.m, n = m.n, out = [];
    if (!b) return out;
    for (var i = 0; i < 8; i++) {
      var x = b.x + DIRS.all[i][0], y = b.y + DIRS.all[i][1];
      if (x >= 0 && y >= 0 && x < n && y < n && !m.rock[y * n + x] && !s.g[y * n + x]) out.push([x, y]);
    }
    return out;
  }

  /* The second Zlurgling of a pair lands on the free spawn square nearest the first. */
  function pairSquare(s, p, x, y) {
    var sq = spawnSquares(s, p), best = null, bd = 1e9;
    for (var i = 0; i < sq.length; i++) {
      if (sq[i][0] === x && sq[i][1] === y) continue;
      var d = (sq[i][0] - x) * (sq[i][0] - x) + (sq[i][1] - y) * (sq[i][1] - y);
      var k = d * 1000 + sq[i][1] * s.m.n + sq[i][0];
      if (k < bd) { bd = k; best = sq[i]; }
    }
    return best;
  }

  function canBuild(s, p, type) {
    var d = UNITS[type], pl = s.players[p];
    if (!d || d.faction !== pl.faction || !d.cost) return false;
    if (d.role === 'power' && !pl.tech) return false;
    return pl.crystals >= d.cost;
  }

  /* Every square a unit could move to or strike, ignoring whose turn it is. */
  function unitTargets(s, u) {
    var m = s.m, n = m.n, H = m.H, rock = m.rock, d = UNITS[u.type], out = [], i, k, x, y, q, occ, dirs;
    if (!d.move) return out;
    var hu = H[u.y * n + u.x];
    dirs = DIRS[d.move.dirs];
    for (i = 0; i < dirs.length; i++) {
      var ph = hu;
      for (k = 1; k <= d.move.max; k++) {
        x = u.x + dirs[i][0] * k; y = u.y + dirs[i][1] * k;
        if (x < 0 || y < 0 || x >= n || y >= n) break;
        q = y * n + x;
        if (rock[q]) break;
        if (!d.move.jump) { if (H[q] - ph > 1 || ph - H[q] > 1) break; ph = H[q]; }
        occ = s.g[q];
        if (!occ) { out.push({ t: 'm', id: u.id, x: x, y: y }); continue; }
        if (d.melee && occ.owner !== u.owner) out.push({ t: 'm', id: u.id, x: x, y: y, atk: true });
        break;
      }
    }
    if (d.ranged) {
      var r = d.ranged;
      dirs = DIRS[r.dirs];
      for (i = 0; i < dirs.length; i++) {
        for (k = 1; k <= r.max + 1; k++) {            // the extra square is only for targets on lower ground
          x = u.x + dirs[i][0] * k; y = u.y + dirs[i][1] * k;
          if (x < 0 || y < 0 || x >= n || y >= n) break;
          q = y * n + x;
          if (rock[q]) { if (r.lob) continue; break; }
          if (!r.lob && H[q] > hu) break;
          occ = s.g[q];
          if (!occ) continue;
          if (occ.owner !== u.owner && k >= r.min && (k <= r.max || H[q] < hu)) out.push({ t: 'm', id: u.id, x: x, y: y, atk: true });
          if (!r.lob) break;
        }
      }
    }
    return out;
  }

  function legalActions(s, p) {
    if (p === undefined) p = s.turn;
    var acts = [], i, j;
    if (s.winner !== null) return acts;
    for (i = 0; i < s.units.length; i++) {
      var u = s.units[i];
      if (u.owner !== p || u.hp !== undefined) continue;
      var t = unitTargets(s, u);
      for (j = 0; j < t.length; j++) acts.push(t[j]);
    }
    var f = FACTIONS[s.players[p].faction], sq = null;
    for (i = 0; i < f.build.length; i++) {
      if (!canBuild(s, p, f.build[i])) continue;
      sq = sq || spawnSquares(s, p);
      for (j = 0; j < sq.length; j++) acts.push({ t: 'b', u: f.build[i], x: sq[j][0], y: sq[j][1] });
    }
    if (!s.players[p].tech && s.players[p].crystals >= TECH_COST) acts.push({ t: 'r' });
    if (!acts.length) acts.push({ t: 'p' });
    return acts;
  }

  function isLegal(s, a) {
    if (!a || typeof a !== 'object') return false;
    var acts = legalActions(s);
    for (var i = 0; i < acts.length; i++) {
      var b = acts[i];
      if (b.t !== a.t) continue;
      if (b.t === 'm' && b.id === a.id && b.x === a.x && b.y === a.y) return true;
      if (b.t === 'b' && b.u === a.u && b.x === a.x && b.y === a.y) return true;
      if (b.t === 'r' || b.t === 'p') return true;
    }
    return false;
  }

  function removeUnit(s, u) {
    s.g[u.y * s.m.n + u.x] = null;
    var i = s.units.indexOf(u);
    if (i >= 0) s.units.splice(i, 1);
  }

  /* Applies a legal action in place and passes the turn. */
  function apply(s, a) {
    var p = s.turn, pl = s.players[p], hitId = -1, N = s.m.n;
    var last = { p: p, t: a.t, turnNo: s.turnNo };
    if (a.t === 'm') {
      var u = unitById(s, a.id), d = UNITS[u.type], occ = s.g[a.y * N + a.x];
      last.id = u.id; last.unit = u.type; last.from = [u.x, u.y]; last.to = [a.x, a.y];
      if (!occ) {
        last.kind = 'move';
        s.g[u.y * N + u.x] = null; u.x = a.x; u.y = a.y; s.g[a.y * N + a.x] = u;
      } else {
        var ranged = !d.melee;
        last.kind = ranged ? 'shot' : 'strike';
        last.target = occ.type; last.targetId = occ.id;
        if (occ.hp !== undefined) {
          occ.hp--; last.result = 'base';
          if (occ.hp <= 0) s.winner = p;
        } else if (occ.shield) {
          occ.shield = false; hitId = occ.id; last.result = 'shield';
        } else {
          removeUnit(s, occ); last.result = 'kill';
          if (!ranged) { s.g[u.y * N + u.x] = null; u.x = a.x; u.y = a.y; s.g[a.y * N + a.x] = u; }
        }
      }
    } else if (a.t === 'b') {
      var bd = UNITS[a.u];
      pl.crystals -= bd.cost;
      var second = bd.pair ? pairSquare(s, p, a.x, a.y) : null;
      var nu = add(s, p, a.u, a.x, a.y);
      last.kind = 'build'; last.unit = a.u; last.to = [a.x, a.y]; last.ids = [nu.id];
      if (second) { var n2 = add(s, p, a.u, second[0], second[1]); last.to2 = second; last.ids.push(n2.id); }
    } else if (a.t === 'r') {
      pl.crystals -= TECH_COST; pl.tech = true; last.kind = 'tech';
    } else {
      last.kind = 'pass';
    }
    s.last = last;

    // A broken shield recharges beside its own base, once the piece goes a turn without being hit.
    var q = 1 - p, qb = baseOf(s, q);
    for (var i = 0; qb && i < s.units.length; i++) {
      var v = s.units[i];
      if (v.owner === q && v.shield === false && v.id !== hitId &&
          Math.abs(v.x - qb.x) <= 1 && Math.abs(v.y - qb.y) <= 1) v.shield = true;
    }

    if (s.winner === null) {
      s.turn = q; s.turnNo++;
      if (s.turnNo > s.m.turns) {
        // out of time: the healthier base wins
        var b0 = baseOf(s, 0).hp, b1 = baseOf(s, 1).hp;
        s.winner = b0 === b1 ? 'draw' : (b0 > b1 ? 0 : 1);
        last.timeout = true;
      } else last.income = collect(s, q);
    }
    return s;
  }

  /* Squares player p can see: within VISION of any of their pieces (1 further from high ground), plus every
     square those pieces could move to or strike. So nothing hidden ever blocks or changes a move. */
  function visible(s, p) {
    var m = s.m, N = m.n, v = new Uint8Array(N * N);
    for (var i = 0; i < s.units.length; i++) {
      var u = s.units[i];
      if (u.owner !== p) continue;
      var r = VISION + (m.H[u.y * N + u.x] >= 2 ? 1 : 0);
      for (var y = Math.max(0, u.y - r); y <= Math.min(N - 1, u.y + r); y++)
        for (var x = Math.max(0, u.x - r); x <= Math.min(N - 1, u.x + r); x++) v[y * N + x] = 1;
      if (u.hp === undefined) {
        var t = unitTargets(s, u);
        for (var j = 0; j < t.length; j++) v[t[j].y * N + t[j].x] = 1;
      }
    }
    return v;
  }

  /* What player p knows under fog: enemy pieces outside vision are dropped (bases stay). */
  function fogView(s, p) {
    var c = clone(s), v = visible(s, p);
    c.units = c.units.filter(function (u) { return u.owner === p || u.hp !== undefined || v[u.y * s.m.n + u.x]; });
    return index(c);
  }

  function serialize(s) { return JSON.parse(JSON.stringify(s)); }

  /* Games saved before there were maps were all played on Flat Earth, with the springs in another order. */
  var OLD_SPRINGS = [[2, 8], [6, 8], [1, 6], [7, 6], [1, 4], [4, 4], [7, 4], [1, 2], [7, 2], [2, 0], [6, 0]];
  function hydrate(o) {
    if (!o.map) {
      var m = Maps.get('flat-earth'), old = o.fields || [], fields = m.springs.map(function (c) { return c.cap; });
      OLD_SPRINGS.forEach(function (q, i) { if (old[i] !== undefined) fields[m.F[q[1] * m.n + q[0]]] = old[i]; });
      o.map = m.id; o.fields = fields;
    }
    return index(o);
  }

  return {
    TECH_COST: TECH_COST, BASE_HP: BASE_HP, VISION: VISION,
    DIRS: DIRS, UNITS: UNITS, FACTIONS: FACTIONS, MAPS: Maps.LIST, map: Maps.get, DEFAULT_MAP: Maps.DEFAULT,
    newGame: newGame, clone: clone, index: index, hydrate: hydrate, serialize: serialize,
    legalActions: legalActions, unitTargets: unitTargets, isLegal: isLegal, apply: apply,
    income: income, spawnSquares: spawnSquares, pairSquare: pairSquare, canBuild: canBuild,
    baseOf: baseOf, unitById: unitById, visible: visible, fogView: fogView
  };
});
