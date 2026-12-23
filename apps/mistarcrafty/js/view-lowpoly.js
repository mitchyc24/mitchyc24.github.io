/* miStarCrafty low-poly figures: the original flat-shaded sprites (sprites.js), placed on the board as
   plain page elements. Light on the battery and works everywhere; view-hd.js is the animated alternative.
   Both views offer the same calls: sync, effect, destroy, step and setSharp. */
(function (root) {
  'use strict';

  function create(board, me) {
    var host = board.host, map = board.map, n = board.n;
    var layer = document.createElement('div'), fx = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    layer.id = 'pieces'; fx.setAttribute('id', 'fx'); fx.setAttribute('aria-hidden', 'true');
    host.insertBefore(layer, host.querySelector('#labels'));
    host.appendChild(fx);

    function el(cls, html) { var e = document.createElement('div'); e.className = cls; e.innerHTML = html || ''; layer.appendChild(e); return e; }
    function depth(x, y, extra) { return Math.round(board.spot(x, y)[2] * 10) + 10 + (extra || 0); }

    for (var q = 0; q < n * n; q++) if (map.rock[q]) { var r = el('piece scenery', Sprites.svg('rock')); board.place(r, q % n, (q / n) | 0); }
    var springs = map.springs.map(function (s) { var e = el('piece scenery'); board.place(e, s.x, s.y, 0, 0, depth(s.x, s.y, -1)); return { el: e, kind: '' }; });
    var pieces = {};

    /* model: { units, fields, vis, last }: what the player can see right now. */
    function sync(model) {
      springs.forEach(function (sp, i) {
        var s = map.springs[i], kind = model.fields[i] <= 0 ? 'dry' : (s.v > 1 ? 'field2' : 'field1');
        if (sp.kind !== kind) { sp.kind = kind; sp.el.innerHTML = Sprites.svg(kind); }
        sp.el.classList.toggle('fogged', !!model.vis && !model.vis[s.y * n + s.x]);
      });
      var seen = {};
      model.units.forEach(function (unit) {
        seen[unit.id] = 1;
        var p = pieces[unit.id], mine = unit.owner === me;
        if (!p) {
          p = pieces[unit.id] = el('piece new', Sprites.svg(unit.type, { face: 'nesw'[board.faceOf(unit.owner)], team: mine ? 'you' : 'foe' }));
          requestAnimationFrame(function () { requestAnimationFrame(function () { p.classList.remove('new'); }); });
        }
        board.place(p, unit.x, unit.y);
        p.classList.toggle('sh-up', unit.shield === true);
        p.classList.toggle('sh-down', unit.shield === false);
      });
      Object.keys(pieces).forEach(function (id) {
        if (seen[id]) return;
        var p = pieces[id]; delete pieces[id];
        p.classList.add('gone');
        setTimeout(function () { p.remove(); }, 230);
      });
    }

    /* A streak from a gun to its target. */
    function effect(last, vis) {
      if (!last || last.kind !== 'shot' || !last.to) return;
      if (vis && !vis[last.from[1] * n + last.from[0]] && last.p !== me) return;
      var g = board.geom(), a = board.spot(last.from[0], last.from[1], 0.55), b = board.spot(last.to[0], last.to[1], 0.4);
      var line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      fx.setAttribute('viewBox', '0 0 ' + g.r.width + ' ' + g.r.height);
      line.setAttribute('x1', g.ox - g.r.left + a[0] * g.u); line.setAttribute('y1', g.oy - g.r.top + a[1] * g.u);
      line.setAttribute('x2', g.ox - g.r.left + b[0] * g.u); line.setAttribute('y2', g.oy - g.r.top + b[1] * g.u);
      fx.appendChild(line);
      setTimeout(function () { line.remove(); }, 500);
    }

    function destroy() { layer.remove(); fx.remove(); }
    return { kind: 'lowpoly', sync: sync, effect: effect, destroy: destroy, step: function () {}, setSharp: function () {} };
  }

  root.ViewLowPoly = { create: create };
})(typeof self !== 'undefined' ? self : this);
