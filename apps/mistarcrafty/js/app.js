/* miStarCrafty interface: screens, lobby, and the glue between the rules (engine.js), the AI, the network,
   the ground (board.js) and the figures on it (view-hd.js or view-lowpoly.js). */
(function () {
  'use strict';

  var E = Engine, U = E.UNITS, F = E.FACTIONS;
  var SLOT = (/[?&]slot=(\w+)/.exec(location.search) || [])[1] || '1'; // lets two test tabs in one browser keep separate saves
  var SAVE_KEY = 'mistarcrafty.save.' + SLOT, PREF_KEY = 'mistarcrafty.prefs.1';
  var $ = function (s) { return document.querySelector(s); };
  var el = function (tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };

  /* ---------- piece art ---------- */
  var DESC = {
    worker: 'Worker. Steps 1 square. Mines the mineral spring it stands on. Cannot capture.',
    biter: 'Steps 1 square in any direction and captures there. Hatches two at a time.',
    leaper: 'Jumps like a chess knight, over pieces, rocks and cliffs.',
    ravager: 'Slides up to 3 squares in any direction.',
    sentinel: 'Steps 1 square in any direction. Has a crust.',
    lancer: 'Slides up to 3 squares diagonally. Has a crust.',
    paragon: 'Slides up to 4 squares in any direction. Has a crust.',
    gunner: 'Steps 1 square. Fires up to 3 squares in a straight line. The first piece or rock in the way blocks the shot.',
    mortar: 'Steps 1 square straight. Lobs shells 2 to 4 squares in a straight line, over pieces, rocks and cliffs. Cannot hit the square next to it.',
    titan: 'Steps 1 square. Fires up to 3 squares in all eight directions.',
    base: 'Base. New pieces appear beside it. It falls after 5 hits.'
  };
  function kindOf(type) { var r = U[type].role; return r === 'base' || r === 'worker' ? r : type; }

  function tokenSVG(type) { return Sprites.svg(type, { fit: true, face: 's', cls: 'tok' }); }
  var TECH_SVG = '<svg class="techicon" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 12 L84 32 V68 L50 88 L16 68 V32Z M50 34 V66 M34 50 H66"/></svg>';

  /* ---------- small helpers ---------- */
  function store(key, val) { try { if (val === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(val)); } catch (e) {} }
  function load(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } }

  /* The game used to live at apps/miskirmish/. Carry its saved game and settings over once, and retire the
     offline copy it left on this device, so the old address stops serving the old game. */
  (function () {
    try {
      ['save.' + SLOT, 'prefs.1'].forEach(function (k) {
        var old = localStorage.getItem('miskirmish.' + k);
        if (old === null) return;
        if (localStorage.getItem('mistarcrafty.' + k) === null) localStorage.setItem('mistarcrafty.' + k, old);
        localStorage.removeItem('miskirmish.' + k);
      });
    } catch (e) {}
    try {
      var oldScope = new URL('../miskirmish/', location.href).href;
      if (navigator.serviceWorker) navigator.serviceWorker.getRegistrations().then(function (regs) {
        regs.forEach(function (r) { if (r.scope === oldScope) r.unregister(); });
      }).catch(function () {});
      if (window.caches) caches.keys().then(function (keys) {
        keys.forEach(function (k) { if (/^miskirmish-/.test(k)) caches.delete(k); });
      }).catch(function () {});
    } catch (e) {}
  })();

  var prefs = load(PREF_KEY) || {};
  function pref(k, v) { if (v !== undefined) { prefs[k] = v; store(PREF_KEY, prefs); } return prefs[k]; }

  var SCREENS = ['home', 'setup', 'host', 'join', 'game'];
  function show(name) {
    SCREENS.forEach(function (s) { $('#s-' + s).hidden = s !== name; });
    if (name === 'home') refreshHome();
  }
  function sheet(name, open) { $('#sheet-' + name).hidden = !open; }

  /* ---------- pickers ---------- */
  var picks = { ai: pref('faction') || 'swarm', host: pref('faction') || 'swarm', join: pref('faction') || 'swarm' };
  function drawPicker(which, onPick) {
    var box = $('#pick-' + which);
    box.innerHTML = '';
    Object.keys(F).forEach(function (key) {
      var b = el('button', picks[which] === key ? 'on' : '', tokenSVG(F[key].base, 'you') + '<span><b>' + F[key].name + '</b><span>' + F[key].blurb + '</span></span>');
      b.type = 'button';
      b.setAttribute('aria-pressed', picks[which] === key);
      b.onclick = function () { picks[which] = key; pref('faction', key); drawPicker(which, onPick); if (onPick) onPick(key); };
      box.appendChild(b);
    });
  }
  function segValue(id) { var b = $('#' + id + ' .on'); return b ? b.dataset.v : null; }
  function wireSeg(id, prefKey, onChange, start) {
    var box = $('#' + id), saved = start || pref(prefKey);
    Array.prototype.forEach.call(box.children, function (b) {
      if (saved) b.classList.toggle('on', b.dataset.v === saved);
      b.type = 'button';
      b.onclick = function () {
        Array.prototype.forEach.call(box.children, function (c) { c.classList.toggle('on', c === b); });
        pref(prefKey, b.dataset.v);
        if (onChange) onChange(b.dataset.v);
      };
    });
  }

  /* ---------- map picker ---------- */
  var mapPick = { ai: E.map(pref('map')) ? pref('map') : 'random', host: E.map(pref('map')) ? pref('map') : 'random' };
  function drawMaps(which, onPick) {
    var box = $('#maps-' + which), cur = mapPick[which];
    var html = '<button type="button" data-v="random"' + (cur === 'random' ? ' class="on"' : '') + '><span class="thumb rnd">?</span><b>Random</b><small>any map</small></button>';
    E.MAPS.forEach(function (m) {
      html += '<button type="button" data-v="' + m.id + '"' + (cur === m.id ? ' class="on"' : '') + '>' + Board.thumb(m) + '<b>' + m.name + '</b><small>' + m.n + ' × ' + m.n + '</small></button>';
    });
    box.innerHTML = html;
    $('#mapnote-' + which).textContent = E.map(cur) ? E.map(cur).blurb : 'A map is drawn from the pool when the game starts.';
    box.onclick = function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      mapPick[which] = b.dataset.v; pref('map', b.dataset.v);
      drawMaps(which, onPick);
      if (onPick) onPick();
    };
  }
  function resolveMap(v) { return E.map(v) ? v : E.MAPS[Math.floor(Math.random() * E.MAPS.length)].id; }
  function mapLabel(v) { return E.map(v) ? E.map(v).name : 'Random'; }

  /* ---------- game state ---------- */
  var G = null;          // the running game
  var net = null, L = null; // network session and lobby
  var board = null, view = null, zoomer = null, hdOK = !!(window.ViewHD && ViewHD.supported());
  var REDUCED = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  function startGame(cfg) {
    G = {
      mode: cfg.mode, me: cfg.me, rot: 0, state: cfg.state, level: cfg.level || 'normal',
      sel: null, targets: [], build: null, inspect: null, note: '', busy: false,
      over: cfg.state.winner !== null, reveal: cfg.state.winner !== null, reason: null, lastAI: null, asked: false
    };
    zoomer.reset();
    buildBoard();
    var mine = F[G.state.players[G.me].faction], theirs = F[G.state.players[1 - G.me].faction];
    // each side's interface colour is its faction's accent
    $('#s-game').dataset.you = G.state.players[G.me].faction;
    $('#s-game').dataset.foe = G.state.players[1 - G.me].faction;
    $('#you-badge').innerHTML = tokenSVG(mine.base, 'you');
    $('#foe-badge').innerHTML = tokenSVG(theirs.base, 'foe');
    $('#you-faction').textContent = mine.name;
    $('#foe-faction').textContent = theirs.name + ' · ' + G.state.m.name + (G.state.fog ? ' · fog' : '');
    $('#foe-name').textContent = G.mode === 'ai' ? 'AI · ' + G.level : 'Friend';
    sheet('over', false); sheet('menu', false);
    show('game');
    render();
    save();
    if (!G.over && G.mode === 'ai' && G.state.turn !== G.me) aiTurn();
  }

  /* Which figures to draw: the player's choice, else animated 3D unless they asked their device for less motion. */
  function figsWanted() {
    var p = pref('figs');
    if (p !== 'hd' && p !== 'lowpoly') p = REDUCED ? 'lowpoly' : 'hd';
    return p === 'hd' && !hdOK ? 'lowpoly' : p;
  }
  function tearDown() {
    if (view) { view.destroy(); view = null; }
    if (board) { board.destroy(); board = null; }
  }
  /* Builds the ground (board.js) and the figures on it. The low-poly figures are always available; the
     animated ones need the 3D library, so they take over once it has loaded. */
  function buildBoard() {
    tearDown();
    // the player's own base starts nearest them; G.rot adds the quarter turns they have asked for
    var topDown = pref('view') === 'top', turns = ((G.me === 1 ? 2 : 0) + G.rot) & 3;
    var b = board = Board.create($('#board'), G.state.m, { turns: turns, top: topDown }, onCell), game = G;
    $('#board-area').classList.toggle('top', topDown);
    zoomer.refresh();
    function hd() {
      try { return ViewHD.create(b, game.me); }
      catch (e) { hdOK = false; var c = $('#gl'); if (c) c.remove(); return null; }
    }
    if (figsWanted() === 'hd' && ViewHD.ready()) view = hd();
    if (!view) view = ViewLowPoly.create(b, G.me);
    view.setSharp(zoomer.scale());
    if (figsWanted() === 'hd' && view.kind !== 'hd') ViewHD.load().then(function (ok) {
      if (!ok) { hdOK = false; return; }
      if (G !== game || board !== b || figsWanted() !== 'hd' || view.kind === 'hd') return;
      var v = hd();
      if (v) { view.destroy(); view = v; view.setSharp(zoomer.scale()); render(); }
    });
  }

  function canAct() {
    return G && !G.over && !G.busy && G.state.winner === null && G.state.turn === G.me && (G.mode !== 'net' || (L && L.linked));
  }

  function clearMarks() { G.sel = null; G.targets = []; G.build = null; G.inspect = null; G.note = ''; }

  /* ---------- rendering ---------- */
  function render() {
    if (!G) return;
    var s = G.state, me = G.me, fogged = s.fog && !G.reveal;
    var V = G.view = fogged ? E.fogView(s, me) : s;
    var vis = G.vis = fogged ? E.visible(s, me) : null;
    var i, u;

    var marks = [], n = s.m.n;
    var last = s.last;
    if (last && last.to) {
      var mineAct = last.p === me, targetMine = !mineAct && (last.kind === 'shot' || last.kind === 'strike');
      [last.from, last.to, last.to2].forEach(function (sq, k) {
        if (sq && (!vis || vis[sq[1] * n + sq[0]] || (k === 1 && targetMine))) marks.push({ x: sq[0], y: sq[1], k: 'last' });
      });
    }
    if (G.sel !== null) {
      u = E.unitById(V, G.sel);
      if (u) {
        marks.push({ x: u.x, y: u.y, k: 'sel' });
        G.targets.forEach(function (t) { marks.push({ x: t.x, y: t.y, k: t.atk ? 'atk' : 'move' }); });
      }
    }
    if (G.build && G.build !== 'tech') E.spawnSquares(s, me).forEach(function (q) { marks.push({ x: q[0], y: q[1], k: 'spawn' }); });
    if (G.inspect !== null) {
      u = E.unitById(V, G.inspect);
      if (u) {
        marks.push({ x: u.x, y: u.y, k: 'sel' });
        E.unitTargets(V, u).forEach(function (t) { marks.push({ x: t.x, y: t.y, k: t.atk ? 'tatk' : 'tmove' }); });
      }
    }
    board.setFog(vis);
    board.setMarks(marks);
    s.m.springs.forEach(function (sp, k) {
      board.label('s' + k, sp.x, sp.y, s.fields[k] > 0 ? s.fields[k] : '', 'cnt' + (vis && !vis[sp.y * n + sp.x] ? ' fogged' : ''), 0.36);
    });
    for (i = 0; i < 2; i++) { var bs = E.baseOf(s, i); board.label('b' + i, bs.x, bs.y, bs.hp, 'hpn', 0.44); }
    view.sync({ units: V.units, fields: s.fields, vis: vis, last: s.last });

    // heads-up display
    var myBase = E.baseOf(s, me), foeBase = E.baseOf(s, 1 - me);
    $('#you-hp').innerHTML = pips(myBase.hp); $('#foe-hp').innerHTML = pips(foeBase.hp);
    $('#you-bank').innerHTML = s.players[me].crystals + '<small>+' + E.income(s, me) + '</small>';
    $('#foe-bank').innerHTML = fogged ? '' : String(s.players[1 - me].crystals);
    $('#turn-no').textContent = 'Turn ' + Math.min(s.turnNo, s.m.turns);

    // nothing to move and nothing affordable: the turn passes by itself
    if (G.passFor !== s.turnNo && canAct()) {
      var acts = E.legalActions(s);
      if (acts.length === 1 && acts[0].t === 'p') {
        var game = G, turn = s.turnNo;
        G.passFor = turn; G.note = 'You have no move this turn.';
        setTimeout(function () { if (G === game && G.state.turnNo === turn && canAct()) commit({ t: 'p' }, true); }, 1200);
      }
    }

    drawBuildBar();
    drawTicker();
  }

  function pips(hp) { var out = ''; for (var i = 0; i < E.BASE_HP; i++) out += '<i' + (i < hp ? ' class="on"' : '') + '></i>'; return out; }

  function drawBuildBar() {
    var s = G.state, me = G.me, pl = s.players[me], f = F[pl.faction], act = canAct();
    var room = E.spawnSquares(s, me).length > 0, html = '';
    f.build.forEach(function (type) {
      var d = U[type], locked = d.role === 'power' && !pl.tech;
      var ok = act && room && E.canBuild(s, me, type);
      html += '<button type="button" data-u="' + type + '" class="' + (G.build === type ? 'on ' : '') + (ok ? '' : 'off') + '" aria-label="Build ' + d.name + ', ' + d.cost + ' mineral water">' +
        tokenSVG(type, 'you') + '<span class="nm">' + d.name.replace(/^(Baguet|Arch|Battle)(?=[a-z])/, '$1&shy;') + (d.pair ? ' ×2' : '') + '</span><span class="cost">' + (locked ? 'Locked' : d.cost) + '</span></button>';
    });
    var canTech = act && !pl.tech && pl.crystals >= E.TECH_COST;
    html += '<button type="button" data-u="tech" class="' + (G.build === 'tech' ? 'on ' : '') + (pl.tech ? 'done off' : (canTech ? '' : 'off')) + '">' + TECH_SVG +
      '<span class="nm">' + (pl.tech ? 'Researched' : 'Research') + '</span><span class="cost">' + (pl.tech ? 'Done' : E.TECH_COST) + '</span></button>';
    $('#buildbar').innerHTML = html;
  }

  function drawTicker() {
    var s = G.state, t = $('#tick-turn'), text, mine = false;
    if (G.over) text = 'Game over';
    else if (G.mode === 'net' && !(L && L.linked)) text = 'Friend disconnected. Waiting to reconnect';
    else if (s.turn === G.me) { text = 'Your move'; mine = true; }
    else text = G.mode === 'ai' ? 'AI is thinking' : 'Friend is thinking';
    t.textContent = text; t.classList.toggle('mine', mine);
    $('#tick-event').textContent = G.note || describe(s.last);
  }

  function describe(last) {
    if (!last) return 'Tap one of your pieces to move it, or build from the bar below.';
    var me = G.me, mine = last.p === me, vis = G.vis, st = G.state;
    var sees = function (sq) { return !vis || vis[sq[1] * st.m.n + sq[0]]; };
    var name = last.unit ? U[last.unit].name : '', dark = 'The enemy did something out of sight.';
    if (last.timeout) return 'Turn ' + st.m.turns + ' has passed.';
    if (last.kind === 'move') return mine ? 'Your ' + name + ' moved.' : (sees(last.to) || sees(last.from) ? 'Enemy ' + name + ' moved.' : dark);
    if (last.kind === 'build') {
      var n = name + (last.to2 ? ' ×2' : '');
      return mine ? 'You built ' + n + '.' : (sees(last.to) ? 'Enemy built ' + n + '.' : dark);
    }
    if (last.kind === 'tech') {
      var power = U[F[st.players[last.p].faction].build[3]].name;
      return mine ? 'Research done. You can now build the ' + power + '.' : (vis ? dark : 'Enemy research done. They can now build the ' + power + '.');
    }
    if (last.kind === 'pass') return mine ? 'You had no move.' : 'The enemy had no move.';
    var tgt = U[last.target].name, shot = last.kind === 'shot';
    var attacker = mine ? 'Your ' + name : (sees(last.from) ? 'Enemy ' + name : 'Something out of sight');
    var whose = mine ? 'an enemy ' : 'your ';
    if (last.result === 'base') {
      var hp = E.baseOf(st, 1 - last.p).hp;
      return attacker + ' hit ' + (mine ? 'the enemy base' : 'your base') + '. ' + (hp > 0 ? hp + ' health left.' : 'It has fallen.');
    }
    if (last.result === 'shield') return attacker + ' broke the crust of ' + whose + tgt + '.';
    return attacker + (shot ? ' shot ' : ' captured ') + whose + tgt + '.';
  }

  function fx(last) {
    if (!last || !last.to || (last.kind !== 'shot' && last.kind !== 'strike')) return;
    board.flash(last.to[0], last.to[1]);
    view.effect(last, G.vis);
  }

  /* ---------- input ---------- */
  /* Figures overlap the squares behind them, so a tap is read as the figure or the square that was meant. */
  function onBoardTap(e) {
    if (!G || !board || e.detail === 0) return;                         // keyboard goes through board.js
    if (zoomer.justMoved()) return;                                     // the end of a drag or pinch is not a move
    var hit = board.pick(e.clientX, e.clientY), ground = hit.x >= 0 ? [hit.x, hit.y] : null;
    var body = null, best = -1;
    (G.view || G.state).units.forEach(function (u) {                    // the figure under the finger, nearest first
      var p = board.spot(u.x, u.y), h = Sprites.height(u.type);
      if (Math.abs(hit.sx - p[0]) < 0.36 && hit.sy < p[1] + 0.2 && hit.sy > p[1] - h && p[2] > best) { best = p[2]; body = u; }
    });
    var marked = function (q) { return !!q && board.isMarked(q[0], q[1]); };
    if (body && marked([body.x, body.y])) onCell(body.x, body.y);       // a figure that can be struck
    else if (marked(ground)) onCell(ground[0], ground[1]);              // a marked square, even behind a figure
    else if (body) onCell(body.x, body.y);
    else if (ground) onCell(ground[0], ground[1]);
  }

  function onCell(x, y) {
    if (!G) return;
    var s = G.state, V = G.view || s, m = s.m, q = y * m.n + x, u = V.g[q], act = canAct();
    if (act && G.build && G.build !== 'tech') {
      var type = G.build;
      if (E.spawnSquares(s, G.me).some(function (q) { return q[0] === x && q[1] === y; })) { commit({ t: 'b', u: type, x: x, y: y }, true); return; }
      clearMarks();
    }
    if (act && G.sel !== null) {
      var hit = G.targets.some(function (t) { return t.x === x && t.y === y; });
      if (hit) { commit({ t: 'm', id: G.sel, x: x, y: y }, true); return; }
    }
    if (act && u && u.owner === G.me && u.hp === undefined) {
      var same = G.sel === u.id;
      clearMarks();
      if (!same) {
        G.sel = u.id; G.targets = E.unitTargets(s, u);
        G.note = U[u.type].name + '. ' + DESC[kindOf(u.type)];
      }
      render(); return;
    }
    var keep = G.inspect;
    clearMarks();
    if (u && keep !== u.id) {
      G.inspect = u.id;
      G.note = (u.owner === G.me ? 'Your ' : 'Enemy ') + U[u.type].name + '. ' + DESC[kindOf(u.type)] + (u.shield === false ? ' Its crust is broken.' : '');
    } else if (!u && m.F[q] >= 0) {
      var fi = m.F[q];
      G.note = s.fields[fi] > 0 ? 'Mineral spring. A worker here mines ' + m.springs[fi].v + ' mineral water a turn. ' + s.fields[fi] + ' left.' : 'This mineral spring has gone flat.';
    } else if (!u && m.rock[q]) G.note = 'Rock. Blocks movement and straight shots. Hopralisks jump it and Sewage Tanks lob over it.';
    else if (!u && m.H[q] === 2) G.note = 'High ground, reached only by a ramp. Guns up here fire 1 square further downhill and cannot be shot from below.';
    else if (!u && m.H[q] === 1) G.note = 'Ramp. The only way to walk between low and high ground.';
    render();
  }

  function onBuild(type) {
    if (!G) return;
    var s = G.state, pl = s.players[G.me];
    if (type === 'tech') {
      if (pl.tech) { clearMarks(); G.note = 'Research is done. Your power piece is unlocked.'; render(); return; }
      if (canAct() && G.build === 'tech' && pl.crystals >= E.TECH_COST) { commit({ t: 'r' }, true); return; }
      clearMarks();
      var power = U[F[pl.faction].build[3]].name;
      if (canAct() && pl.crystals >= E.TECH_COST) { G.build = 'tech'; G.note = 'Research unlocks the ' + power + ' and uses this turn. Tap Research again to confirm.'; }
      else G.note = (pl.crystals < E.TECH_COST ? 'You require more mineral water. ' : '') + 'Research costs ' + E.TECH_COST + ' mineral water and unlocks the ' + power + '.';
      render(); return;
    }
    var d = U[type], was = G.build === type;
    clearMarks();
    var head = d.name + ', ' + d.cost + ' mineral water. ' + DESC[kindOf(type)];
    if (was) { render(); return; }
    if (d.role === 'power' && !pl.tech) G.note = head + ' Locked until you research.';
    else if (!canAct()) G.note = head;
    else if (pl.crystals < d.cost) G.note = head + ' You require ' + (d.cost - pl.crystals) + ' more mineral water.';
    else if (!E.spawnSquares(s, G.me).length) G.note = head + ' No free square beside your base.';
    else { G.build = type; G.note = head + ' Tap a marked square beside your base.'; }
    render();
  }

  function commit(a, mine) {
    if (!E.isLegal(G.state, a)) { clearMarks(); render(); return; }
    if (G.mode === 'net' && mine && !net.send({ t: 'act', n: G.state.turnNo, a: a })) { render(); return; }
    clearMarks();
    E.apply(G.state, a);
    render();
    fx(G.state.last);
    save();
    if (G.state.winner !== null) { finish(G.state.last.timeout ? 'time' : 'base'); return; }
    if (G.mode === 'ai' && G.state.turn !== G.me) aiTurn();
  }

  /* ---------- AI ---------- */
  var worker = null, workerOK = typeof Worker !== 'undefined', pending = {}, seq = 0;
  function askAI(state, opts, cb) {
    if (workerOK && !worker) {
      try {
        worker = new Worker('js/ai-worker.js');
        worker.onmessage = function (e) { var p = pending[e.data.id]; delete pending[e.data.id]; if (p) p.cb(e.data.action); };
        worker.onerror = function () {
          workerOK = false; worker = null;
          var old = pending; pending = {};
          Object.keys(old).forEach(function (k) { old[k].cb(AI.choose(E.hydrate(old[k].state), old[k].opts)); });
        };
      } catch (e) { workerOK = false; worker = null; }
    }
    if (worker) {
      var id = ++seq; pending[id] = { cb: cb, state: state, opts: opts }; worker.postMessage({ id: id, state: state, opts: opts });
      setTimeout(function () {            // a worker that never answers must not hang the game
        var p = pending[id];
        if (!p) return;
        delete pending[id]; workerOK = false;
        try { worker.terminate(); } catch (e) {}
        worker = null;
        p.cb(AI.choose(E.hydrate(state), opts));
      }, 9000);
    }
    else setTimeout(function () { cb(AI.choose(E.hydrate(state), opts)); }, 30);
  }
  function aiTurn() {
    var game = G, t0 = Date.now();
    G.busy = true; drawTicker(); drawBuildBar();
    askAI(E.serialize(G.state), { level: G.level, avoid: G.lastAI }, function (a) {
      setTimeout(function () {
        if (G !== game || G.over) return;
        G.busy = false;
        if (!E.isLegal(G.state, a)) a = E.legalActions(G.state)[0];
        if (a.t === 'm') { var u = E.unitById(G.state, a.id); G.lastAI = { id: u.id, x: u.x, y: u.y }; } else G.lastAI = null;
        commit(a, false);
      }, Math.max(0, 600 - (Date.now() - t0)));
    });
  }

  /* ---------- end of game ---------- */
  function finish(reason, winner) {
    if (winner !== undefined) G.state.winner = winner;
    G.over = true; G.reveal = true; G.reason = reason; G.busy = false;
    clearMarks(); render(); save();
    var w = G.state.winner, won = w === G.me, draw = w === 'draw';
    $('#over-title').textContent = draw ? 'Draw' : (won ? 'Victory' : 'Defeat');
    $('#sheet-over .panel').className = 'panel over ' + (draw ? '' : (won ? 'win' : 'loss'));
    var why;
    var limit = G.state.m.turns;
    if (reason === 'time') why = draw ? 'Turn ' + limit + ' passed with both bases level.' : 'Turn ' + limit + ' passed. ' + (won ? 'Your base was healthier.' : 'Their base was healthier.');
    else if (reason === 'resign') why = won ? 'Your opponent resigned.' : 'You resigned.';
    else if (reason === 'left') why = 'Your opponent left the game.';
    else why = won ? 'You broke the enemy base on turn ' + G.state.turnNo + '.' : 'Your base fell on turn ' + G.state.turnNo + '.';
    $('#over-reason').textContent = why;
    var again = $('#over-again');
    again.disabled = false;
    again.textContent = G.mode === 'ai' ? 'Play again' : (L && L.role === 'host' ? 'Rematch' : 'Ask for a rematch');
    again.hidden = G.mode === 'net' && !(L && L.linked);
    var game = G;
    setTimeout(function () { if (G === game) sheet('over', true); }, 900);
  }

  /* ---------- saving ---------- */
  function blob() {
    if (!G || G.over) return null;
    var b = { mode: G.mode, me: G.me, level: G.level, state: E.serialize(G.state) };
    if (G.mode === 'net' && L) { b.role = L.role; b.code = L.code; }
    return b;
  }
  function save() { store(SAVE_KEY, blob()); }

  function refreshHome() {
    var b = load(SAVE_KEY), btn = $('#btn-resume');
    if (b && b.state && b.state.winner === null && (b.mode === 'ai' || b.code)) {
      btn.hidden = false;
      btn.textContent = b.mode === 'ai' ? 'Continue vs AI · turn ' + b.state.turnNo : 'Rejoin game ' + b.code;
    } else btn.hidden = true;
  }
  function resume(b) {
    b = b || load(SAVE_KEY);
    if (!b || !b.state) return false;
    try {
      var state = E.hydrate(b.state);
      if (b.mode === 'ai') { startGame({ mode: 'ai', me: b.me, level: b.level, state: state }); return true; }
      if (b.mode === 'net' && b.code) {
        closeNet();
        if (b.role === 'host') openHost(b.code, true); else openJoin(b.code, true);
        startGame({ mode: 'net', me: b.me, state: state });
        return true;
      }
    } catch (e) { store(SAVE_KEY, null); }
    return false;
  }

  /* ---------- vs AI setup ---------- */
  function startAI() {
    var mine = picks.ai, foe = segValue('pick-foe'), keys = Object.keys(F);
    if (!F[foe]) foe = keys[Math.floor(Math.random() * keys.length)];
    var state = E.newGame({ map: resolveMap(mapPick.ai), factions: [mine, foe], fog: $('#fog-ai').checked, first: Math.random() < 0.5 ? 0 : 1 });
    closeNet();
    startGame({ mode: 'ai', me: 0, level: segValue('pick-level') || 'normal', state: state });
  }

  /* ---------- online play ---------- */
  var ERR = {
    'no-lobby': 'No lobby with that code. Check it with your friend.',
    'code-taken': 'That lobby code is in use. Try again in a moment.',
    'offline': 'Cannot reach the lobby service. Check your connection.',
    'unsupported': 'Online play is not available here. Open the installed app or its web address in a browser.',
    'preview': 'Online play does not work inside this preview page. It needs the app on its own web address.',
    'full': 'That lobby already has two players.',
    'no-route': 'Found the lobby, but your two devices could not reach each other. Some networks block direct connections. Try again with both of you on the same Wi-Fi, or with one of you switching between Wi-Fi and mobile data.'
  };
  var FRAMED = (function () { try { return window.top !== window.self; } catch (e) { return true; } })();
  function errText(kind) { return FRAMED && (kind === 'unsupported' || kind === 'offline') ? ERR.preview : (ERR[kind] || ERR.offline); }
  function closeNet() { if (net) { net.close(); net = null; } L = null; }
  function setStatus(id, text, cls) { var e = $('#' + id); e.textContent = text; e.className = 'status' + (cls ? ' ' + cls : ''); }

  function openHost(code, resuming) {
    closeNet();
    L = { role: 'host', code: code || Net.makeCode(), linked: false, guest: null, fog: $('#fog-host').checked, tries: 0 };
    $('#host-code').textContent = L.code; $('#copy-code').disabled = $('#share-code').disabled = false;
    setStatus('host-status', 'Opening the lobby…');
    hostRefresh();
    var mine = L;
    net = Net.open('host', L.code, {
      onReady: function () { if (L !== mine) return; setStatus('host-status', 'Lobby open. Waiting for a friend to join…'); },
      onStage: function (s) {
        if (L !== mine || L.linked) return;
        if (s === 'knock') setStatus('host-status', 'A friend found your lobby and is connecting…');
        else if (s === 'knock-failed') setStatus('host-status', 'A friend found your lobby, but your two devices could not reach each other. Try with both of you on the same Wi-Fi, or with one of you switching between Wi-Fi and mobile data.', 'bad');
      },
      onConnect: function () {
        if (L !== mine) return;
        L.linked = true; sendLobby();
        if (G && G.mode === 'net') net.send({ t: 'state', state: E.serialize(G.state), reason: G.reason });
        hostRefresh(); if (G && G.mode === 'net') render();
      },
      onMessage: function (m) { if (L === mine) hostMsg(m); },
      onDisconnect: function () {
        if (L !== mine) return;
        L.linked = false; L.guest = null; hostRefresh();
        if (G && G.mode === 'net') render();
      },
      onError: function (kind) {
        if (L !== mine) return;
        if (kind === 'code-taken' && L.tries++ < 6) { // our own old registration may still be clearing
          var c = L.code, again = resuming;
          setTimeout(function () { if (L === mine) { if (again) openHost(c, true); else openHost(); } }, again ? 2500 : 300);
          return;
        }
        setStatus('host-status', errText(kind), 'bad');
        // no lobby exists, so there is no code to hand out
        if (kind !== 'offline' || FRAMED) { $('#host-code').textContent = '—'; $('#copy-code').disabled = $('#share-code').disabled = true; }
      }
    });
  }
  function sendLobby() { if (net && L) net.send({ t: 'lobby', faction: picks.host, fog: $('#fog-host').checked, map: mapPick.host }); }
  function hostRefresh() {
    if (!L || L.role !== 'host') return;
    var g = L.guest;
    if (L.linked) setStatus('host-status', g ? 'Friend joined as ' + F[g.faction].name + (g.ready ? ' and is ready.' : '. Waiting for them to tap Ready…') : 'Friend connected. Waiting for their faction…', 'ok');
    $('#start-host').disabled = !(L.linked && g && g.ready);
  }
  function hostMsg(m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'hello') { sendLobby(); if (G && G.mode === 'net') net.send({ t: 'state', state: E.serialize(G.state), reason: G.reason }); }
    else if (m.t === 'pick' && F[m.faction]) { L.guest = { faction: m.faction, ready: !!m.ready }; hostRefresh(); }
    else if (m.t === 'sync?') { if (G && G.mode === 'net') net.send({ t: 'state', state: E.serialize(G.state), reason: G.reason }); }
    else if (m.t === 'rematch?') { if (G && G.over) { $('#over-reason').textContent = 'Your friend wants a rematch.'; sheet('over', true); } }
    else gameMsg(m);
  }
  function hostStart() {
    var gf = L && L.guest ? L.guest.faction : (G && G.mode === 'net' ? G.state.players[1].faction : null);
    if (!L || !L.linked || !gf) return;
    var first = G && G.mode === 'net' && G.firstWas !== undefined ? 1 - G.firstWas : (Math.random() < 0.5 ? 0 : 1);
    var state = E.newGame({ map: resolveMap(mapPick.host), factions: [picks.host, gf], fog: $('#fog-host').checked, first: first });
    net.send({ t: 'start', state: E.serialize(state) });
    startGame({ mode: 'net', me: 0, state: state });
    G.firstWas = first;
  }

  function openJoin(code, resuming) {
    closeNet();
    L = { role: 'guest', code: code, linked: false, host: null, ready: false };
    $('#join-lobby').hidden = true;
    $('#join-btn').disabled = true;
    setStatus('join-status', 'Looking for lobby ' + code + '…');
    var mine = L;
    net = Net.open('guest', code, {
      onReady: function () {},
      onStage: function (s) {
        if (L !== mine || L.linked || (G && G.mode === 'net' && !$('#s-game').hidden)) return;
        if (s === 'service') setStatus('join-status', 'Looking for lobby ' + code + '…');
        else if (s === 'found') setStatus('join-status', 'Found lobby ' + code + '. Connecting to your friend…');
      },
      onConnect: function () {
        if (L !== mine) return;
        L.linked = true;
        net.send({ t: 'hello' });
        if (L.ready) net.send({ t: 'pick', faction: picks.join, ready: true });
        setStatus('join-status', 'Connected to lobby ' + code + '.', 'ok');
        $('#join-lobby').hidden = false;
        joinRefresh();
        if (G && G.mode === 'net') render();
      },
      onMessage: function (m) { if (L === mine) guestMsg(m); },
      onDisconnect: function () {
        if (L !== mine) return;
        L.linked = false;
        setStatus('join-status', 'Connection lost. Trying again…', 'bad');
        if (G && G.mode === 'net') render();
      },
      onError: function (kind) {
        if (L !== mine) return;
        if (G && G.mode === 'net' && !$('#s-game').hidden) return; // mid-game: keep retrying quietly
        setStatus('join-status', errText(kind), 'bad');
        if (kind !== 'offline') { closeNet(); $('#join-lobby').hidden = true; }
        $('#join-btn').disabled = false;
      }
    });
  }
  function joinRefresh() {
    if (!L || L.role !== 'guest') return;
    $('#join-hostf').textContent = L.host ? F[L.host.faction].name : '…';
    $('#join-fog').textContent = L.host && L.host.fog ? 'on' : 'off';
    $('#join-map').textContent = L.host ? mapLabel(L.host.map) : '…';
    var b = $('#join-ready');
    b.textContent = L.ready ? 'Ready. Waiting for the host to start…' : 'Ready';
    b.disabled = L.ready;
  }
  function guestMsg(m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'lobby' && F[m.faction]) { L.host = { faction: m.faction, fog: !!m.fog, map: m.map }; joinRefresh(); }
    else if (m.t === 'start' || m.t === 'state') {
      var state;
      try { state = E.hydrate(m.state); } catch (e) { return; }
      if (m.t === 'start' || !G || G.mode !== 'net' || $('#s-game').hidden || (G.over && state.winner === null)) { startGame({ mode: 'net', me: 1, state: state }); }
      else { G.state = state; G.busy = false; clearMarks(); render(); save(); }
      if (state.winner !== null && !G.reason) finish(m.reason === 'resign' ? 'resign' : (state.last && state.last.timeout ? 'time' : 'base'));
    }
    else gameMsg(m);
  }

  /* messages both sides understand once a game is running */
  function gameMsg(m) {
    if (!G || G.mode !== 'net') return;
    if (m.t === 'act') {
      if (G.over) return;
      if (m.n === G.state.turnNo && G.state.turn !== G.me && E.isLegal(G.state, m.a)) { commit(m.a, false); return; }
      // out of step: the host's copy of the game is the one that counts
      if (L.role === 'host') net.send({ t: 'state', state: E.serialize(G.state) }); else net.send({ t: 'sync?' });
    }
    else if (m.t === 'resign') { if (!G.over) finish('resign', G.me); }
    else if (m.t === 'bye') { if (!G.over) finish('left', G.me); else { $('#over-again').hidden = true; } }
  }

  /* ---------- rules sheet ---------- */
  function patternSVG(type) {
    var d = U[type], C = 4, marks = {}, out = '', i, k;
    function mark(x, y, key) { if (x < 0 || y < 0 || x > 8 || y > 8) return; (marks[x + ',' + y] = marks[x + ',' + y] || {})[key] = 1; }
    E.DIRS[d.move.dirs].forEach(function (dir) { for (k = 1; k <= d.move.max; k++) mark(C + dir[0] * k, C + dir[1] * k, d.melee ? 'mv' : 'st'); });
    if (d.ranged) E.DIRS[d.ranged.dirs].forEach(function (dir) { for (k = d.ranged.min; k <= d.ranged.max; k++) mark(C + dir[0] * k, C + dir[1] * k, 'fi'); });
    for (i = 1; i < 9; i++) out += '<path class="g" d="M' + i + ' 0V9M0 ' + i + 'H9"/>';
    out += '<rect class="me" x="4.2" y="4.2" width=".6" height=".6" rx=".1"/>';
    Object.keys(marks).forEach(function (key) {
      var p = key.split(','), x = +p[0] + 0.5, y = +p[1] + 0.5, m = marks[key];
      if (m.mv) out += '<circle class="mv" cx="' + x + '" cy="' + y + '" r=".27"/>';
      if (m.st) out += '<circle class="st" cx="' + x + '" cy="' + y + '" r=".3"/>';
      if (m.fi) out += '<path class="fi" d="M' + x + ' ' + (y - 0.2) + 'L' + (x + 0.2) + ' ' + y + 'L' + x + ' ' + (y + 0.2) + 'L' + (x - 0.2) + ' ' + y + 'Z"/>';
    });
    return '<svg class="pat" viewBox="0 0 9 9" role="img" aria-label="' + d.name + ' movement pattern">' + out + '</svg>';
  }
  function drawRules() {
    var html = '';
    Object.keys(F).forEach(function (key) {
      var f = F[key];
      html += '<div class="fac"><h4>' + f.name + '</h4><p>' + f.blurb + '</p>';
      f.build.forEach(function (type) {
        var d = U[type];
        html += '<div class="unit">' + tokenSVG(type, 'you') + '<div><b>' + d.name + '</b><span class="c">' + d.cost + (d.pair ? ' for two' : '') + '</span>' +
          '<p>' + DESC[kindOf(type)] + (d.role === 'power' ? ' Needs research.' : '') + '</p></div>' + patternSVG(type) + '</div>';
      });
      html += '</div>';
    });
    $('#rules-units').innerHTML = html;
    $('#rules-maps').innerHTML = E.MAPS.map(function (m) {
      return '<div class="maprow">' + Board.thumb(m) + '<div><b>' + m.name + '</b><span class="c">' + m.n + ' × ' + m.n + '</span><p>' + m.blurb + ' Ends after turn ' + m.turns + '.</p></div></div>';
    }).join('');
  }
  function drawRoster() {
    var html = '';
    Object.keys(F).forEach(function (key) {
      var f = F[key];
      html += '<div class="line"><b>' + f.name + '</b>' + [f.base].concat(f.build).map(function (t) { return tokenSVG(t, 'you'); }).join('') + '</div>';
    });
    $('#roster').innerHTML = html;
  }

  /* ---------- wiring ---------- */
  function leaveGame() {
    if (G && G.mode === 'net') { if (net) net.send({ t: 'bye' }); store(SAVE_KEY, null); var n = net; net = null; L = null; setTimeout(function () { if (n) n.close(); }, 300); }
    if (G && G.over) store(SAVE_KEY, null);
    G = null;
    tearDown();
    sheet('menu', false); sheet('over', false);
    show('home');
  }

  function boot(hot) {
    drawRoster(); drawRules();
    drawPicker('ai');
    drawMaps('ai');
    drawMaps('host', function () { sendLobby(); });
    drawPicker('host', function () { sendLobby(); });
    drawPicker('join', function () { if (L && L.role === 'guest') { L.ready = false; if (net) net.send({ t: 'pick', faction: picks.join, ready: false }); joinRefresh(); } });
    wireSeg('pick-foe', 'foe'); wireSeg('pick-level', 'level');
    $('#fog-ai').checked = !!pref('fog');
    $('#fog-ai').onchange = function () { pref('fog', this.checked); };
    $('#fog-host').checked = !!pref('fog');
    $('#fog-host').onchange = function () { pref('fog', this.checked); sendLobby(); };

    $('#go-setup').onclick = function () { show('setup'); };
    $('#go-host').onclick = function () { show('host'); openHost(); };
    $('#go-join').onclick = function () { $('#join-btn').disabled = false; $('#join-lobby').hidden = true; setStatus('join-status', ''); show('join'); };
    $('#go-rules').onclick = $('#menu-rules').onclick = function () { sheet('menu', false); sheet('rules', true); };
    $('#btn-resume').onclick = function () { if (!resume()) refreshHome(); };
    Array.prototype.forEach.call(document.querySelectorAll('[data-home]'), function (b) { b.onclick = function () { closeNet(); show('home'); }; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-close]'), function (b) { b.onclick = function () { b.closest('.sheet').hidden = true; }; });
    Array.prototype.forEach.call(document.querySelectorAll('.sheet'), function (sh) { sh.addEventListener('click', function (e) { if (e.target === sh && sh.id !== 'sheet-over') sh.hidden = true; }); });

    $('#start-ai').onclick = startAI;
    $('#start-host').onclick = hostStart;
    $('#copy-code').onclick = function () {
      var b = this;
      try { navigator.clipboard.writeText(L.code).then(function () { b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy code'; }, 1500); }, function () {}); } catch (e) {}
    };
    $('#share-code').onclick = function () {
      var url = location.origin + location.pathname + '?join=' + L.code, text = 'Join my miStarCrafty game. Lobby code: ' + L.code;
      var b = this, copied = function () { b.textContent = 'Invite copied'; setTimeout(function () { b.textContent = 'Share invite'; }, 1500); };
      try {
        if (navigator.share) navigator.share({ title: 'miStarCrafty', text: text, url: url }).catch(function () {});
        else navigator.clipboard.writeText(text + ' ' + url).then(copied, function () {});
      } catch (e) {}
    };
    $('#join-code').addEventListener('input', function () { this.value = Net.cleanCode(this.value); });
    $('#join-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var code = Net.cleanCode($('#join-code').value);
      if (code.length < 5) { setStatus('join-status', 'The code has 5 characters.', 'bad'); return; }
      openJoin(code);
    });
    $('#join-ready').onclick = function () { if (!L || !net) return; L.ready = true; net.send({ t: 'pick', faction: picks.join, ready: true }); joinRefresh(); };

    $('#board').addEventListener('click', onBoardTap);
    $('#buildbar').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) onBuild(b.dataset.u); });
    // looking around: zoom and pan inside the board's frame, and quarter turns of the map
    zoomer = Zoom.attach($('#board-wrap'), $('#board'), { max: 3, onChange: function (scale, settled) {
      $('#zoom-out').disabled = scale <= 1; $('#zoom-in').disabled = scale >= 2.99;
      if (settled && view) view.setSharp(scale);
    } });
    $('#zoom-in').onclick = function () { zoomer.step(1); };
    $('#zoom-out').onclick = function () { zoomer.step(-1); };
    $('#turn-map').onclick = function () { if (G) { G.rot = (G.rot + 1) & 3; buildBoard(); render(); } };
    wireSeg('pick-view', 'view', function () { if (G) { buildBoard(); render(); } }, pref('view') === 'top' ? 'top' : 'iso');

    // settings: which figures to draw
    wireSeg('pick-figs', 'figs', function () { if (G) { buildBoard(); render(); } }, figsWanted());
    if (!hdOK) { $('#pick-figs [data-v=hd]').disabled = true; $('#figs-note').textContent = 'This device cannot draw the animated figures, so the low-poly ones are used.'; }
    $('#go-settings').onclick = $('#menu-settings').onclick = function () { sheet('menu', false); sheet('settings', true); };
    $('#btn-menu').onclick = function () { $('#menu-resign').hidden = !G || G.over || (G.mode === 'net' && !(L && L.linked)); sheet('menu', true); };
    $('#menu-home').onclick = leaveGame;
    $('#menu-resign').onclick = function () {
      sheet('menu', false);
      if (!G || G.over) return;
      if (G.mode === 'net' && net) net.send({ t: 'resign' });
      finish('resign', 1 - G.me);
    };
    $('#over-home').onclick = leaveGame;
    $('#over-board').onclick = function () { sheet('over', false); };
    $('#over-again').onclick = function () {
      if (!G) return;
      if (G.mode === 'ai') {
        var s = G.state, state = E.newGame({ map: s.map, factions: [s.players[0].faction, s.players[1].faction], fog: s.fog, first: Math.random() < 0.5 ? 0 : 1 });
        startGame({ mode: 'ai', me: 0, level: G.level, state: state });
      } else if (L && L.role === 'host') hostStart();
      else if (net) { net.send({ t: 'rematch?' }); this.textContent = 'Asked. Waiting for the host…'; this.disabled = true; }
    };

    // install prompt, where the browser offers one
    var installEvt = null;
    window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvt = e; $('#btn-install').hidden = false; });
    $('#btn-install').onclick = function () { if (installEvt) { installEvt.prompt(); installEvt = null; this.hidden = true; } };
    if ('serviceWorker' in navigator) { try { navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function () {}); } catch (e) {} }

    // keep the game across an artifact republish
    try { if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(function () { return { save: blob() }; }); } catch (e) {}

    var join = /[?&]join=([A-Za-z0-9]{5})\b/.exec(location.search);
    if (hot && hot.save && hot.save.mode === 'ai' && resume(hot.save)) return;
    if (join) { show('join'); $('#join-code').value = Net.cleanCode(join[1]); openJoin(Net.cleanCode(join[1])); return; }
    show('home');
  }

  // for debugging from the console
  window.miStarCrafty = { state: function () { return G ? E.serialize(G.state) : null; }, me: function () { return G ? G.me : null; }, view: function () { return view; }, board: function () { return board; },
    marks: function () { return G ? G.targets.map(function (t) { return { x: t.x, y: t.y, k: t.atk ? 'atk' : 'move' }; }) : []; } };

  var hot = window.claude && window.claude.hot;
  if (hot && hot.ready) hot.ready(boot); else boot((hot && hot.data) || {});
})();
