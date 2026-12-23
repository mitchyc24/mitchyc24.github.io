/* miStarCrafty animated figures: every piece as a smooth, lit 3D model that moves even when idle.
   Drawn with three.js on a see-through canvas laid over the board's terrain (board.js), using the same
   camera as that drawing, with no perspective: turned 45 degrees and leaned back 45 when tilted, or
   straight down in the top-down view. Seen from straight above a figure is only the top of its head,
   so there each figure is leaned back 45 degrees toward the top of the screen, like a standing token. The models are built in
   code from simple solids, so there is nothing to download but the library itself, which is only
   fetched when this view is first used. view-lowpoly.js is the lighter alternative.

   World space: x east, y up, z south, one unit per square. Models are authored facing north (-z). */
(function (root) {
  'use strict';

  var T = null, loading = null, shared = null;

  function supported() {
    try { var c = document.createElement('canvas'); return !!(root.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'))); }
    catch (e) { return false; }
  }
  /* Fetches three.js once. Resolves true when the view can be used. */
  function load() {
    if (T) return Promise.resolve(true);
    if (!supported()) return Promise.resolve(false);
    if (!loading) loading = import(new URL('vendor/three.module.min.js', document.baseURI).href)
      .then(function (m) { T = m; return true; }, function () { loading = null; return false; });
    return loading;
  }

  var PAL = {
    sw: { a: 0xff3d9a, b: 0x4b2a5c, b2: 0x6d3f82, k: 0xeadcc6 },
    vg: { a: 0xffc933, b: 0xece8dc, b2: 0xc9c2ae, k: 0x2f3f73 },
    fd: { a: 0x3ea6ff, b: 0x5d6978, b2: 0x3d4650, k: 0x8c98a8, d: 0x252b33 }
  };
  var MINT = 0x7df0cf, STONE = 0x6c7786, SMOKE = 0xaab4c2, TEAM = { you: 0xf2eee4, foe: 0xd83a31 };
  var UNIT_SCALE = 1.3, BASE_SCALE = 1.06, DEG = Math.PI / 180;
  var BASES = { hive: 1, citadel: 1, forge: 1 };
  var sin = Math.sin, cos = Math.cos, abs = Math.abs;

  /* ---------- modelling kit: cached materials and geometries ---------- */
  function Kit() {
    var mats = {}, geos = {};
    function mat(c, glow, flat) {
      var key = c + '|' + (glow || 0) + '|' + (flat ? 1 : 0);
      return mats[key] || (mats[key] = new T.MeshStandardMaterial({
        color: c, roughness: glow ? 0.35 : 0.6, metalness: 0.06, flatShading: !!flat,
        emissive: glow ? c : 0x000000, emissiveIntensity: glow || 0
      }));
    }
    function geo(key, make) { return geos[key] || (geos[key] = make()); }
    function mesh(g, m, x, y, z) { var o = new T.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); return o; }
    var k = {
      mat: mat,
      /* ball(colour, radius, x, y, z, stretch x, y, z, glow) */
      ball: function (c, r, x, y, z, sx, sy, sz, glow) {
        var o = mesh(geo('ball', function () { return new T.SphereGeometry(1, 28, 18); }), mat(c, glow), x, y, z);
        o.scale.set(r * (sx || 1), r * (sy || 1), r * (sz || 1)); return o;
      },
      /* box(colour, width, height, depth, x, y, z, glow): x, y, z is its middle */
      box: function (c, w, h, d, x, y, z, glow) {
        var o = mesh(geo('box', function () { return new T.BoxGeometry(1, 1, 1); }), mat(c, glow), x, y, z);
        o.scale.set(w, h, d); return o;
      },
      /* cyl(colour, top radius, bottom radius, height, x, y, z, glow, sides, flat): x, y, z is its middle */
      cyl: function (c, rt, rb, h, x, y, z, glow, seg, flat) {
        seg = seg || 24;
        return mesh(geo('cyl' + [rt, rb, h, seg], function () { return new T.CylinderGeometry(rt, rb, h, seg); }), mat(c, glow, flat), x, y, z);
      },
      cone: function (c, r, h, x, y, z, glow, seg, flat) { return k.cyl(c, 0, r, h, x, y, z, glow, seg || 16, flat); },
      capsule: function (c, r, len, x, y, z, glow) {
        return mesh(geo('cap' + [r, len], function () { return new T.CapsuleGeometry(r, len, 6, 14); }), mat(c, glow), x, y, z);
      },
      /* a cut gem: x, y, z is its middle */
      gem: function (c, r, h, x, y, z, glow) {
        var o = mesh(geo('gem', function () { return new T.OctahedronGeometry(1, 0); }), mat(c, glow === undefined ? 0.75 : glow, true), x, y, z);
        o.scale.set(r, h / 2, r); return o;
      },
      /* a shape turned around the y axis; pts lists [radius, height] from the bottom up */
      lathe: function (c, pts, x, y, z, glow, seg, flat) {
        return mesh(geo('lathe' + pts + '|' + seg, function () {
          return new T.LatheGeometry(pts.map(function (p) { return new T.Vector2(p[0], p[1]); }), seg || 28);
        }), mat(c, glow, flat), x, y, z);
      },
      torus: function (c, R, r, x, y, z, glow) {
        return mesh(geo('tor' + [R, r], function () { return new T.TorusGeometry(R, r, 10, 40); }), mat(c, glow), x, y, z);
      },
      rock: function (c, r, x, y, z, sx, sy, sz, turn) {
        var o = mesh(geo('rock', function () { return new T.DodecahedronGeometry(1, 0); }), mat(c, 0, true), x, y, z);
        o.scale.set(r * sx, r * sy, r * sz); o.rotation.set(turn * 0.7, turn, turn * 0.4); return o;
      },
      dispose: function () { Object.keys(mats).forEach(function (i) { mats[i].dispose(); }); Object.keys(geos).forEach(function (i) { geos[i].dispose(); }); }
    };
    return k;
  }
  function G() { var g = new T.Group(); for (var i = 0; i < arguments.length; i++) g.add(arguments[i]); return g; }
  function at(o, x, y, z) { o.position.set(x, y, z); return o; }
  function rot(o, x, y, z) { o.rotation.set((x || 0) * DEG, (y || 0) * DEG, (z || 0) * DEG); return o; }
  function fwd(o) { o.rotation.x = -90 * DEG; return o; }   // points a cone or cylinder north

  /* ---------- models: each returns { g, tick(t) }; tick is the idle animation ---------- */
  var MODELS = {
    /* Zlurg: plum hide, bone claws, magenta glow */
    forager: function (k) {
      var P = PAL.sw, sac = k.ball(P.a, 0.12, 0, 0.3, 0.08, 1, 1, 1, 0.7);
      var head = G(k.ball(P.b2, 0.1, 0, 0, 0, 1, 0.85, 1.15), k.ball(P.a, 0.022, -0.05, 0.03, -0.09, 1, 1, 1, 1), k.ball(P.a, 0.022, 0.05, 0.03, -0.09, 1, 1, 1, 1),
        fwd(k.cone(P.k, 0.03, 0.13, -0.05, -0.03, -0.13)), fwd(k.cone(P.k, 0.03, 0.13, 0.05, -0.03, -0.13)));
      at(head, 0, 0.15, -0.3);
      var legs = [];
      [-1, 1].forEach(function (s) { [-0.13, 0.02, 0.17].forEach(function (z) { var l = rot(k.cyl(P.b2, 0.02, 0.014, 0.2, s * 0.24, 0.08, z), 0, 0, s * 38); legs.push(l); }); });
      var body = G(k.ball(P.b, 0.22, 0, 0.18, 0.02, 1, 0.72, 1.3), sac, head);
      var g = G(body); legs.forEach(function (l) { g.add(l); });
      return { g: g, tick: function (t) {
        body.position.y = 0.012 * sin(t * 2.2); sac.scale.setScalar(0.12 * (1 + 0.16 * sin(t * 3.2)));
        head.rotation.y = 0.35 * sin(t * 1.1); legs.forEach(function (l, i) { l.rotation.x = 0.18 * sin(t * 5 + i * 2); });
      } };
    },
    biter: function (k) {
      var P = PAL.sw;
      var head = G(k.ball(P.b2, 0.105, 0, 0, 0, 1, 0.9, 1.2), k.ball(P.a, 0.024, -0.06, 0.05, -0.08, 1, 1, 1, 1), k.ball(P.a, 0.024, 0.06, 0.05, -0.08, 1, 1, 1, 1),
        fwd(k.cone(P.k, 0.035, 0.13, -0.05, -0.04, -0.14)), fwd(k.cone(P.k, 0.035, 0.13, 0.05, -0.04, -0.14)));
      at(head, 0, 0.22, -0.3);
      var tail = G(rot(k.cone(P.b2, 0.06, 0.26, 0, 0, 0.13), 90)); at(tail, 0, 0.2, 0.24);
      var spines = [rot(k.cone(P.a, 0.055, 0.2, 0, 0.36, -0.08, 0.7), 12), rot(k.cone(P.a, 0.06, 0.25, 0, 0.38, 0.06, 0.7), 16), rot(k.cone(P.a, 0.05, 0.19, 0, 0.35, 0.2, 0.7), 22)];
      var torso = G(k.ball(P.b, 0.17, 0, 0.2, 0.02, 0.85, 0.72, 1.5)); spines.forEach(function (s) { torso.add(s); });
      var legs = [];
      [-1, 1].forEach(function (s) { [-0.12, 0.14].forEach(function (z) { legs.push(k.cyl(P.b2, 0.035, 0.022, 0.17, s * 0.11, 0.085, z)); }); });
      var g = G(torso, head, tail); legs.forEach(function (l) { g.add(l); });
      return { g: g, tick: function (t) {
        torso.scale.y = 1 + 0.05 * sin(t * 3.2); head.rotation.y = 0.4 * sin(t * 1.3); head.position.y = 0.22 + 0.012 * sin(t * 3.2);
        tail.rotation.y = 0.55 * sin(t * 4.2); legs.forEach(function (l, i) { l.position.y = 0.085 + 0.012 * Math.max(0, sin(t * 6 + i * 1.6)); });
      } };
    },
    leaper: function (k) {
      var P = PAL.sw, legs = G();
      [-1, 1].forEach(function (s) { [-0.13, 0.14].forEach(function (z) {
        legs.add(rot(k.cyl(P.b, 0.028, 0.018, 0.42, s * 0.2, 0.2, z), 0, 0, s * 24), k.ball(P.b2, 0.036, s * 0.12, 0.39, z));
      }); });
      var wingL = G(rot(k.gem(P.a, 0.07, 0.36, 0, 0.16, 0, 0.7), 0, 0, 0)), wingR = G(k.gem(P.a, 0.07, 0.36, 0, 0.16, 0, 0.7));
      at(wingL, -0.08, 0.5, 0.12); at(wingR, 0.08, 0.5, 0.12); wingL.scale.z = wingR.scale.z = 0.3;
      var head = G(k.ball(P.b, 0.09, 0, 0, 0, 1, 0.9, 1.2), rot(k.cone(P.k, 0.04, 0.24, 0, 0.08, -0.12), -55), k.ball(P.a, 0.02, -0.05, 0.03, -0.08, 1, 1, 1, 1), k.ball(P.a, 0.02, 0.05, 0.03, -0.08, 1, 1, 1, 1));
      at(head, 0, 0.47, -0.26);
      var body = G(k.ball(P.b2, 0.16, 0, 0.44, 0, 1, 0.8, 1.4), head, wingL, wingR);
      return { g: G(legs, body), tick: function (t) {
        var b = abs(sin(t * 2.4)); body.position.y = -0.05 + 0.06 * b; legs.scale.y = 0.9 + 0.1 * b;
        wingL.rotation.z = 0.6 + 0.3 * sin(t * 5); wingR.rotation.z = -0.6 - 0.3 * sin(t * 5); head.rotation.x = 0.15 * sin(t * 1.7);
      } };
    },
    ravager: function (k) {
      var P = PAL.sw;
      var head = G(k.ball(P.b2, 0.17, 0, 0, 0, 1, 0.8, 1.1), k.ball(P.a, 0.03, -0.08, 0.06, -0.14, 1, 1, 1, 1), k.ball(P.a, 0.03, 0.08, 0.06, -0.14, 1, 1, 1, 1),
        rot(k.cone(P.k, 0.065, 0.5, -0.25, 0.06, -0.2), -72, 0, 14), rot(k.cone(P.k, 0.065, 0.5, 0.25, 0.06, -0.2), -72, 0, -14));
      at(head, 0, 0.27, -0.38);
      var spines = [[-0.14, 0.26, 0.62], [0.04, 0.31, 0.65], [0.22, 0.27, 0.6], [0.38, 0.2, 0.5]].map(function (s, i) { return rot(k.cone(P.a, 0.085, s[1], 0, s[2], s[0], 0.7), 6 + i * 8); });
      var hump = G(k.ball(P.b, 0.33, 0, 0.36, 0.05, 1, 0.82, 1.25)); spines.forEach(function (s) { hump.add(s); });
      var g = G(hump, head);
      [-1, 1].forEach(function (s) { [-0.2, 0.24].forEach(function (z) { g.add(k.cyl(P.b2, 0.075, 0.06, 0.2, s * 0.21, 0.1, z)); }); });
      return { g: g, tick: function (t) {
        hump.scale.set(1 - 0.015 * sin(t * 1.8), 1 + 0.04 * sin(t * 1.8), 1); head.rotation.y = 0.22 * sin(t * 0.9); head.rotation.x = 0.06 * sin(t * 1.8);
      } };
    },
    hive: function (k) {
      var P = PAL.sw, pods = [];
      var dome = G(k.lathe(P.b, [[0.5, 0], [0.53, 0.1], [0.45, 0.3], [0.31, 0.48], [0.15, 0.6], [0.1, 0.64]], 0, 0, 0));
      for (var i = 0; i < 5; i++) { var a = (i * 72 + 20) * DEG; pods.push(k.ball(P.a, 0.12, 0.42 * cos(a), 0.11, 0.42 * sin(a), 1, 1, 1, 0.7)); }
      var maw = k.ball(P.a, 0.09, 0, 0.64, 0, 1, 0.6, 1, 0.9);
      dome.add(k.torus(P.b2, 0.1, 0.035, 0, 0.64, 0).rotateX(90 * DEG), maw,
        rot(k.cone(P.k, 0.07, 0.4, 0.27, 0.5, 0.1), 0, 0, -24), rot(k.cone(P.k, 0.07, 0.4, -0.27, 0.5, 0.08), 0, 0, 24), rot(k.cone(P.k, 0.07, 0.38, 0, 0.52, -0.26), -24));
      var g = G(dome); pods.forEach(function (p) { g.add(p); });
      return { g: g, tick: function (t) {
        var b = sin(t * 1.6); dome.scale.set(1 - 0.012 * b, 1 + 0.035 * b, 1 - 0.012 * b);
        pods.forEach(function (p, j) { p.scale.setScalar(0.12 * (1 + 0.18 * sin(t * 2.4 + j * 1.3))); });
        maw.scale.set(0.09 * (1 + 0.25 * sin(t * 3)), 0.054, 0.09 * (1 + 0.25 * sin(t * 3)));
      } };
    },

    /* Protoast: ivory armour, navy cloth, gold light */
    acolyte: function (k) {
      var P = PAL.vg, gem = k.gem(P.a, 0.07, 0.2, 0, 0.86, 0);
      var body = G(k.lathe(P.k, [[0.2, 0], [0.17, 0.2], [0.1, 0.42], [0.08, 0.46]], 0, 0, 0), k.cyl(P.b, 0.09, 0.14, 0.08, 0, 0.47, 0),
        k.ball(P.b, 0.085, 0, 0.6, 0, 1, 1.15, 1), k.box(P.a, 0.1, 0.022, 0.02, 0, 0.61, -0.078, 0.9), k.ball(P.b, 0.042, -0.15, 0.36, -0.04), k.ball(P.b, 0.042, 0.15, 0.36, -0.04));
      return { g: G(body, gem), tick: function (t) { body.position.y = 0.02 + 0.02 * sin(t * 2); gem.rotation.y = t * 1.6; gem.position.y = 0.88 + 0.035 * sin(t * 2.6); } };
    },
    sentinel: function (k) {
      var P = PAL.vg, gem = k.gem(P.a, 0.07, 0.26, 0.27, 0.82, -0.06);
      var head = G(k.ball(P.b, 0.08, 0, 0, 0), k.box(P.a, 0.025, 0.11, 0.17, 0, 0.09, 0.01, 0.6), k.box(P.k, 0.1, 0.028, 0.02, 0, 0.005, -0.075));
      at(head, 0, 0.61, 0);
      var top = G(k.cyl(P.b, 0.17, 0.11, 0.26, 0, 0.39, 0), k.ball(P.a, 0.085, -0.2, 0.5, 0, 1, 0.8, 1, 0.5), k.ball(P.a, 0.085, 0.2, 0.5, 0, 1, 0.8, 1, 0.5), head,
        k.cyl(P.k, 0.018, 0.018, 0.72, 0.27, 0.36, -0.06), gem);
      return { g: G(k.capsule(P.k, 0.05, 0.14, -0.085, 0.13, 0), k.capsule(P.k, 0.05, 0.14, 0.085, 0.13, 0), top), tick: function (t) {
        top.position.y = 0.008 * sin(t * 2.4); top.rotation.z = 0.03 * sin(t * 1.2); head.rotation.y = 0.3 * sin(t * 0.8);
        gem.rotation.y = t * 2; gem.scale.set(0.07 * (1 + 0.1 * sin(t * 4)), 0.13, 0.07 * (1 + 0.1 * sin(t * 4)));
      } };
    },
    lancer: function (k) {
      var P = PAL.vg;
      var cape = G(k.box(P.k, 0.27, 0.36, 0.02, 0, -0.18, 0)); at(cape, 0, 0.53, 0.1);
      var spear = G(k.cyl(P.b2, 0.015, 0.015, 0.86, 0, 0, 0), k.gem(P.a, 0.055, 0.3, 0, 0.56, 0)); at(spear, 0.2, 0.44, -0.06);
      var body = G(k.lathe(P.k, [[0.17, 0], [0.13, 0.2], [0.09, 0.34]], 0, 0, 0), k.cyl(P.b, 0.15, 0.1, 0.2, 0, 0.43, 0), k.ball(P.b, 0.075, 0, 0.6, 0),
        k.box(P.a, 0.025, 0.16, 0.16, 0, 0.7, 0.02, 0.6), k.box(P.k, 0.09, 0.026, 0.02, 0, 0.605, -0.07), cape, spear);
      return { g: G(body), tick: function (t) {
        body.position.y = 0.012 + 0.012 * sin(t * 1.9); cape.rotation.x = -0.28 - 0.14 * sin(t * 2.2); spear.rotation.x = (-62 + 3 * sin(t * 1.7)) * DEG;
      } };
    },
    paragon: function (k) {
      var P = PAL.vg, gem = k.gem(P.a, 0.19, 0.56, 0, 0.78, 0), ring = G(k.torus(P.b, 0.28, 0.024, 0, 0, 0).rotateX(90 * DEG)), shards = G();
      at(ring, 0, 0.44, 0);
      for (var i = 0; i < 4; i++) shards.add(at(G(k.gem(P.b, 0.05, 0.34, 0, 0, 0, 0)), 0.38 * cos(i * 90 * DEG), 0.56, 0.38 * sin(i * 90 * DEG)));
      return { g: G(k.lathe(P.k, [[0.18, 0], [0.1, 0.18], [0.06, 0.34]], 0, 0, 0), ring, shards, gem), tick: function (t) {
        gem.rotation.y = t; gem.position.y = 0.8 + 0.04 * sin(t * 2); ring.rotation.y = t * 0.7; ring.rotation.x = 0.18 * sin(t * 0.9);
        shards.rotation.y = -t * 0.6; shards.children.forEach(function (s, j) { s.position.y = 0.56 + 0.05 * sin(t * 2 + j * 1.57); });
      } };
    },
    citadel: function (k) {
      var P = PAL.vg, gem = k.gem(P.a, 0.16, 0.46, 0, 0.9, 0), ring = k.torus(P.a, 0.24, 0.012, 0, 0.6, 0, 0.7).rotateX(90 * DEG), small = [];
      var g = G(k.box(P.b2, 0.94, 0.16, 0.94, 0, 0.08, 0), k.box(P.b, 0.66, 0.2, 0.66, 0, 0.26, 0), rot(k.cyl(P.b, 0.16, 0.26, 0.2, 0, 0.46, 0, 0, 4, true), 0, 45), ring, gem);
      [-1, 1].forEach(function (x) { [-1, 1].forEach(function (z) {
        var s = k.gem(P.a, 0.055, 0.17, x * 0.39, 0.64, z * 0.39); small.push(s);
        g.add(rot(k.cyl(P.k, 0.05, 0.075, 0.36, x * 0.39, 0.34, z * 0.39, 0, 4, true), 0, 45), s);
      }); });
      return { g: g, tick: function (t) {
        gem.rotation.y = t * 0.9; gem.position.y = 0.92 + 0.04 * sin(t * 1.7); ring.rotation.z = t * 0.5;
        small.forEach(function (s, j) { s.position.y = 0.64 + 0.025 * sin(t * 2.2 + j * 1.57); s.rotation.y = -t * 1.4; });
      } };
    },

    /* Errans: gunmetal plate, blue light */
    rig: function (k) {
      var P = PAL.fd, drill = k.cone(P.a, 0.1, 0.26, 0, 0, 0, 0.6, 6, true), nose = fwd(G(drill)), beacon = k.ball(0xffb020, 0.03, 0.08, 0.37, 0.14, 1, 1, 1, 1);
      at(nose, 0, 0.14, -0.35);
      var hull = G(k.box(P.b, 0.3, 0.14, 0.46, 0, 0.13, 0), k.box(P.k, 0.24, 0.14, 0.2, 0, 0.27, 0.1), k.box(P.a, 0.2, 0.06, 0.02, 0, 0.28, -0.005, 0.8),
        k.cyl(P.b2, 0.05, 0.05, 0.05, 0, 0.14, -0.22).rotateX(90 * DEG), nose, beacon);
      return { g: G(k.box(P.d, 0.1, 0.1, 0.5, -0.17, 0.05, 0), k.box(P.d, 0.1, 0.1, 0.5, 0.17, 0.05, 0), hull), tick: function (t) {
        drill.rotation.y = t * 7; hull.position.y = 0.004 * sin(t * 31); beacon.scale.setScalar(sin(t * 4) > 0.3 ? 0.034 : 0.016);
      } };
    },
    gunner: function (k) {
      var P = PAL.fd;
      var head = G(k.ball(P.k, 0.075, 0, 0, 0, 1, 0.95, 1), k.box(P.a, 0.12, 0.04, 0.05, 0, 0.005, -0.055, 0.9)); at(head, 0, 0.57, 0);
      var rifle = G(k.box(P.d, 0.05, 0.06, 0.44, 0, 0, -0.2), k.box(P.a, 0.056, 0.066, 0.07, 0, 0, -0.44, 0.8), k.box(P.b2, 0.04, 0.09, 0.05, 0, -0.06, -0.1)); at(rifle, 0.17, 0.36, -0.02);
      var top = G(k.capsule(P.b, 0.115, 0.1, 0, 0.37, 0), k.box(P.b2, 0.17, 0.18, 0.09, 0, 0.38, 0.13), k.box(P.a, 0.09, 0.03, 0.02, 0, 0.43, 0.178, 0.8),
        k.ball(P.b2, 0.055, -0.17, 0.44, 0), k.ball(P.b2, 0.055, 0.17, 0.44, 0), head, rifle);
      return { g: G(k.capsule(P.b2, 0.05, 0.14, -0.08, 0.12, 0), k.capsule(P.b2, 0.05, 0.14, 0.08, 0.12, 0), top), tick: function (t) {
        top.position.y = 0.007 * sin(t * 2.6); head.rotation.y = 0.55 * sin(t * 0.7); rifle.rotation.x = 0.05 * sin(t * 1.3); rifle.rotation.y = 0.08 * sin(t * 0.7);
      } };
    },
    mortar: function (k) {
      var P = PAL.fd;
      var barrel = G(k.cyl(P.b2, 0.085, 0.095, 0.4, 0, 0.2, 0), k.cyl(P.a, 0.105, 0.105, 0.06, 0, 0.4, 0, 0.8)); at(barrel, 0, 0.1, 0);
      var turret = G(k.cyl(P.k, 0.15, 0.18, 0.12, 0, 0.06, 0), barrel); at(turret, 0, 0.24, 0.04);
      var hull = G(k.box(P.b, 0.36, 0.16, 0.52, 0, 0.16, 0), k.box(P.b2, 0.3, 0.04, 0.2, 0, 0.26, -0.15), turret);
      var g = G(k.box(P.d, 0.12, 0.12, 0.56, -0.22, 0.06, 0), k.box(P.d, 0.12, 0.12, 0.56, 0.22, 0.06, 0), hull);
      [-1, 1].forEach(function (s) { [-0.2, 0, 0.2].forEach(function (z) { g.add(k.cyl(P.b2, 0.055, 0.055, 0.13, s * 0.22, 0.06, z).rotateZ(90 * DEG)); }); });
      return { g: g, tick: function (t) {
        turret.rotation.y = 0.32 * sin(t * 0.5); barrel.rotation.x = (-40 + 5 * sin(t * 0.9)) * DEG; hull.position.y = 0.003 * sin(t * 27);
      }, muzzle: [0, 0.6, -0.25] };
    },
    titan: function (k) {
      var P = PAL.fd, core = k.gem(P.a, 0.09, 0.2, 0, 0.16, -0.17, 0.9), arms = [];
      var torso = G(k.box(P.b, 0.5, 0.3, 0.32, 0, 0.15, 0), k.box(P.k, 0.4, 0.06, 0.26, 0, 0.32, 0), core, k.ball(P.k, 0.09, 0, 0.38, -0.03, 1, 0.9, 1),
        k.box(P.a, 0.13, 0.04, 0.04, 0, 0.385, -0.1, 0.9));
      [-1, 1].forEach(function (s) {
        var arm = G(k.box(P.b2, 0.13, 0.13, 0.48, 0, 0, -0.14), k.cyl(P.d, 0.05, 0.05, 0.1, 0, 0, -0.4).rotateX(90 * DEG), k.box(P.a, 0.1, 0.1, 0.03, 0, 0, -0.455, 0.9), k.ball(P.b2, 0.09, 0, 0, 0.05));
        at(arm, s * 0.34, 0.2, 0); arms.push(arm); torso.add(arm);
      });
      at(torso, 0, 0.43, 0);
      var g = G(k.box(P.d, 0.32, 0.1, 0.2, 0, 0.38, 0), torso);
      [-1, 1].forEach(function (s) { g.add(k.box(P.d, 0.18, 0.08, 0.3, s * 0.17, 0.04, -0.02), k.cyl(P.b2, 0.07, 0.085, 0.3, s * 0.17, 0.2, 0)); });
      return { g: g, tick: function (t) {
        torso.rotation.y = 0.14 * sin(t * 0.6); torso.position.y = 0.43 + 0.008 * sin(t * 2.2); core.rotation.y = t * 2;
        core.scale.set(0.09 * (1 + 0.15 * sin(t * 3.4)), 0.1, 0.09 * (1 + 0.15 * sin(t * 3.4)));
        arms[0].rotation.x = 0.05 * sin(t * 1.1); arms[1].rotation.x = 0.05 * sin(t * 1.1 + 2);
      } };
    },
    forge: function (k) {
      var P = PAL.fd, puffs = [], dish = G(rot(k.cone(P.k, 0.11, 0.07, 0, 0.1, 0), 150), k.cyl(P.b2, 0.012, 0.012, 0.1, 0, 0.04, 0)), door = k.box(P.a, 0.24, 0.2, 0.02, -0.14, 0.2, -0.405, 0.8);
      at(dish, -0.14, 0.58, 0.22);
      var g = G(k.box(P.d, 0.94, 0.1, 0.94, 0, 0.05, 0), k.box(P.b, 0.56, 0.34, 0.8, -0.14, 0.27, 0), k.box(P.k, 0.5, 0.07, 0.84, -0.14, 0.475, 0), k.box(P.k, 0.3, 0.06, 0.84, -0.14, 0.54, 0),
        door, k.box(P.a, 0.34, 0.06, 0.02, -0.14, 0.32, 0.405, 0.8), k.cyl(P.k, 0.11, 0.11, 0.2, 0.31, 0.2, 0.34), k.ball(P.k, 0.11, 0.31, 0.3, 0.34, 1, 0.5, 1), dish);
      [-0.24, 0.08].forEach(function (z, c) {
        g.add(k.cyl(P.b2, 0.075, 0.1, 0.52, 0.3, 0.36, z), k.cyl(P.a, 0.082, 0.082, 0.04, 0.3, 0.63, z, 0.8));
        for (var i = 0; i < 3; i++) { var p = k.ball(SMOKE, 0.06, 0.3, 0.7, z); p.userData = { c: c, i: i, z: z }; puffs.push(p); g.add(p); }
      });
      return { g: g, tick: function (t) {
        puffs.forEach(function (p) {
          var f = (t * 0.28 + p.userData.i / 3 + p.userData.c * 0.17) % 1;
          p.position.set(0.3 + 0.1 * f * sin(t + p.userData.i), 0.68 + 0.5 * f, p.userData.z + 0.06 * f); p.scale.setScalar(0.035 + 0.06 * f * (1 - f) * 2.4);
        });
        dish.rotation.y = t * 0.9; door.scale.y = 0.2 * (0.92 + 0.08 * sin(t * 3));
      } };
    }
  };

  var SHARDS = {
    field1: [[-0.24, -0.22, 1, 8], [-0.02, -0.36, 0.75, -10], [-0.36, 0, 0.6, 12]],
    field2: [[-0.26, -0.26, 1.4, 6], [0.02, -0.38, 1, -10], [-0.38, 0.02, 1, 12], [0.28, -0.36, 0.7, -14], [-0.36, 0.28, 0.7, 10]]
  };
  /* A mineral spring: a cluster of crystals with its own material, so it can dim under fog and pulse by itself. */
  function spring(k, kind) {
    var g = G(), m = null, spark = null;
    if (kind === 'dry') [[-0.24, -0.22], [-0.02, -0.36], [-0.36, 0]].forEach(function (p, i) { g.add(k.rock(STONE, 0.07, p[0], 0.04, p[1], 1, 0.8, 1, i + 1)); });
    else {
      m = k.mat(MINT, 0.5, true).clone();
      SHARDS[kind].forEach(function (s) {
        var o = k.lathe(MINT, [[0, 0], [0.1, 0.16], [0.075, 0.4], [0, 0.56]], s[0], 0, s[1], 0.5, 5, true);
        o.material = m; o.scale.setScalar(s[2]); o.rotation.z = s[3] * DEG; g.add(o);
      });
      spark = k.gem(0xffffff, 0.035, 0.12, SHARDS[kind][0][0], 0.6 * SHARDS[kind][0][2] + 0.1, SHARDS[kind][0][1], 1); g.add(spark);
    }
    return { g: g, mat: m, tick: function (t, dim) {
      if (!m) return;
      m.emissiveIntensity = dim ? 0.08 : 0.42 + 0.2 * sin(t * 2); m.color.setHex(dim ? 0x3d7a6c : MINT);
      var f = (t * 0.45) % 1; spark.visible = !dim && f < 0.35; spark.scale.setScalar(0.05 * sin(f / 0.35 * Math.PI)); spark.rotation.y = t * 3;
    } };
  }

  /* ---------- the view ---------- */
  function create(board, me) {
    if (!T) throw new Error('three.js is not loaded');
    if (!shared) {
      var cv = document.createElement('canvas'); cv.id = 'gl';
      shared = { canvas: cv, renderer: new T.WebGLRenderer({ canvas: cv, alpha: true, antialias: true }), kit: Kit() };
      shared.renderer.setClearColor(0x000000, 0);
    }
    var canvas = shared.canvas, renderer = shared.renderer, k = shared.kit;
    var host = board.host, map = board.map, n = board.n, c = (n - 1) / 2, LZ = root.Board.LEVEL_Z, top = board.top;
    var LEAN = top ? -45 * DEG : 0, UP = top ? new T.Vector3(0, Math.SQRT1_2, -Math.SQRT1_2) : new T.Vector3(0, 1, 0), sharp = 1;
    host.insertBefore(canvas, host.querySelector('#labels'));

    var scene = new T.Scene(), fr = board.frame;
    var cam = new T.OrthographicCamera(-fr.halfWidth, fr.halfWidth, fr.up, -fr.down, 0.1, 200);
    if (top) { cam.position.set(0, 60, 0); cam.up.set(0, 0, -1); } else cam.position.set(0.5 * 60, Math.SQRT1_2 * 60, 0.5 * 60);
    cam.lookAt(0, 0, 0);
    scene.add(new T.HemisphereLight(0xffffff, 0x6f7c92, 1.15));
    var sun = new T.DirectionalLight(0xffffff, 1.9); sun.position.set(3, 10, 6.2); scene.add(sun);

    function pos(x, y, lift) { var v = board.toView(x, y); return new T.Vector3(v[0] - c, board.zOf(x, y) + (lift || 0), v[1] - c); }
    function leaned(obj, p) { var h = G(obj); h.rotation.x = LEAN; h.position.copy(p); scene.add(h); return h; }

    // unseen stand-ins for the ground and the cliffs, so figures behind high ground are hidden by it
    var hide = new T.MeshBasicMaterial({ colorWrite: false }), solid = new T.BoxGeometry(1, 1, 1), statics = [hide, solid];
    var floor = new T.Mesh(solid, hide); floor.scale.set(n + 6, 1, n + 6); floor.position.y = -0.5; floor.renderOrder = -1; scene.add(floor);
    var blobGeo = new T.CircleGeometry(1, 24), blobMat = new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.24, depthWrite: false });
    statics.push(blobGeo, blobMat);
    function blob(r, p) { var b = new T.Mesh(blobGeo, blobMat); b.rotation.x = -90 * DEG; b.scale.setScalar(r); b.position.set(p.x + 0.04, p.y + 0.006, p.z + 0.03); scene.add(b); return b; }

    for (var q = 0; q < n * n; q++) {
      var x = q % n, y = (q / n) | 0, lv = map.H[q], p = pos(x, y);
      if (lv > 0 && !top) { var wall = new T.Mesh(solid, hide); wall.scale.set(1, lv * LZ, 1); wall.position.set(p.x, lv * LZ / 2, p.z); wall.renderOrder = -1; scene.add(wall); }
      if (map.rock[q]) {
        var turn = (x * 7 + y * 13) % 6;
        var r = G(k.rock(STONE, 0.3, 0, 0.2, 0, 1.1, 0.8, 1, turn), k.rock(STONE, 0.17, 0.22, 0.11, 0.18, 1, 0.8, 1, turn + 2), k.rock(0x7d8897, 0.13, -0.24, 0.08, -0.1, 1, 0.8, 1.1, turn + 4));
        r.rotation.y = turn; leaned(r, p); blob(0.44, p);
      }
    }
    var springs = map.springs.map(function (s) { return { x: s.x, y: s.y, v: s.v, kind: '', obj: null, dim: false, phase: (s.x * 3 + s.y) % 7, holder: leaned(G(), pos(s.x, s.y)) }; });
    springs.forEach(function (s) { blob(s.v > 1 ? 0.42 : 0.3, pos(s.x, s.y).add(new T.Vector3(-0.12, 0, -0.14))); });

    var domeGeo = new T.SphereGeometry(0.46, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), ringGeo = new T.TorusGeometry(0.46, 0.012, 8, 48);
    var fxGeo = new T.SphereGeometry(1, 16, 12);
    statics.push(domeGeo, ringGeo, fxGeo);

    var units = {}, fxs = [], first = true, clock = 0, lastNow = 0, raf = 0, dead = false;
    function homeFace(owner) { return -board.faceOf(owner) * Math.PI / 2; }
    function faceTo(u, target) { var dx = target.x - u.g.position.x, dz = target.z - u.g.position.z; if (abs(dx) + abs(dz) > 0.01) u.faceTo = Math.atan2(-dx, -dz); u.faceUntil = clock + 0.9; }

    function addUnit(unit) {
      var model = MODELS[unit.type](k), base = !!BASES[unit.type], s = base ? BASE_SCALE : UNIT_SCALE;
      var inner = G(model.g); inner.scale.setScalar(s);
      // g stands on the square; lean tips the figure back in the top-down view; spin turns it to face its way
      var spin = G(inner), lean = G(spin), disc = k.cyl(TEAM[unit.owner === me ? 'you' : 'foe'], 0.5, 0.5, 0.045, 0, 0.0225, 0), g = G(lean, disc);
      lean.rotation.x = LEAN;
      if (base) disc.scale.set(1.16, 1, 1.16);
      var u = { id: unit.id, type: unit.type, owner: unit.owner, x: unit.x, y: unit.y, g: g, spin: spin, inner: inner, tick: model.tick, base: base,
        phase: (unit.id * 1.618) % 6.28, face: homeFace(unit.owner), faceTo: homeFace(unit.owner), faceUntil: 0, anim: null, shield: undefined, dome: null };
      if (unit.shield !== undefined) {
        var dm = new T.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.18, depthWrite: false, side: T.DoubleSide });
        var rm = new T.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.9 });
        u.dome = new T.Mesh(domeGeo, dm); u.ring = new T.Mesh(ringGeo, rm); u.dome.scale.set(1.15, 1.75, 1.15); u.ring.scale.setScalar(1.15);
        u.ring.rotation.x = 90 * DEG; u.ring.position.y = 0.06; lean.add(u.dome); g.add(u.ring);
      }
      g.position.copy(pos(unit.x, unit.y)); spin.rotation.y = u.face;
      scene.add(g); units[unit.id] = u;
      return u;
    }
    function dropUnit(u) {
      scene.remove(u.g);
      if (u.dome) { u.dome.material.dispose(); u.ring.material.dispose(); }
      if (units[u.id] === u) delete units[u.id];
    }

    /* model: { units, fields, vis, last }: what the player can see right now. */
    function sync(model) {
      var seen = {}, last = model.last || {}, born = last.ids || [];
      model.units.forEach(function (unit) {
        seen[unit.id] = 1;
        var u = units[unit.id];
        if (u && u.anim && u.anim.k === 'die') { dropUnit(u); u = null; }
        if (!u) {
          u = addUnit(unit);
          if (!first) u.anim = { k: born.indexOf(unit.id) >= 0 ? 'spawn' : 'appear', t0: clock, dur: born.indexOf(unit.id) >= 0 ? 0.45 : 0.18 };
          if (u.anim) u.inner.scale.setScalar(0.001);
        } else if (u.x !== unit.x || u.y !== unit.y) {
          var to = pos(unit.x, unit.y), jump = unit.type === 'leaper';
          u.anim = { k: 'move', t0: clock, dur: jump ? 0.42 : 0.3, from: u.g.position.clone(), to: to, arc: jump ? 0.7 : 0.07 };
          faceTo(u, to); u.x = unit.x; u.y = unit.y;
        }
        if (u.dome && u.shield !== unit.shield) {
          if (u.shield !== undefined && !first) u.pop = clock;       // crust broke or came back
          u.shield = unit.shield;
        }
      });
      Object.keys(units).forEach(function (id) {
        var u = units[id];
        if (seen[id] || (u.anim && (u.anim.k === 'die' || u.anim.k === 'vanish'))) return;
        var killed = last.targetId === u.id && last.result === 'kill';
        u.anim = { k: killed ? 'die' : 'vanish', t0: clock + (killed ? 0.16 : 0), dur: killed ? 0.4 : 0.15 };
      });
      springs.forEach(function (s, i) {
        var kind = model.fields[i] <= 0 ? 'dry' : (s.v > 1 ? 'field2' : 'field1');
        if (s.kind !== kind) {
          if (s.obj) { s.holder.remove(s.obj.g); if (s.obj.mat) s.obj.mat.dispose(); }
          s.kind = kind; s.obj = spring(k, kind); s.holder.add(s.obj.g);
        }
        s.dim = !!model.vis && !model.vis[s.y * n + s.x];
      });
      first = false;
    }

    function burst(p, color, size, dur, delay) {
      var m = new T.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.9, depthWrite: false });
      var o = new T.Mesh(fxGeo, m); o.position.copy(p); o.visible = false; scene.add(o);
      fxs.push({ k: 'burst', o: o, t0: clock + (delay || 0), dur: dur, size: size });
    }
    /* Plays the attack in `last`. Called after sync, so a melee capture already has its move under way. */
    function effect(last, vis) {
      if (!last || !last.to || (last.kind !== 'shot' && last.kind !== 'strike')) return;
      var a = units[last.id], to = pos(last.to[0], last.to[1]), hitColor = last.result === 'shield' ? 0xffe08a : 0xff6257;
      var seesFrom = !vis || vis[last.from[1] * n + last.from[0]] || last.p === me;
      if (last.kind === 'shot') {
        var lob = last.unit === 'mortar', dur = lob ? 0.5 : 0.2;
        if (a && seesFrom) {
          faceTo(a, to); a.kick = clock;
          var from = a.g.position.clone().addScaledVector(UP, (lob ? 0.75 : 0.48) * UNIT_SCALE);
          var shot = new T.Mesh(fxGeo, new T.MeshBasicMaterial({ color: 0x9fd4ff })); shot.scale.setScalar(lob ? 0.1 : 0.06); scene.add(shot);
          fxs.push({ k: 'shot', o: shot, t0: clock + 0.08, dur: dur, from: from, to: to.clone().addScaledVector(UP, 0.35), arc: lob ? 1.5 : 0 });
        }
        burst(to.clone().addScaledVector(UP, 0.35), hitColor, 0.5, 0.3, 0.08 + dur);
      } else {
        if (a && last.result !== 'kill') { faceTo(a, to); a.anim = { k: 'lunge', t0: clock, dur: 0.32, from: a.g.position.clone(), to: to }; }
        burst(to.clone().addScaledVector(UP, 0.3), hitColor, 0.45, 0.28, 0.14);
      }
    }

    function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
    function update(dt) {
      clock += dt;
      Object.keys(units).forEach(function (id) {
        var u = units[id], a = u.anim, s = u.base ? BASE_SCALE : UNIT_SCALE, f;
        u.tick(clock + u.phase);
        if (a) {
          f = Math.min(1, Math.max(0, (clock - a.t0) / a.dur));
          if (a.k === 'move') { u.g.position.lerpVectors(a.from, a.to, ease(f)).addScaledVector(UP, a.arc * sin(Math.PI * f)); }
          else if (a.k === 'lunge') { u.g.position.lerpVectors(a.from, a.to, 0.5 * sin(Math.PI * f)); }
          else if (a.k === 'spawn') { var b = 1 + 2.2 * Math.pow(f - 1, 3) + 1.2 * Math.pow(f - 1, 2); u.inner.scale.setScalar(Math.max(0.001, s * b)); u.inner.position.y = 0.5 * (1 - f) * (1 - f); }
          else if (a.k === 'appear') u.inner.scale.setScalar(Math.max(0.001, s * f));
          else if (a.k === 'die') { u.g.scale.setScalar(Math.max(0.001, 1 - f * f)); u.g.rotation.z = 0.5 * f; u.g.position.addScaledVector(UP, -dt * 0.5 * f); }
          else if (a.k === 'vanish') u.g.scale.setScalar(Math.max(0.001, 1 - f));
          if (f >= 1) {
            if (a.k === 'die' || a.k === 'vanish') { dropUnit(u); return; }
            if (a.k === 'spawn' || a.k === 'appear') { u.inner.scale.setScalar(s); u.inner.position.y = 0; }
            if (a.k === 'lunge') u.g.position.copy(a.from);
            u.anim = null;
          }
        }
        // turn toward whatever it is doing, then back to face the enemy
        if (clock > u.faceUntil) u.faceTo = homeFace(u.owner);
        var d = Math.atan2(sin(u.faceTo - u.face), cos(u.faceTo - u.face));
        u.face += d * Math.min(1, dt * 11); u.spin.rotation.y = u.face;
        // recoil after a shot
        var kick = u.kick !== undefined ? (clock - u.kick) / 0.3 : 1;
        u.inner.position.z = kick < 1 ? 0.12 * (1 - kick) * s : 0;
        if (u.dome) {
          var pop = u.pop !== undefined ? Math.min(1, (clock - u.pop) / 0.35) : 1, up = u.shield === true;
          u.dome.visible = up || pop < 1;
          u.dome.material.opacity = up ? (0.15 + 0.05 * sin(clock * 3 + u.phase)) * pop + (1 - pop) * 0.5 : 0.5 * (1 - pop);
          u.dome.scale.set(1.15 * (up ? 1 : 1 + 0.5 * pop), 1.75 * (up ? 1 : 1 + 0.3 * pop), 1.15 * (up ? 1 : 1 + 0.5 * pop));
          u.ring.material.opacity = up ? 0.9 : (sin(clock * 9) > 0 ? 0.5 : 0.15);
        }
      });
      springs.forEach(function (s) { if (s.obj) s.obj.tick(clock + s.phase, s.dim); });
      for (var i = fxs.length - 1; i >= 0; i--) {
        var e = fxs[i], f = (clock - e.t0) / e.dur;
        if (f < 0) continue;
        e.o.visible = true;
        if (e.k === 'shot') { e.o.position.lerpVectors(e.from, e.to, Math.min(1, f)).addScaledVector(UP, e.arc * sin(Math.PI * Math.min(1, f))); }
        else { e.o.scale.setScalar(e.size * (0.25 + 0.75 * Math.min(1, f))); e.o.material.opacity = 0.9 * (1 - Math.min(1, f)); }
        if (f >= 1) { scene.remove(e.o); e.o.material.dispose(); fxs.splice(i, 1); }
      }
    }

    function resize() {
      var w = host.clientWidth, h = host.clientHeight;
      if (!w || !h) return;
      renderer.setPixelRatio(Math.min(Math.min(root.devicePixelRatio || 1, 2) * sharp, 4));   // more pixels when zoomed in, within reason
      renderer.setSize(w, h, false);
    }
    function frame(now) {
      if (dead) return;
      raf = requestAnimationFrame(frame);
      if (lastNow && now - lastNow < 22) return;   // about 40 frames a second is plenty, and easier on the battery
      var dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 0;
      lastNow = now;
      if (!host.offsetParent) return;           // the game screen is hidden
      update(dt); renderer.render(scene, cam);
    }
    var ro = root.ResizeObserver ? new root.ResizeObserver(resize) : null;
    if (ro) ro.observe(host); else root.addEventListener('resize', resize);
    resize();
    raf = requestAnimationFrame(frame);

    function destroy() {
      dead = true; cancelAnimationFrame(raf);
      if (ro) ro.disconnect(); else root.removeEventListener('resize', resize);
      Object.keys(units).forEach(function (id) { dropUnit(units[id]); });
      springs.forEach(function (s) { if (s.obj && s.obj.mat) s.obj.mat.dispose(); });
      fxs.forEach(function (e) { e.o.material.dispose(); });
      statics.forEach(function (o) { o.dispose(); });
      renderer.clear(); canvas.remove();
    }
    /* For tests and screenshots: jump the animation clock forward and draw one frame. */
    function step(seconds) { update(seconds); renderer.render(scene, cam); }

    /* The board is zoomed with a CSS transform, which would blur this canvas; draw it finer to match. */
    function setSharp(scale) { if (scale !== sharp) { sharp = scale; resize(); } }

    return { kind: 'hd', sync: sync, effect: effect, destroy: destroy, step: step, setSharp: setSharp };
  }

  root.ViewHD = { supported: supported, load: load, ready: function () { return !!T; }, create: create };
})(typeof self !== 'undefined' ? self : this);
