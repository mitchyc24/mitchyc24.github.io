/* miStarCrafty map pool.
   Each map is drawn as text, south half only (the middle row down to the bottom row); the north half is
   the same picture turned 180 degrees, so both players always get the same ground.

   land rows:  .  open ground      #  rock (blocks movement and straight shots)
               1  small spring     2  rich spring
               B  base             W  starting worker, standing on a small spring
               A  starting fighter (Protoast, Errans)      S  starting Zlurglings (two)
   high rows:  .  low ground       /  ramp       ^  high ground
               (left out for a flat map). Pieces walk between low and high ground only over a ramp.

   Loads as a browser global (Maps), in a Web Worker, or in Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Maps = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DEFS = [
    { id: 'flat-earth', name: 'Flat Earth', turns: 200,
      blurb: 'The original. Open ground, nowhere to hide.',
      land: ['.2..2..2.',
             '.........',
             '.1.....1.',
             '...SAS...',
             '..W.B.W..'] },

    { id: 'lost-tempura', name: 'Lost Tempura', turns: 200,
      blurb: 'Each base sits on a plateau behind two narrow ramps.',
      land: ['2.#.2.#.2',
             '.........',
             '1.......1',
             '...SAS...',
             '..W.B.W..'],
      high: ['.........',
             '.........',
             '../.../..',
             '^^^^^^^^^',
             '^^^^^^^^^'] },

    { id: 'blood-bathtub', name: 'Blood Bathtub', turns: 160,
      blurb: 'Tiny and brutal. Three lanes between the rocks.',
      land: ['2.#.#.2',
             '.......',
             '1.SAS.1',
             '.W.B.W.'] },

    { id: 'fighting-spigot', name: 'Fighting Spigot', turns: 240,
      blurb: 'A hill in the middle holds the best spring. Guns up there rule the map.',
      land: ['2..#.2.#..2',
             '...........',
             '1.........1',
             '...#...#...',
             '.1..SAS..1.',
             '...W.B.W...'],
      high: ['...^^^^^...',
             '...../.....',
             '...........',
             '...........',
             '...........',
             '...........'] },

    { id: 'big-game-punters', name: 'Big Game Punters', turns: 240,
      blurb: 'Mineral water everywhere, with the richest springs up on side ledges.',
      land: ['#.2.....2.#',
             '...........',
             '2...1.1...2',
             '..#.....#..',
             '.1..SAS..1.',
             '1..W.B.W..1'],
      high: ['...........',
             '^^.......^^',
             '^^/...../^^',
             '...........',
             '...........',
             '...........'] }
  ];

  var CAP = { W: 16, 1: 12, 2: 20 }, YIELD = { W: 1, 1: 1, 2: 2 }, LEVEL = { '.': 0, '/': 1, '^': 2 };

  function build(def) {
    var n = def.land[0].length, c = (n - 1) / 2, x, y;
    var flat = new Array(n).join('.') + '.';
    var high = def.high || def.land.map(function () { return flat; });
    if (n % 2 === 0 || def.land.length !== c + 1 || high.length !== c + 1) throw new Error(def.id + ': needs an odd width and ' + (c + 1) + ' rows');
    [def.land, high].forEach(function (rows) {
      rows.forEach(function (r) { if (r.length !== n) throw new Error(def.id + ': every row must be ' + n + ' wide'); });
      if (rows[0] !== rows[0].split('').reverse().join('')) throw new Error(def.id + ': the middle row must read the same both ways');
    });
    var at = function (rows, x, y) { return y >= c ? rows[y - c][x] : rows[n - 1 - y - c][n - 1 - x]; };

    var m = {
      id: def.id, name: def.name, blurb: def.blurb, n: n, turns: def.turns,
      H: new Int8Array(n * n), rock: new Uint8Array(n * n), F: new Int8Array(n * n).fill(-1),
      springs: [], start: { base: null, workers: [], A: null, S: [] }
    };
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
      var ch = at(def.land, x, y), hc = at(high, x, y), q = y * n + x;
      if (!(hc in LEVEL)) throw new Error(def.id + ': unknown height "' + hc + '"');
      m.H[q] = LEVEL[hc];
      if (ch === '#') m.rock[q] = 1;
      if (ch in CAP) { m.F[q] = m.springs.length; m.springs.push({ x: x, y: y, v: YIELD[ch], cap: CAP[ch] }); }
      if (y > c) { // the south player's starting squares
        if (ch === 'B') m.start.base = [x, y];
        else if (ch === 'W') m.start.workers.push([x, y]);
        else if (ch === 'A') m.start.A = [x, y];
        else if (ch === 'S') m.start.S.push([x, y]);
      } else if (y === c && 'BWAS'.indexOf(ch) >= 0) throw new Error(def.id + ': no starting pieces on the middle row');
      if ('.#12BWAS'.indexOf(ch) < 0) throw new Error(def.id + ': unknown square "' + ch + '"');
    }
    var st = m.start;
    if (!st.base || st.workers.length !== 2 || !st.A || st.S.length !== 2) throw new Error(def.id + ': needs B, two W, A and two S');
    return m;
  }

  var LIST = DEFS.map(build), BY = {};
  LIST.forEach(function (m) { BY[m.id] = m; });

  return { LIST: LIST, get: function (id) { return BY[id] || null; }, DEFAULT: 'flat-earth', build: build };
});
