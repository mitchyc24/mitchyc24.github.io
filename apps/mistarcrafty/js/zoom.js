/* miStarCrafty zoom and pan: lets the player look closer at the board without moving anything else.
   The board (target) is scaled and shifted with a CSS transform inside its frame (wrap), which clips it.
   Pinch or use the wheel to zoom about the point under the fingers; drag to pan once zoomed in.
   Nothing here knows about the game: board.js reads the transformed box when it works out a tap. */
(function (root) {
  'use strict';

  /* opts.max: largest scale.  opts.onChange(scale, settled): called on every change; settled is true once
     a gesture has ended, which is the moment to redraw anything that should be sharp at the new size. */
  function attach(wrap, target, opts) {
    var MAX = opts.max || 3, s = 1, tx = 0, ty = 0;
    var pts = {}, count = 0, dragging = false, start = null, pinch = null, movedAt = 0, settle = 0;

    function clamp() {
      var W = wrap.clientWidth, Hh = wrap.clientHeight, w = target.offsetWidth * s, h = target.offsetHeight * s;
      var mx = Math.max(0, (w - W) / 2), my = Math.max(0, (h - Hh) / 2);
      tx = Math.max(-mx, Math.min(mx, tx)); ty = Math.max(-my, Math.min(my, ty));
    }
    function apply(settled) {
      if (s < 1.01) { s = 1; tx = ty = 0; }
      clamp();
      target.style.transform = s === 1 ? '' : 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(' + s.toFixed(3) + ')';
      wrap.classList.toggle('zoomed', s > 1);
      clearTimeout(settle);
      if (settled) opts.onChange(s, true);
      else { opts.onChange(s, false); settle = setTimeout(function () { opts.onChange(s, true); }, 220); }
    }
    /* Scales by f, keeping the board point under (cx, cy) on the page where it is. */
    function zoomAt(f, cx, cy) {
      var r = wrap.getBoundingClientRect(), ox = cx - (r.left + r.width / 2), oy = cy - (r.top + r.height / 2);
      var px = (ox - tx) / s, py = (oy - ty) / s, ns = Math.max(1, Math.min(MAX, s * f));
      tx = ox - px * ns; ty = oy - py * ns; s = ns;
    }
    function two() { var k = Object.keys(pts); return [pts[k[0]], pts[k[1]]]; }

    wrap.addEventListener('pointerdown', function (e) {
      pts[e.pointerId] = { x: e.clientX, y: e.clientY }; count = Object.keys(pts).length;
      if (count === 1) { start = { x: e.clientX, y: e.clientY }; dragging = false; }
      if (count === 2) { var p = two(); pinch = { d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 }; movedAt = Date.now(); }
    });
    wrap.addEventListener('pointermove', function (e) {
      var p = pts[e.pointerId];
      if (!p) return;
      var dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (count >= 2 && pinch) {
        var q = two(), d = Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y), mx = (q[0].x + q[1].x) / 2, my = (q[0].y + q[1].y) / 2;
        if (pinch.d > 0) zoomAt(d / pinch.d, mx, my);
        tx += mx - pinch.x; ty += my - pinch.y;
        pinch = { d: d, x: mx, y: my }; movedAt = Date.now();
        apply(false);
      } else if (count === 1 && s > 1) {
        if (!dragging && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) dragging = true;
        if (dragging) { tx += dx; ty += dy; movedAt = Date.now(); apply(false); }
      }
    });
    function up(e) {
      if (!pts[e.pointerId]) return;
      delete pts[e.pointerId]; count = Object.keys(pts).length;
      if (count < 2) pinch = null;
      if (count === 0) { if (dragging) movedAt = Date.now(); dragging = false; }
    }
    wrap.addEventListener('pointerup', up);
    wrap.addEventListener('pointercancel', up);
    wrap.addEventListener('pointerleave', up);
    wrap.addEventListener('wheel', function (e) {
      e.preventDefault();
      zoomAt(Math.exp(-e.deltaY * 0.0016), e.clientX, e.clientY); apply(false);
    }, { passive: false });

    return {
      scale: function () { return s; },
      max: MAX,
      /* Zooms in (dir 1) or out (dir -1) one step about the middle of the frame. */
      step: function (dir) { var r = wrap.getBoundingClientRect(); zoomAt(dir > 0 ? 1.5 : 1 / 1.5, r.left + r.width / 2, r.top + r.height / 2); apply(true); },
      reset: function () { s = 1; tx = ty = 0; apply(true); },
      /* Call after the board changes size or shape, to keep it inside its frame. */
      refresh: function () { apply(true); },
      /* True just after a drag or pinch, so the tap that ends one is not read as a move. */
      justMoved: function () { return Date.now() - movedAt < 350; }
    };
  }

  root.Zoom = { attach: attach };
})(typeof self !== 'undefined' ? self : this);
