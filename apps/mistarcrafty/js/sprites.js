/* miStarCrafty sprites: low-poly figures, drawn as flat-shaded SVG.
   Each piece is a small 3D model built from boxes and lathed shapes. Because the board is always seen
   from one fixed isometric angle, a model only has to be projected and shaded once; the result is a
   crisp vector sprite, with no WebGL and nothing to download.
   Model space: x runs east, y runs south (toward the viewer), z is up; one unit is one board square.
   Models are authored facing north (-y). */
(function (root, factory) { root.Sprites = factory(root); })(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  var TILT = 45, RAD = Math.PI / 180;                 // how far the board leans back from the screen
  var COS = Math.cos(TILT * RAD), SIN = Math.sin(TILT * RAD), H = Math.SQRT1_2;
  var VIEW = [H * SIN, H * SIN, COS];                 // unit vector from the scene to the camera
  var LIGHT = unit([0.3, 0.62, 1]);                   // sun: high, from the viewer's left
  var UNIT_SCALE = 1.32, BASE_SCALE = 1.06;
  var BOX = [-80, -135, 160, 190];                    // shared sprite frame, in hundredths of a square

  function unit(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

  /* ---------- geometry ---------- */
  function Part(v, f, c) { this.v = v; this.f = f; this.c = c; this.g = 0; this.b = 0; }
  Part.prototype.map = function (fn) { for (var i = 0; i < this.v.length; i++) this.v[i] = fn(this.v[i]); return this; };
  Part.prototype.at = function (x, y, z) { return this.map(function (p) { return [p[0] + x, p[1] + y, p[2] + (z || 0)]; }); };
  Part.prototype.sc = function (x, y, z) { if (y === undefined) y = z = x; return this.map(function (p) { return [p[0] * x, p[1] * y, p[2] * z]; }); };
  Part.prototype.rx = function (d) { var c = Math.cos(d * RAD), s = Math.sin(d * RAD); return this.map(function (p) { return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]; }); };
  Part.prototype.ry = function (d) { var c = Math.cos(d * RAD), s = Math.sin(d * RAD); return this.map(function (p) { return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c]; }); };
  Part.prototype.rz = function (d) { var c = Math.cos(d * RAD), s = Math.sin(d * RAD); return this.map(function (p) { return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]; }); };
  Part.prototype.glow = function () { this.g = 1; return this; };   // accent parts keep their colour in shade
  Part.prototype.under = function () { this.b = -50; return this; }; // always drawn first

  /* A box standing on z = 0. t tapers the top: a number, or [x, y]. */
  function box(c, w, d, h, t) {
    var tx = 1, ty = 1;
    if (typeof t === 'number') tx = ty = t; else if (t) { tx = t[0]; ty = t[1]; }
    var a = w / 2, b = d / 2;
    return new Part([[-a, -b, 0], [a, -b, 0], [a, b, 0], [-a, b, 0], [-a * tx, -b * ty, h], [a * tx, -b * ty, h], [a * tx, b * ty, h], [-a * tx, b * ty, h]],
      [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], c);
  }
  /* An n-sided shape turned around the z axis. prof lists [radius, height] rings from the bottom up. */
  function lathe(c, n, prof, phase) {
    var v = [], f = [], rings = [], i, k;
    for (k = 0; k < prof.length; k++) {
      var r = prof[k][0], z = prof[k][1], start = v.length;
      if (r <= 0) { v.push([0, 0, z]); rings.push({ s: start, n: 1 }); continue; }
      for (i = 0; i < n; i++) { var a = ((phase || 0) + 360 * i / n) * RAD; v.push([r * Math.cos(a), r * Math.sin(a), z]); }
      rings.push({ s: start, n: n });
    }
    for (k = 0; k + 1 < rings.length; k++) {
      var A = rings[k], B = rings[k + 1];
      for (i = 0; i < n; i++) {
        var j = (i + 1) % n;
        if (A.n > 1 && B.n > 1) f.push([A.s + i, A.s + j, B.s + j, B.s + i]);
        else if (A.n > 1) f.push([A.s + i, A.s + j, B.s]);
        else if (B.n > 1) f.push([A.s, B.s + i, B.s + j]);
      }
    }
    var cap = function (R) { var out = []; for (i = 0; i < n; i++) out.push(R.s + i); return out; };
    if (rings[0].n > 1) f.push(cap(rings[0]));
    if (rings[rings.length - 1].n > 1) f.push(cap(rings[rings.length - 1]));
    return new Part(v, f, c);
  }
  function gem(c, r, h) { return lathe(c, 4, [[0, 0], [r, h * 0.42], [0, h]], 45).glow(); }
  function spike(c, r, h, n) { return lathe(c, n || 4, [[r, 0], [0, h]], 45); }
  function pair(make, x, y, z) { return [make().at(-x, y, z), make().at(x, y, z)]; }
  function four(make, x, y, z) { return [make().at(-x, -y, z), make().at(x, -y, z), make().at(-x, y, z), make().at(x, y, z)]; }
  function flat(list) { var out = []; (function walk(a) { a.forEach(function (p) { if (Array.isArray(p)) walk(p); else out.push(p); }); })(list); return out; }

  /* ---------- palettes: a = the faction's accent ---------- */
  var SW = { a: '#ff3d9a', b: '#4b2a5c', b2: '#6d3f82', k: '#eadcc6' };
  var VG = { a: '#ffc933', b: '#ece8dc', b2: '#c9c2ae', k: '#2f3f73' };
  var FD = { a: '#3ea6ff', b: '#5d6978', b2: '#3d4650', k: '#8c98a8', d: '#252b33' };
  var ACCENT = { swarm: SW.a, vanguard: VG.a, foundry: FD.a };
  var MINT = '#7df0cf', MINT2 = '#b9fff0', STONE = '#6c7786', ROCK2 = '#7d8897';
  var TEAM = { you: '#f2eee4', foe: '#d83a31' };

  /* ---------- models ---------- */
  var MODELS = {
    // Swarm: plum carapace, bone claws, magenta spines
    forager: function () { return [
      lathe(SW.b, 6, [[0.2, 0], [0.25, 0.1], [0.19, 0.22], [0, 0.28]]).sc(1, 1.25, 1).at(0, 0.02, 0.04),
      lathe(SW.b2, 5, [[0, 0], [0.1, 0.06], [0.08, 0.14], [0, 0.18]]).at(0, -0.3, 0.08),
      pair(function () { return spike(SW.k, 0.035, 0.14, 3).rx(90); }, 0.06, -0.36, 0.1),
      gem(SW.a, 0.11, 0.24).at(0, 0.08, 0.26)
    ]; },
    biter: function () { return [
      four(function () { return box(SW.b2, 0.07, 0.07, 0.14); }, 0.11, 0.14, 0),
      box(SW.b, 0.26, 0.44, 0.2, 0.7).at(0, 0.02, 0.12),
      box(SW.b2, 0.2, 0.2, 0.16, 0.6).at(0, -0.3, 0.14),
      pair(function () { return spike(SW.k, 0.04, 0.13, 3).rx(90); }, 0.06, -0.38, 0.17),
      spike(SW.a, 0.07, 0.2).glow().at(0, -0.1, 0.3), spike(SW.a, 0.075, 0.24).glow().at(0, 0.05, 0.31), spike(SW.a, 0.07, 0.2).glow().at(0, 0.2, 0.3)
    ]; },
    leaper: function () { return [
      box(SW.b, 0.06, 0.06, 0.38, 0.6).ry(18).at(-0.2, -0.12, 0), box(SW.b, 0.06, 0.06, 0.38, 0.6).ry(-18).at(0.2, -0.12, 0),
      box(SW.b, 0.07, 0.07, 0.4, 0.6).ry(20).at(-0.22, 0.14, 0), box(SW.b, 0.07, 0.07, 0.4, 0.6).ry(-20).at(0.22, 0.14, 0),
      lathe(SW.b2, 5, [[0, 0], [0.15, 0.1], [0.11, 0.2], [0, 0.26]]).sc(1, 1.35, 1).at(0, 0, 0.3),
      pair(function () { return box(SW.a, 0.03, 0.26, 0.28, [1, 0.15]).glow().rx(-25); }, 0.1, 0.16, 0.42),
      spike(SW.k, 0.06, 0.26).rx(70).at(0, -0.16, 0.44)
    ]; },
    ravager: function () { return [
      lathe(SW.b, 7, [[0.27, 0], [0.33, 0.16], [0.27, 0.36], [0.13, 0.5], [0, 0.54]]).sc(1, 1.2, 1).at(0, 0.06, 0.04),
      box(SW.b2, 0.26, 0.22, 0.2, 0.6).at(0, -0.4, 0.2),
      pair(function () { return box(SW.a, 0.05, 0.03, 0.045).glow(); }, 0.06, -0.48, 0.33),
      pair(function () { return spike(SW.k, 0.07, 0.5, 3).rx(50); }, 0.32, -0.12, 0.34),
      spike(SW.a, 0.09, 0.26).glow().at(0, -0.14, 0.52), spike(SW.a, 0.1, 0.3).glow().at(0, 0.06, 0.56),
      spike(SW.a, 0.09, 0.26).glow().at(0, 0.26, 0.5), spike(SW.a, 0.08, 0.2).glow().at(0, 0.44, 0.36)
    ]; },
    hive: function () { return [
      lathe(SW.b, 8, [[0.46, 0], [0.5, 0.12], [0.4, 0.34], [0.24, 0.52], [0.1, 0.62], [0, 0.66]]),
      gem(SW.a, 0.13, 0.28).at(0.38, -0.22, 0.08), gem(SW.a, 0.13, 0.28).at(-0.36, -0.2, 0.08),
      gem(SW.a, 0.13, 0.28).at(0.02, 0.44, 0.08), gem(SW.a, 0.12, 0.26).at(0.4, 0.22, 0.08), gem(SW.a, 0.12, 0.26).at(-0.38, 0.24, 0.08),
      spike(SW.k, 0.08, 0.42, 5).ry(20).at(0.26, 0.12, 0.36), spike(SW.k, 0.08, 0.42, 5).ry(-20).at(-0.26, 0.1, 0.36),
      spike(SW.k, 0.08, 0.4, 5).rx(20).at(0, -0.26, 0.4),
      gem(SW.a, 0.14, 0.32).at(0, 0, 0.6)
    ]; },

    // Vanguard: ivory armour, navy cloth, gold light
    acolyte: function () { return [
      lathe(VG.k, 6, [[0.2, 0], [0.14, 0.3], [0.09, 0.44]]),
      lathe(VG.b, 6, [[0.12, 0], [0.14, 0.07], [0.08, 0.14]]).at(0, 0, 0.42),
      lathe(VG.b, 5, [[0, 0], [0.085, 0.07], [0.065, 0.14], [0, 0.19]]).at(0, 0, 0.54),
      gem(VG.a, 0.085, 0.22).at(0, 0, 0.82)
    ]; },
    sentinel: function () { return [
      pair(function () { return box(VG.k, 0.1, 0.13, 0.24); }, 0.085, 0, 0),
      box(VG.b, 0.26, 0.2, 0.28, 1.3).at(0, 0, 0.24),
      pair(function () { return lathe(VG.a, 5, [[0.11, 0], [0.09, 0.06], [0, 0.11]]).glow(); }, 0.2, 0, 0.5),
      box(VG.b, 0.14, 0.14, 0.14, 0.8).at(0, 0, 0.52),
      box(VG.a, 0.03, 0.18, 0.1, [1, 0.5]).glow().at(0, 0, 0.66),
      box(VG.k, 0.035, 0.035, 0.74).at(0.27, -0.08, 0),
      gem(VG.a, 0.085, 0.3).at(0.27, -0.08, 0.7)
    ]; },
    lancer: function () { return [
      lathe(VG.k, 5, [[0.17, 0], [0.1, 0.34]]),
      box(VG.k, 0.26, 0.03, 0.36, [0.55, 1]).rx(-12).at(0, 0.11, 0.2),
      box(VG.b, 0.2, 0.16, 0.22, 1.25).at(0, 0, 0.32),
      lathe(VG.b, 5, [[0, 0], [0.075, 0.06], [0.055, 0.13], [0, 0.2]]).at(0, 0, 0.54),
      box(VG.a, 0.025, 0.18, 0.2, [1, 0.3]).glow().at(0, 0.02, 0.66),
      box(VG.b2, 0.03, 0.03, 0.85).rx(28).at(0.2, 0.12, 0.1),
      gem(VG.a, 0.07, 0.36).rx(28).at(0.2, -0.279, 0.85)
    ]; },
    paragon: function () { return [
      lathe(VG.k, 6, [[0.18, 0], [0.07, 0.34]]),
      lathe(VG.b, 8, [[0.27, 0], [0.27, 0.035]]).at(0, 0, 0.36),
      [[-0.36, 0], [0.36, 0], [0, -0.36], [0, 0.36]].map(function (p) { return lathe(VG.b, 3, [[0, 0], [0.05, 0.18], [0, 0.46]]).at(p[0], p[1], 0.3); }),
      gem(VG.a, 0.2, 0.58).at(0, 0, 0.46)
    ]; },
    citadel: function () { return [
      box(VG.b2, 0.94, 0.94, 0.16), box(VG.b, 0.66, 0.66, 0.2).at(0, 0, 0.16), box(VG.b, 0.4, 0.4, 0.2, 0.7).at(0, 0, 0.36),
      four(function () { return box(VG.k, 0.11, 0.11, 0.36, 0.6); }, 0.39, 0.39, 0.16),
      four(function () { return gem(VG.a, 0.06, 0.18); }, 0.39, 0.39, 0.53),
      gem(VG.a, 0.16, 0.48).at(0, 0, 0.62)
    ]; },

    // Foundry: gunmetal plate, blue light
    rig: function () { return [
      pair(function () { return box(FD.d, 0.1, 0.48, 0.1); }, 0.17, 0, 0),
      box(FD.b, 0.3, 0.46, 0.14).at(0, 0, 0.06),
      box(FD.k, 0.24, 0.2, 0.16, 0.8).at(0, 0.1, 0.2),
      box(FD.a, 0.1, 0.06, 0.05).glow().at(0, 0.1, 0.36),
      lathe(FD.a, 6, [[0.1, 0], [0, 0.24]]).glow().rx(90).at(0, -0.23, 0.14)
    ]; },
    gunner: function () { return [
      pair(function () { return box(FD.b2, 0.09, 0.11, 0.24); }, 0.08, 0, 0),
      box(FD.b, 0.26, 0.18, 0.24, 1.15).at(0, 0, 0.24),
      box(FD.b2, 0.16, 0.09, 0.17).at(0, 0.13, 0.27),
      box(FD.a, 0.1, 0.03, 0.05).glow().at(0, 0.185, 0.36),
      box(FD.k, 0.13, 0.13, 0.12).at(0, 0, 0.5),
      box(FD.a, 0.11, 0.03, 0.045).glow().at(0, -0.07, 0.55),
      box(FD.d, 0.05, 0.44, 0.06).at(0.17, -0.2, 0.34),
      box(FD.a, 0.055, 0.07, 0.065).glow().at(0.17, -0.45, 0.338)
    ]; },
    mortar: function () { return [
      pair(function () { return box(FD.d, 0.12, 0.54, 0.12); }, 0.22, 0, 0),
      box(FD.b, 0.36, 0.52, 0.16).at(0, 0, 0.08),
      lathe(FD.k, 8, [[0.17, 0], [0.17, 0.1], [0.12, 0.14]]).at(0, 0.04, 0.24),
      lathe(FD.b2, 6, [[0.085, 0], [0.085, 0.36]]).rx(40).at(0, 0.02, 0.32),
      lathe(FD.a, 6, [[0.105, 0], [0.105, 0.06]]).glow().rx(40).at(0, -0.211, 0.596)
    ]; },
    titan: function () { return [
      pair(function () { return box(FD.d, 0.18, 0.3, 0.08); }, 0.17, -0.02, 0),
      pair(function () { return box(FD.b2, 0.14, 0.2, 0.3, 0.85); }, 0.17, 0, 0.06),
      box(FD.d, 0.32, 0.2, 0.1).at(0, 0, 0.34),
      box(FD.b, 0.5, 0.32, 0.3, 1.08).at(0, 0, 0.42),
      gem(FD.a, 0.1, 0.24).at(0, 0.22, 0.5),
      box(FD.k, 0.18, 0.18, 0.12, 0.8).at(0, -0.03, 0.72),
      box(FD.a, 0.14, 0.03, 0.05).glow().at(0, -0.115, 0.75),
      pair(function () { return box(FD.b2, 0.12, 0.48, 0.12); }, 0.33, -0.14, 0.56),
      pair(function () { return box(FD.a, 0.125, 0.06, 0.125).glow(); }, 0.33, -0.4, 0.558)
    ]; },
    forge: function () { return [
      box(FD.d, 0.94, 0.94, 0.1),
      box(FD.b, 0.56, 0.8, 0.34).at(-0.14, 0, 0.1),
      box(FD.k, 0.56, 0.8, 0.14, [0.45, 1]).at(-0.14, 0, 0.44),
      box(FD.a, 0.24, 0.03, 0.2).glow().at(-0.14, -0.4, 0.1), box(FD.a, 0.34, 0.03, 0.07).glow().at(-0.14, 0.4, 0.3),
      lathe(FD.b2, 6, [[0.1, 0], [0.075, 0.52]]).at(0.3, -0.24, 0.1), lathe(FD.b2, 6, [[0.1, 0], [0.075, 0.52]]).at(0.3, 0.1, 0.1),
      lathe(FD.a, 6, [[0.08, 0], [0.08, 0.05]]).glow().at(0.3, -0.24, 0.62), lathe(FD.a, 6, [[0.08, 0], [0.08, 0.05]]).glow().at(0.3, 0.1, 0.62),
      lathe(FD.k, 8, [[0.11, 0], [0.11, 0.16], [0.06, 0.22]]).at(0.31, 0.35, 0.1)
    ]; },

    // crystal fields sit at the back of their square so a worker can stand in front of them
    field1: function () { return shards([[-0.24, -0.22, 1, 8], [-0.02, -0.36, 0.75, -10], [-0.36, 0, 0.6, 12]], MINT); },
    field2: function () { return shards([[-0.26, -0.26, 1.4, 6], [0.02, -0.38, 1, -10], [-0.38, 0.02, 1, 12], [0.28, -0.36, 0.7, -14], [-0.36, 0.28, 0.7, 10]], MINT); },
    rock: function () { return [
      lathe(STONE, 6, [[0.3, 0], [0.34, 0.14], [0.25, 0.34], [0.1, 0.44], [0, 0.46]], 15).sc(1.05, 0.95, 1),
      lathe(ROCK2, 5, [[0.15, 0], [0.17, 0.08], [0.1, 0.2], [0, 0.24]], 40).at(0.24, 0.2, 0),
      lathe(ROCK2, 5, [[0.11, 0], [0.12, 0.06], [0.06, 0.15], [0, 0.17]], 10).at(-0.27, -0.1, 0)
    ]; },
    dry: function () { return [[-0.24, -0.22], [-0.02, -0.36], [-0.36, 0]].map(function (p) { return lathe(STONE, 4, [[0.07, 0], [0.04, 0.07], [0, 0.1]], 45).at(p[0], p[1], 0); }); }
  };
  function shards(list, c) {
    return list.map(function (s, i) {
      return lathe(i === 0 ? MINT2 : c, 4, [[0, 0], [0.1, 0.16], [0.075, 0.4], [0, 0.56]], 45).glow().sc(s[2]).ry(s[3]).at(s[0], s[1], 0);
    });
  }
  var BASES = { hive: 1, citadel: 1, forge: 1 }, SCENERY = { field1: 1, field2: 1, dry: 1, rock: 1 }, SHIELDED = { sentinel: 1, lancer: 1, paragon: 1 };

  /* ---------- projection and shading ---------- */
  function shade(hex, s) {
    var n = parseInt(hex.slice(1), 16), out = '#';
    [n >> 16 & 255, n >> 8 & 255, n & 255].forEach(function (ch) {
      var v = s <= 1 ? ch * s : ch + (255 - ch) * (s - 1);
      out += ('0' + Math.max(0, Math.min(255, Math.round(v))).toString(16)).slice(-2);
    });
    return out;
  }
  function centroid(v, idx) {
    var c = [0, 0, 0], n = idx ? idx.length : v.length;
    for (var i = 0; i < n; i++) { var p = v[idx ? idx[i] : i]; c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
    return [c[0] / n, c[1] / n, c[2] / n];
  }
  function normal(v, f) { // Newell's method
    var n = [0, 0, 0];
    for (var i = 0; i < f.length; i++) {
      var a = v[f[i]], b = v[f[(i + 1) % f.length]];
      n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]);
    }
    return unit(n);
  }
  function nearness(p) { return (p[0] + p[1]) * H * SIN + p[2] * COS; }

  /* Turns a list of parts into SVG paths, back to front. Every part is convex, so hiding its
     back faces is exact; whole parts are then ordered by how near their middle is. */
  function draw(parts) {
    var out = '', minY = 0, x0 = 0, x1 = 0, y1 = 0;
    parts.forEach(function (p) { p.mid = centroid(p.v); p.key = nearness(p.mid) + p.b; });
    parts.slice().sort(function (a, b) { return a.key - b.key; }).forEach(function (p) {
      var faces = [];
      p.f.forEach(function (f) {
        var n = normal(p.v, f), c = centroid(p.v, f);
        if (dot(n, [c[0] - p.mid[0], c[1] - p.mid[1], c[2] - p.mid[2]]) < 0) n = [-n[0], -n[1], -n[2]];
        if (dot(n, VIEW) <= 0.001) return;
        var l = Math.max(0, dot(n, LIGHT));
        faces.push({ f: f, k: nearness(c), s: p.g ? 0.78 + 0.34 * l : 0.4 + 0.66 * l });
      });
      faces.sort(function (a, b) { return a.k - b.k; }).forEach(function (F) {
        var d = '', col = shade(p.c, F.s);
        F.f.forEach(function (i, k) {
          var q = p.v[i], sx = (q[0] - q[1]) * H * 100, sy = ((q[0] + q[1]) * H * COS - q[2] * SIN) * 100;
          if (sy < minY) minY = sy; if (sy > y1) y1 = sy; if (sx < x0) x0 = sx; if (sx > x1) x1 = sx;
          d += (k ? 'L' : 'M') + sx.toFixed(1) + ' ' + sy.toFixed(1);
        });
        out += '<path d="' + d + 'Z" fill="' + col + '" stroke="' + col + '"/>';
      });
    });
    return { svg: out, top: minY, bottom: y1, left: x0, right: x1 };
  }

  var cache = {};
  function build(type, face, team) {
    var key = type + '-' + face + '-' + (team || 'x');
    if (cache[key]) return cache[key];
    var parts = flat(MODELS[type]()), s = SCENERY[type] ? 1 : (BASES[type] ? BASE_SCALE : UNIT_SCALE);
    var turn = { n: 0, e: 90, s: 180, w: 270 }[face] || 0;
    parts.forEach(function (p) { if (turn) p.rz(turn); p.sc(s); });
    if (team) parts.push(lathe(TEAM[team], 14, [[0.5, 0], [0.5, 0.05]]).sc(BASES[type] ? 1.16 : 1).under());
    var r = draw(parts), id = 'spr-' + key;
    var shadow = type === 'rock' ? '<ellipse cx="5" cy="4" rx="44" ry="' + (44 * COS).toFixed(1) + '" fill="#000" opacity=".22"/>' : team || SCENERY[type] ? '' : '<ellipse cx="5" cy="4" rx="' + (BASES[type] ? 58 : 34) + '" ry="' + ((BASES[type] ? 58 : 34) * COS).toFixed(1) + '" fill="#000" opacity=".22"/>';
    if (shadow && type !== 'rock') { // keep the shadow inside a cropped icon
      var sr = BASES[type] ? 58 : 34;
      r.left = Math.min(r.left, 5 - sr); r.right = Math.max(r.right, 5 + sr); r.bottom = Math.max(r.bottom, 4 + sr * COS);
    }
    r.id = id;
    r.markup = '<g id="' + id + '" stroke-width=".7" stroke-linejoin="round">' + shadow + r.svg + '</g>';
    var defs = root.document.getElementById('spr-defs');
    if (!defs) {
      var holder = root.document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      holder.setAttribute('width', 0); holder.setAttribute('height', 0); holder.setAttribute('aria-hidden', 'true');
      holder.style.position = 'absolute';
      holder.innerHTML = '<defs id="spr-defs"></defs>';
      root.document.body.appendChild(holder);
      defs = root.document.getElementById('spr-defs');
    }
    var tmp = root.document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    tmp.innerHTML = r.markup;
    defs.appendChild(tmp.firstChild);
    return (cache[key] = r);
  }

  /* svg(type, opts) -> markup for one sprite.
     opts.face  'n' (default), 'e', 's' or 'w': which way the figure looks; n is away from the viewer
     opts.team  'you' or 'foe': adds the coloured base the figure stands on
     opts.fit   crop to the figure, for icons; otherwise the shared board frame is used
     opts.cls   extra class names */
  function svg(type, opts) {
    opts = opts || {};
    var r = build(type, opts.face || 'n', opts.team), vb = BOX, extra = '';
    if (opts.fit) {
      var w = r.right - r.left, h = r.bottom - r.top, size = Math.max(w, h) + 14;
      vb = [(r.left + r.right) / 2 - size / 2, (r.top + r.bottom) / 2 - size / 2, size, size].map(function (n) { return +n.toFixed(1); });
    } else if (SHIELDED[type]) {
      // the shield: a ring on the ground and a faint dome over the figure
      var rx = 56, ry = (rx * COS).toFixed(1);
      extra = '<path class="dome" d="M' + -rx + ' 0A' + rx + ' 84 0 0 1 ' + rx + ' 0A' + rx + ' ' + ry + ' 0 0 1 ' + -rx + ' 0Z"/>' +
        '<ellipse class="shield" cx="0" cy="0" rx="' + rx + '" ry="' + ry + '"/>';
    }
    return '<svg class="spr ' + (opts.cls || '') + '" viewBox="' + vb.join(' ') + '" aria-hidden="true"><use href="#' + r.id + '"/>' + extra + '</svg>';
  }
  /* How tall a figure stands on screen, in squares; used to tell which figure a tap landed on. */
  function height(type) { return -build(type, 'n', 'you').top / 100; }

  return { svg: svg, height: height, COS: COS, SIN: SIN, TILT: TILT, ACCENT: ACCENT, BOX: BOX };
});
