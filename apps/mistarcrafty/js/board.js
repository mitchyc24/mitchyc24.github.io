/* miStarCrafty board: the ground under the figures.
   Draws a map's terrain as an isometric SVG (low ground, ramps, high ground with cliff walls), the
   markers on it (selection, moves, fog), and the small labels above it, and turns a tap into a square.
   Figures are drawn by a separate view (view-lowpoly.js or view-hd.js) that stands on this geometry.

   Geometry, in squares: the board is turned 45 degrees and leaned back 45 (Sprites.TILT). A point
   px east and py south of the board's middle, z above the ground, lands on screen at
       right = (px - py) * 0.7071      down = (px + py) * 0.5 - z * 0.7071
   The same camera is rebuilt in view-hd.js, so both figure styles line up with this drawing. */
(function (root) {
  'use strict';

  var H = Math.SQRT1_2;
  var TOP = 1.2, BOTTOM = 0.6;   // room above the far corner for tall figures, and below for the slab edge
  var SIDE = 0.5;                // room left and right, so figures on the corner squares are not cut off
  var LEVEL_Z = 0.2;             // how much one height level (ramp = 1, high ground = 2) lifts a square
  var SLAB = 0.4;                // thickness of the board's edge
  var NS = 'http://www.w3.org/2000/svg';

  function create(host, map, flip, onKey) {
    var n = map.n, c = (n - 1) / 2, W = (n * Math.SQRT2 + 2 * SIDE) * 100, HT = (n + TOP + BOTTOM) * 100;
    var OX = W / 2, OY = (TOP + n / 2) * 100;
    host.style.setProperty('--n', n);

    function boardXY(vx, vy) { return flip ? [n - 1 - vx, n - 1 - vy] : [vx, vy]; }   // works both ways
    function level(x, y) { return map.H[y * n + x]; }
    function zOf(x, y) { return level(x, y) * LEVEL_Z; }

    /* Screen position of a square's middle, in squares from the board's middle: [right, down, nearness]. */
    function spot(x, y, lift) {
      var v = boardXY(x, y), px = v[0] - c, py = v[1] - c, z = zOf(x, y) + (lift || 0);
      return [(px - py) * H, (px + py) * 0.5 - z * H, px + py + 2 * c + z * 0.1];
    }
    function place(el, x, y, dx, dy, zIndex) {
      var s = spot(x, y);
      el.style.left = 'calc(var(--ox) + var(--u) * ' + (s[0] + (dx || 0)).toFixed(4) + ')';
      el.style.top = 'calc(var(--oy) + var(--u) * ' + (s[1] + (dy || 0)).toFixed(4) + ')';
      el.style.zIndex = zIndex !== undefined ? zIndex : Math.round(s[2] * 10) + 10;
    }
    /* The board's size and middle on the page right now, in pixels. */
    function geom() {
      var r = host.getBoundingClientRect(), u = r.width / (n * Math.SQRT2 + 2 * SIDE);
      return { r: r, u: u, ox: r.left + r.width / 2, oy: r.top + (TOP + n / 2) * u };
    }

    /* ---- drawing ---- */
    function P(cx, cy, z) { return (OX + (cx - cy) * H * 100).toFixed(1) + ',' + (OY + (cx + cy) * 50 - z * H * 100).toFixed(1); }
    function diamond(vx, vy, z, inset) {
      var a = vx - c, b = vy - c, r = 0.5 - (inset || 0);
      return P(a - r, b - r, z) + ' ' + P(a + r, b - r, z) + ' ' + P(a + r, b + r, z) + ' ' + P(a - r, b + r, z);
    }
    function ellipse(vx, vy, z, r, cls) {
      var a = vx - c, b = vy - c;
      return '<ellipse class="' + cls + '" cx="' + (OX + (a - b) * H * 100).toFixed(1) + '" cy="' + (OY + (a + b) * 50 - z * H * 100).toFixed(1) +
        '" rx="' + (r * 100).toFixed(1) + '" ry="' + (r * H * 100).toFixed(1) + '"/>';
    }

    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('id', 'terrain'); svg.setAttribute('viewBox', '0 0 ' + W.toFixed(1) + ' ' + HT.toFixed(1));
    var html = '<defs>' +
      '<pattern id="pat-fog" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect class="fa" width="14" height="14"/><rect class="fb" width="7" height="14"/></pattern>' +
      '</defs><g id="ground">';
    var tops = [];
    for (var sum = 0; sum <= 2 * (n - 1); sum++) {                    // far corner first
      for (var vx = Math.max(0, sum - n + 1); vx <= Math.min(n - 1, sum); vx++) {
        var vy = sum - vx, q = boardXY(vx, vy), lv = level(q[0], q[1]), z = lv * LEVEL_Z, a = vx - c, b = vy - c;
        var east = vx + 1 < n ? zOf.apply(null, boardXY(vx + 1, vy)) : -SLAB;
        var south = vy + 1 < n ? zOf.apply(null, boardXY(vx, vy + 1)) : -SLAB;
        if (south < z) html += '<polygon class="wl" points="' + P(a + 0.5, b + 0.5, z) + ' ' + P(a - 0.5, b + 0.5, z) + ' ' + P(a - 0.5, b + 0.5, south) + ' ' + P(a + 0.5, b + 0.5, south) + '"/>';
        if (east < z) html += '<polygon class="wr" points="' + P(a + 0.5, b - 0.5, z) + ' ' + P(a + 0.5, b + 0.5, z) + ' ' + P(a + 0.5, b + 0.5, east) + ' ' + P(a + 0.5, b - 0.5, east) + '"/>';
        html += '<polygon class="top h' + lv + ((vx + vy) % 2 ? ' alt' : '') + '" data-x="' + q[0] + '" data-y="' + q[1] + '" tabindex="0" role="button" aria-label="Square ' +
          String.fromCharCode(97 + q[0]) + (n - q[1]) + (lv === 2 ? ', high ground' : lv === 1 ? ', ramp' : '') + (map.rock[q[1] * n + q[0]] ? ', rock' : '') + '" points="' + diamond(vx, vy, z) + '"/>';
        if (lv === 1) html += '<polygon class="rampmark" points="' + diamond(vx, vy, z, 0.1) + '"/>';
      }
    }
    html += '</g><g id="fogs"></g><g id="marks"></g><g id="flashes"></g>';
    svg.innerHTML = html;
    var labels = document.createElement('div');
    labels.id = 'labels';
    host.insertBefore(svg, host.firstChild);
    host.appendChild(labels);
    Array.prototype.forEach.call(svg.querySelectorAll('.top'), function (t) { tops[+t.dataset.y * n + +t.dataset.x] = t; });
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
        var x = q % n, y = (q / n) | 0, v = boardXY(x, y);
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
        var v = boardXY(m.x, m.y), z = zOf(m.x, m.y);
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
      var v = boardXY(x, y), p = document.createElementNS(NS, 'polygon');
      p.setAttribute('class', 'flash'); p.setAttribute('points', diamond(v[0], v[1], zOf(x, y)));
      flashG.appendChild(p);
      setTimeout(function () { p.remove(); }, 450);
    }

    /* The square under a point on the page. Higher ground is nearer the eye, so it wins. */
    function pick(clientX, clientY) {
      var g = geom(), sx = (clientX - g.ox) / g.u, sy = (clientY - g.oy) / g.u;
      for (var lv = 2; lv >= 0; lv--) {
        var a = sx * Math.SQRT2, b = (sy + lv * LEVEL_Z * H) * 2;
        var vx = Math.floor((a + b) / 2 + c + 0.5), vy = Math.floor((b - a) / 2 + c + 0.5);
        if (vx < 0 || vy < 0 || vx >= n || vy >= n) continue;
        var q = boardXY(vx, vy);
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
      map: map, n: n, flip: flip, host: host,
      spot: spot, place: place, geom: geom, level: level, zOf: zOf, boardXY: boardXY,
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

  root.Board = { create: create, thumb: thumb, TOP: TOP, BOTTOM: BOTTOM, SIDE: SIDE, LEVEL_Z: LEVEL_Z };
})(typeof self !== 'undefined' ? self : this);
