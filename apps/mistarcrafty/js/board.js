/* miStarCrafty board: the ground under the figures.
   Draws a map's terrain as SVG (low ground, ramps, high ground with cliff walls), the markers on it
   (selection, moves, fog), and the small labels above it, and turns a tap into a square.
   Figures are drawn by a separate view (view-lowpoly.js or view-hd.js) that stands on this geometry.

   The map can be seen two ways, and turned in quarter turns:
     tilted    the ground is turned 45 degrees and leaned back 45 (an isometric view)
     top-down  the ground is a plain grid seen from straight above
   Turning never moves the camera. Instead every square is renumbered into "view squares" (toView),
   where the far side is always row 0, and everything is drawn in those. A point a east and b south of
   the middle of the view, z above the ground, lands on screen at
       right = a * cos(yaw) - b * sin(yaw)
       down  = (a * sin(yaw) + b * cos(yaw)) * cos(tilt) - z * sin(tilt)
   with yaw and tilt 45 degrees when tilted and 0 top-down. view-hd.js builds the same camera. */
(function (root) {
  'use strict';

  var H = Math.SQRT1_2;
  var LEVEL_Z = 0.2;             // how much one height level (ramp = 1, high ground = 2) lifts a square
  var SLAB = 0.4;                // thickness of the board's edge
  var NS = 'http://www.w3.org/2000/svg';

  /* opts.turns: quarter turns clockwise, 0 to 3.  opts.top: true for the top-down view. */
  function create(host, map, opts, onKey) {
    var n = map.n, c = (n - 1) / 2, k = (opts.turns || 0) & 3, top = !!opts.top;
    var CY = top ? 1 : H, SY = top ? 0 : H, CT = top ? 1 : H, ST = top ? 0 : H;
    // room around the ground: above for tall figures on the far row, below for the slab edge, and at the sides
    var SIDE = 0.5, TOP = top ? 0.95 : 1.2, BOTTOM = 0.6;
    var HW = top ? n / 2 : n * H, HH = n / 2;                  // half the ground's width and height on screen
    var WU = 2 * (HW + SIDE), HU = 2 * HH + TOP + BOTTOM;      // the whole drawing, in squares
    var W = WU * 100, HT = HU * 100, OX = W / 2, OY = (TOP + HH) * 100;
    host.style.setProperty('--wu', WU.toFixed(4));
    host.style.setProperty('--hu', HU.toFixed(4));
    host.style.setProperty('--oyu', (TOP + HH).toFixed(4));

    function toView(x, y) {
      return k === 1 ? [n - 1 - y, x] : k === 2 ? [n - 1 - x, n - 1 - y] : k === 3 ? [y, n - 1 - x] : [x, y];
    }
    function toBoard(vx, vy) {
      return k === 1 ? [vy, n - 1 - vx] : k === 2 ? [n - 1 - vx, n - 1 - vy] : k === 3 ? [n - 1 - vy, vx] : [vx, vy];
    }
    /* Which way a player's figures look, as a view direction: 0 far, 1 right, 2 near, 3 left.
       Player 0 attacks toward row 0 of the map, player 1 the other way. */
    function faceOf(owner) { return ((owner === 0 ? 0 : 2) + k) & 3; }
    function level(x, y) { return map.H[y * n + x]; }
    function zOf(x, y) { return level(x, y) * LEVEL_Z; }
    function proj(a, b, z) { return [a * CY - b * SY, (a * SY + b * CY) * CT - z * ST]; }

    /* Screen position of a square's middle, in squares from the middle of the ground: [right, down, nearness]. */
    function spot(x, y, lift) {
      var v = toView(x, y), a = v[0] - c, b = v[1] - c, z = zOf(x, y) + (lift || 0), p = proj(a, b, z);
      return [p[0], p[1], (a * SY + b * CY) * (top ? 1 : Math.SQRT2) + 2 * c + z * 0.1];
    }
    function place(el, x, y, dx, dy, zIndex) {
      var s = spot(x, y);
      el.style.left = 'calc(var(--ox) + var(--u) * ' + (s[0] + (dx || 0)).toFixed(4) + ')';
      el.style.top = 'calc(var(--oy) + var(--u) * ' + (s[1] + (dy || 0)).toFixed(4) + ')';
      el.style.zIndex = zIndex !== undefined ? zIndex : Math.round(s[2] * 10) + 10;
    }
    /* The board's size and middle on the page right now, in pixels. Zooming and panning are a CSS
       transform on the host, and this reads the transformed box, so taps keep landing on the right square. */
    function geom() {
      var r = host.getBoundingClientRect(), u = r.width / WU;
      return { r: r, u: u, ox: r.left + r.width / 2, oy: r.top + (TOP + HH) * u };
    }

    /* ---- drawing ---- */
    function P(a, b, z) { var p = proj(a, b, z); return (OX + p[0] * 100).toFixed(1) + ',' + (OY + p[1] * 100).toFixed(1); }
    function diamond(vx, vy, z, inset) {
      var a = vx - c, b = vy - c, r = 0.5 - (inset || 0);
      return P(a - r, b - r, z) + ' ' + P(a + r, b - r, z) + ' ' + P(a + r, b + r, z) + ' ' + P(a - r, b + r, z);
    }
    function ellipse(vx, vy, z, r, cls) {
      var p = proj(vx - c, vy - c, z);
      return '<ellipse class="' + cls + '" cx="' + (OX + p[0] * 100).toFixed(1) + '" cy="' + (OY + p[1] * 100).toFixed(1) +
        '" rx="' + (r * 100).toFixed(1) + '" ry="' + (r * CT * 100).toFixed(1) + '"/>';
    }
    function edge(a1, b1, a2, b2) {
      var p = proj(a1, b1, 0), q = proj(a2, b2, 0);
      return '<line class="cliff" x1="' + (OX + p[0] * 100).toFixed(1) + '" y1="' + (OY + p[1] * 100).toFixed(1) + '" x2="' + (OX + q[0] * 100).toFixed(1) + '" y2="' + (OY + q[1] * 100).toFixed(1) + '"/>';
    }
    function viewZ(vx, vy) { return vx < 0 || vy < 0 || vx >= n || vy >= n ? null : zOf.apply(null, toBoard(vx, vy)); }

    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('id', 'terrain'); svg.setAttribute('viewBox', '0 0 ' + W.toFixed(1) + ' ' + HT.toFixed(1));
    var html = '<defs><pattern id="pat-fog" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">' +
      '<rect class="fa" width="14" height="14"/><rect class="fb" width="7" height="14"/></pattern></defs><g id="ground">', cliffs = '';
    for (var sum = 0; sum <= 2 * (n - 1); sum++) {                    // far corner first
      for (var vx = Math.max(0, sum - n + 1); vx <= Math.min(n - 1, sum); vx++) {
        var vy = sum - vx, q = toBoard(vx, vy), lv = level(q[0], q[1]), z = lv * LEVEL_Z, a = vx - c, b = vy - c;
        var east = viewZ(vx + 1, vy), south = viewZ(vx, vy + 1);
        if (top) {
          // seen from above a cliff has no face, so mark each edge a piece cannot step across
          if (east !== null && Math.abs(east - z) > LEVEL_Z * 1.5) cliffs += edge(a + 0.5, b - 0.5, a + 0.5, b + 0.5);
          if (south !== null && Math.abs(south - z) > LEVEL_Z * 1.5) cliffs += edge(a - 0.5, b + 0.5, a + 0.5, b + 0.5);
        } else {
          if (east === null) east = -SLAB;
          if (south === null) south = -SLAB;
          if (south < z) html += '<polygon class="wl" points="' + P(a + 0.5, b + 0.5, z) + ' ' + P(a - 0.5, b + 0.5, z) + ' ' + P(a - 0.5, b + 0.5, south) + ' ' + P(a + 0.5, b + 0.5, south) + '"/>';
          if (east < z) html += '<polygon class="wr" points="' + P(a + 0.5, b - 0.5, z) + ' ' + P(a + 0.5, b + 0.5, z) + ' ' + P(a + 0.5, b + 0.5, east) + ' ' + P(a + 0.5, b - 0.5, east) + '"/>';
        }
        html += '<polygon class="top h' + lv + ((vx + vy) % 2 ? ' alt' : '') + '" data-x="' + q[0] + '" data-y="' + q[1] + '" tabindex="0" role="button" aria-label="Square ' +
          String.fromCharCode(97 + q[0]) + (n - q[1]) + (lv === 2 ? ', high ground' : lv === 1 ? ', ramp' : '') + (map.rock[q[1] * n + q[0]] ? ', rock' : '') + '" points="' + diamond(vx, vy, z) + '"/>';
        if (lv === 1) html += '<polygon class="rampmark" points="' + diamond(vx, vy, z, 0.1) + '"/>';
      }
    }
    html += cliffs + '</g><g id="fogs"></g><g id="marks"></g><g id="flashes"></g>';
    svg.innerHTML = html;
    var labels = document.createElement('div');
    labels.id = 'labels';
    host.insertBefore(svg, host.firstChild);
    host.appendChild(labels);
    var fogG = svg.querySelector('#fogs'), markG = svg.querySelector('#marks'), flashG = svg.querySelector('#flashes');

    function key(e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var t = e.target.closest ? e.target.closest('.top') : null;
      if (t) { e.preventDefault(); onKey(+t.dataset.x, +t.dataset.y); }
    }
    svg.addEventListener('keydown', key);

    /* vis: one byte per square, or null when everything is visible. */
    function setFog(vis) {
      var out = '';
      if (vis) for (var q = 0; q < n * n; q++) {
        if (vis[q]) continue;
        var x = q % n, y = (q / n) | 0, v = toView(x, y);
        out += '<polygon fill="url(#pat-fog)" points="' + diamond(v[0], v[1], zOf(x, y)) + '"/>';
      }
      fogG.innerHTML = out;
    }

    /* marks: [{ x, y, k }] where k is sel, last, move, atk, spawn, tmove or tatk. */
    var marked = {};
    function setMarks(marks) {
      var out = '';
      marked = {};
      marks.forEach(function (m) {
        var v = toView(m.x, m.y), z = zOf(m.x, m.y);
        if (m.k === 'move' || m.k === 'atk' || m.k === 'spawn') marked[m.y * n + m.x] = 1;
        if (m.k === 'sel') out += '<polygon class="m-sel" points="' + diamond(v[0], v[1], z, 0.04) + '"/>';
        else if (m.k === 'last') out += '<polygon class="m-last" points="' + diamond(v[0], v[1], z) + '"/>';
        else if (m.k === 'spawn') out += '<polygon class="m-spawn" points="' + diamond(v[0], v[1], z, 0.12) + '"/>';
        else if (m.k === 'move') out += ellipse(v[0], v[1], z, 0.2, 'm-move');
        else if (m.k === 'atk') out += ellipse(v[0], v[1], z, 0.45, 'm-atk');
        else if (m.k === 'tmove') out += ellipse(v[0], v[1], z, 0.13, 'm-tmove');
        else if (m.k === 'tatk') out += ellipse(v[0], v[1], z, 0.42, 'm-tatk');
      });
      markG.innerHTML = out;
    }
    function isMarked(x, y) { return !!marked[y * n + x]; }

    function flash(x, y) {
      var v = toView(x, y), p = document.createElementNS(NS, 'polygon');
      p.setAttribute('class', 'flash'); p.setAttribute('points', diamond(v[0], v[1], zOf(x, y)));
      flashG.appendChild(p);
      setTimeout(function () { p.remove(); }, 450);
    }

    /* The square under a point on the page. Higher ground is nearer the eye, so it wins. */
    function pick(clientX, clientY) {
      var g = geom(), sx = (clientX - g.ox) / g.u, sy = (clientY - g.oy) / g.u;
      for (var lv = 2; lv >= 0; lv--) {
        var d = (sy + lv * LEVEL_Z * ST) / CT, a = sx * CY + d * SY, b = d * CY - sx * SY;
        var vx = Math.floor(a + c + 0.5), vy = Math.floor(b + c + 0.5);
        if (vx < 0 || vy < 0 || vx >= n || vy >= n) continue;
        var q = toBoard(vx, vy);
        if (level(q[0], q[1]) === lv) return { x: q[0], y: q[1], sx: sx, sy: sy };
      }
      return { x: -1, y: -1, sx: sx, sy: sy };
    }

    /* Small text tags that float over the figures: spring amounts, base health. */
    var tags = {};
    function label(id, x, y, text, cls, dy) {
      var t = tags[id];
      if (!t) { t = tags[id] = document.createElement('i'); labels.appendChild(t); place(t, x, y, 0, dy || 0, 0); }
      t.className = cls; t.textContent = text;
    }

    function destroy() { svg.removeEventListener('keydown', key); svg.remove(); labels.remove(); }

    return {
      map: map, n: n, host: host, top: top, turns: k,
      frame: { halfWidth: HW + SIDE, up: TOP + HH, down: BOTTOM + HH },   // the drawing's edges, in squares from the middle
      spot: spot, place: place, geom: geom, level: level, zOf: zOf, toView: toView, toBoard: toBoard, faceOf: faceOf,
      setFog: setFog, setMarks: setMarks, isMarked: isMarked, flash: flash, pick: pick, label: label, destroy: destroy
    };
  }

  /* A small top-down picture of a map for the map picker. */
  function thumb(map) {
    var n = map.n, out = '';
    for (var q = 0; q < n * n; q++) {
      var x = q % n, y = (q / n) | 0, f = map.F[q];
      out += '<rect class="' + (map.rock[q] ? 'tr' : 'th' + map.H[q]) + '" x="' + x + '" y="' + y + '" width="1.03" height="1.03"/>';
      if (f >= 0) out += '<circle class="ts" cx="' + (x + 0.5) + '" cy="' + (y + 0.5) + '" r="' + (map.springs[f].v > 1 ? 0.36 : 0.24) + '"/>';
    }
    var b = map.start.base;
    out += '<rect class="tb you" x="' + (b[0] + 0.12) + '" y="' + (b[1] + 0.12) + '" width=".76" height=".76" rx=".15"/>' +
      '<rect class="tb foe" x="' + (n - 1 - b[0] + 0.12) + '" y="' + (n - 1 - b[1] + 0.12) + '" width=".76" height=".76" rx=".15"/>';
    return '<svg class="thumb" viewBox="0 0 ' + n + ' ' + n + '" aria-hidden="true">' + out + '</svg>';
  }

  root.Board = { create: create, thumb: thumb, LEVEL_Z: LEVEL_Z };
})(typeof self !== 'undefined' ? self : this);
