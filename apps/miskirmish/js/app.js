/* miStarCrafty interface: screens, board, lobby, and the glue between engine, AI and network. */
(function () {
  'use strict';

  var E = Engine, N = E.N, U = E.UNITS, F = E.FACTIONS;
  var SLOT = (/[?&]slot=(\w+)/.exec(location.search) || [])[1] || '1'; // lets two test tabs in one browser keep separate saves
  var SAVE_KEY = 'miskirmish.save.' + SLOT, PREF_KEY = 'miskirmish.prefs.1';
  var $ = function (s) { return document.querySelector(s); };
  var el = function (tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };

  /* ---------- piece art ---------- */
  var DESC = {
    worker: 'Worker. Steps 1 square. Mines the mineral spring it stands on. Cannot capture.',
    biter: 'Steps 1 square in any direction and captures there. Hatches two at a time.',
    leaper: 'Jumps like a chess knight, over anything in the way.',
    ravager: 'Slides up to 3 squares in any direction.',
    sentinel: 'Steps 1 square in any direction. Has a crust.',
    lancer: 'Slides up to 3 squares diagonally. Has a crust.',
    paragon: 'Slides up to 4 squares in any direction. Has a crust.',
    gunner: 'Steps 1 square. Fires up to 3 squares in a straight line. The first piece in the way blocks the shot.',
    mortar: 'Steps 1 square straight. Lobs shells 2 to 4 squares in a straight line, over other pieces. Cannot hit the square next to it.',
    titan: 'Steps 1 square. Fires up to 3 squares in all eight directions.',
    base: 'Base. New pieces appear beside it. It falls after 5 hits.'
  };
  function kindOf(type) { var r = U[type].role; return r === 'base' || r === 'worker' ? r : type; }

  function tokenSVG(type) { return Sprites.svg(type, { fit: true, face: 's', cls: 'tok' }); }
  var TECH_SVG = '<svg class="techicon" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 12 L84 32 V68 L50 88 L16 68 V32Z M50 34 V66 M34 50 H66"/></svg>';

  /* ---------- small helpers ---------- */
  function store(key, val) { try { if (val === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(val)); } catch (e) {} }
  function load(key) { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return null; } }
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
  function wireSeg(id, prefKey) {
    var box = $('#' + id), saved = pref(prefKey);
    Array.prototype.forEach.call(box.children, function (b) {
      if (saved) b.classList.toggle('on', b.dataset.v === saved);
      b.type = 'button';
      b.onclick = function () {
        Array.prototype.forEach.call(box.children, function (c) { c.classList.toggle('on', c === b); });
        pref(prefKey, b.dataset.v);
      };
    });
  }

  /* ---------- game state ---------- */
  var G = null;          // the running game
  var net = null, L = null; // network session and lobby
  var cells = [], fieldEls = [], pieceEls = {};

  function startGame(cfg) {
    G = {
      mode: cfg.mode, me: cfg.me, flip: cfg.me === 1, state: cfg.state, level: cfg.level || 'normal',
      sel: null, targets: [], build: null, inspect: null, note: '', busy: false,
      over: cfg.state.winner !== null, reveal: cfg.state.winner !== null, reason: null, lastAI: null, asked: false,
      flat: !!pref('flat')
    };
    buildBoard();
    var mine = F[G.state.players[G.me].faction], theirs = F[G.state.players[1 - G.me].faction];
    // each side's interface colour is its faction's accent
    $('#s-game').dataset.you = G.state.players[G.me].faction;
    $('#s-game').dataset.foe = G.state.players[1 - G.me].faction;
    $('#you-badge').innerHTML = tokenSVG(mine.base, 'you');
    $('#foe-badge').innerHTML = tokenSVG(theirs.base, 'foe');
    $('#you-faction').textContent = mine.name;
    $('#foe-faction').textContent = theirs.name + (G.state.fog ? ' · fog' : '');
    $('#foe-name').textContent = G.mode === 'ai' ? 'AI · ' + G.level : 'Friend';
    sheet('over', false); sheet('menu', false);
    show('game');
    render();
    save();
    if (!G.over && G.mode === 'ai' && G.state.turn !== G.me) aiTurn();
  }

  function viewXY(x, y) { return G.flip ? [N - 1 - x, N - 1 - y] : [x, y]; }

  /* Where a square sits on screen, in squares from the board's middle: [right, down, nearness].
     Tilted, the board is a diamond leaned back Sprites.TILT degrees; flat, it is a plain grid.
     The same angle is written into css/app.css (.board.iso) and the slab in index.html. */
  var ISO = { W: 9 * Math.SQRT2, TOP: 0.9, HALF: 4.5 * Math.SQRT2 * Sprites.COS };
  function spot(x, y) {
    var v = viewXY(x, y), px = v[0] - 4, py = v[1] - 4;
    if (G.flat) return [px, py, v[1]];
    return [(px - py) * Math.SQRT1_2, (px + py) * Math.SQRT1_2 * Sprites.COS, px + py + 8];
  }
  function place(el, x, y, dx, dy, z) {
    var s = spot(x, y);
    el.style.left = 'calc(var(--ox) + var(--u) * ' + (s[0] + (dx || 0)).toFixed(4) + ')';
    el.style.top = 'calc(var(--oy) + var(--u) * ' + (s[1] + (dy || 0)).toFixed(4) + ')';
    el.style.zIndex = z !== undefined ? z : Math.round(s[2] * 10) + 10;
  }
  /* The board's size and middle on the page right now, in pixels. */
  function geom() {
    var r = $('#board').getBoundingClientRect(), u;
    if (G.flat) { u = r.width / 9; return { r: r, u: u, ox: r.left + 4.5 * u, oy: r.top + 4.5 * u }; }
    u = r.width / ISO.W;
    return { r: r, u: u, ox: r.left + r.width / 2, oy: r.top + (ISO.TOP + ISO.HALF) * u };
  }

  function buildBoard() {
    var box = $('#cells');
    $('#board').classList.toggle('iso', !G.flat);
    box.innerHTML = ''; $('#pieces').innerHTML = ''; $('#fx').innerHTML = '';
    cells = []; fieldEls = []; pieceEls = {};
    for (var vi = 0; vi < N * N; vi++) {
      var vx = vi % N, vy = (vi / N) | 0, t = viewXY(vx, vy);
      var c = el('button', 'cell' + ((vx + vy) % 2 ? ' alt' : ''));
      c.type = 'button'; c.dataset.x = t[0]; c.dataset.y = t[1];
      c.setAttribute('aria-label', 'Square ' + 'abcdefghi'[t[0]] + (N - t[1]));
      box.appendChild(c);
      cells[t[1] * N + t[0]] = c;
    }
    // crystal fields stand on the board like pieces; their counts float above everything
    E.CRYSTALS.forEach(function (cr, i) {
      var f = el('div', 'piece field'), lab = el('i', 'cnt');
      place(f, cr.x, cr.y, 0, 0, Math.round(spot(cr.x, cr.y)[2] * 10) + 9);
      if (G.flat) place(lab, cr.x, cr.y, 0.32, 0.34, 990); else place(lab, cr.x, cr.y, 0, 0.36, 990);
      $('#pieces').appendChild(f); $('#pieces').appendChild(lab);
      fieldEls[i] = { el: f, lab: lab, kind: '' };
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

    for (i = 0; i < N * N; i++) {
      var c = cells[i];
      c.classList.toggle('fog', !!vis && !vis[i]);
      c.classList.remove('sel', 'move', 'atk', 'spawn', 'tmove', 'tatk', 'last');
    }
    var last = s.last;
    if (last && last.to) {
      var mineAct = last.p === me, targetMine = !mineAct && (last.kind === 'shot' || last.kind === 'strike');
      [last.from, last.to, last.to2].forEach(function (sq, k) {
        if (!sq) return;
        var idx = sq[1] * N + sq[0];
        if (!vis || vis[idx] || (k === 1 && targetMine)) cells[idx].classList.add('last');
      });
    }
    if (G.sel !== null) {
      u = E.unitById(V, G.sel);
      if (u) {
        cells[u.y * N + u.x].classList.add('sel');
        G.targets.forEach(function (t) { cells[t.y * N + t.x].classList.add(t.atk ? 'atk' : 'move'); });
      }
    }
    if (G.build && G.build !== 'tech') E.spawnSquares(s, me).forEach(function (q) { cells[q[1] * N + q[0]].classList.add('spawn'); });
    if (G.inspect !== null) {
      u = E.unitById(V, G.inspect);
      if (u) {
        cells[u.y * N + u.x].classList.add('sel');
        E.unitTargets(V, u).forEach(function (t) { cells[t.y * N + t.x].classList.add(t.atk ? 'tatk' : 'tmove'); });
      }
    }

    for (i = 0; i < fieldEls.length; i++) {
      var fe = fieldEls[i], cr = E.CRYSTALS[i], kind = s.fields[i] <= 0 ? 'dry' : (cr.v > 1 ? 'field2' : 'field1');
      if (fe.kind !== kind) { fe.kind = kind; fe.el.innerHTML = Sprites.svg(kind); }
      var hidden = !!vis && !vis[cr.y * N + cr.x];
      fe.el.classList.toggle('fogged', hidden); fe.lab.classList.toggle('fogged', hidden);
      fe.lab.textContent = s.fields[i] > 0 ? s.fields[i] : '';
    }

    // pieces: create, move, or fade out by id
    var seen = {};
    V.units.forEach(function (unit) {
      seen[unit.id] = 1;
      var p = pieceEls[unit.id], mine = unit.owner === me;
      if (!p) {
        p = el('div', 'piece new' + (unit.hp !== undefined ? ' base' : ''), Sprites.svg(unit.type, { face: mine ? 'n' : 's', team: mine ? 'you' : 'foe' }) + (unit.hp !== undefined ? '<span class="hpn"></span>' : ''));
        pieceEls[unit.id] = p;
        $('#pieces').appendChild(p);
        requestAnimationFrame(function () { requestAnimationFrame(function () { p.classList.remove('new'); }); });
      }
      place(p, unit.x, unit.y);
      p.classList.toggle('sh-up', unit.shield === true);
      p.classList.toggle('sh-down', unit.shield === false);
      if (unit.hp !== undefined) p.lastChild.textContent = unit.hp;
    });
    Object.keys(pieceEls).forEach(function (id) {
      if (seen[id]) return;
      var p = pieceEls[id]; delete pieceEls[id];
      p.classList.add('gone');
      setTimeout(function () { p.remove(); }, 230);
    });

    // heads-up display
    var myBase = E.baseOf(s, me), foeBase = E.baseOf(s, 1 - me);
    $('#you-hp').innerHTML = pips(myBase.hp); $('#foe-hp').innerHTML = pips(foeBase.hp);
    $('#you-bank').innerHTML = s.players[me].crystals + '<small>+' + E.income(s, me) + '</small>';
    $('#foe-bank').innerHTML = fogged ? '' : String(s.players[1 - me].crystals);
    $('#turn-no').textContent = 'Turn ' + Math.min(s.turnNo, E.TURN_LIMIT);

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
    var sees = function (sq) { return !vis || vis[sq[1] * N + sq[0]]; };
    var name = last.unit ? U[last.unit].name : '', dark = 'The enemy did something out of sight.';
    if (last.timeout) return 'Turn ' + E.TURN_LIMIT + ' has passed.';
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
    var vis = G.vis, mine = last.p === G.me;
    var ti = last.to[1] * N + last.to[0], fi = last.from[1] * N + last.from[0];
    var c = cells[ti];
    c.classList.remove('hit'); void c.offsetWidth; c.classList.add('hit');
    if (last.kind === 'shot' && (!vis || vis[fi] || mine)) {
      var g = geom(), a = spot(last.from[0], last.from[1]), b = spot(last.to[0], last.to[1]), lift = G.flat ? 0.15 : 0.4;
      var svg = $('#fx'), line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      svg.setAttribute('viewBox', '0 0 ' + g.r.width + ' ' + g.r.height);
      line.setAttribute('x1', g.ox - g.r.left + a[0] * g.u); line.setAttribute('y1', g.oy - g.r.top + (a[1] - lift) * g.u);
      line.setAttribute('x2', g.ox - g.r.left + b[0] * g.u); line.setAttribute('y2', g.oy - g.r.top + (b[1] - lift) * g.u);
      svg.appendChild(line);
      setTimeout(function () { line.remove(); }, 500);
    }
  }

  /* ---------- input ---------- */
  function onBoardTap(e) {
    if (!G) return;
    var cell = e.target.closest ? e.target.closest('.cell') : null;
    if (e.detail === 0 && cell) { onCell(+cell.dataset.x, +cell.dataset.y); return; } // keyboard
    var g = geom(), sx = (e.clientX - g.ox) / g.u, sy = (e.clientY - g.oy) / g.u, vx, vy;
    if (G.flat) { vx = Math.floor(sx + 4.5); vy = Math.floor(sy + 4.5); }
    else {
      var a = sx * Math.SQRT2, b = sy * Math.SQRT2 / Sprites.COS;
      vx = Math.floor((a + b) / 2 + 4.5); vy = Math.floor((b - a) / 2 + 4.5);
    }
    var ground = vx >= 0 && vy >= 0 && vx < N && vy < N ? viewXY(vx, vy) : null;
    // the figure under the finger, nearest the camera first
    var body = null, best = -1;
    (G.view || G.state).units.forEach(function (u) {
      var p = spot(u.x, u.y), h = Sprites.height(u.type);
      if (Math.abs(sx - p[0]) < 0.36 && sy < p[1] + 0.2 && sy > p[1] - h && p[2] > best) { best = p[2]; body = u; }
    });
    var marked = function (q) { var c = q && cells[q[1] * N + q[0]]; return !!c && /(^| )(move|atk|spawn)( |$)/.test(c.className); };
    if (body && marked([body.x, body.y])) onCell(body.x, body.y);       // a figure that can be struck
    else if (marked(ground)) onCell(ground[0], ground[1]);              // a marked square, even behind a figure
    else if (body) onCell(body.x, body.y);
    else if (ground) onCell(ground[0], ground[1]);
  }

  function onCell(x, y) {
    if (!G) return;
    var s = G.state, V = G.view || s, u = V.g[y * N + x], act = canAct();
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
    } else if (!u && E.FIELD[y * N + x] >= 0) {
      var fi = E.FIELD[y * N + x], cr = E.CRYSTALS[fi];
      G.note = s.fields[fi] > 0 ? 'Mineral spring. A worker here mines ' + cr.v + ' mineral water a turn. ' + s.fields[fi] + ' left.' : 'This mineral spring has gone flat.';
    }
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
    if (worker) { var id = ++seq; pending[id] = { cb: cb, state: state, opts: opts }; worker.postMessage({ id: id, state: state, opts: opts }); }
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
    if (reason === 'time') why = draw ? 'Turn ' + E.TURN_LIMIT + ' passed with both bases level.' : 'Turn ' + E.TURN_LIMIT + ' passed. ' + (won ? 'Your base was healthier.' : 'Their base was healthier.');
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
    var state = E.newGame({ factions: [mine, foe], fog: $('#fog-ai').checked, first: Math.random() < 0.5 ? 0 : 1 });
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
    'full': 'That lobby already has two players.'
  };
  var FRAMED = (function () { try { return window.top !== window.self; } catch (e) { return true; } })();
  function errText(kind) { return FRAMED && kind !== 'no-lobby' && kind !== 'full' ? ERR.preview : (ERR[kind] || ERR.offline); }
  function closeNet() { if (net) { net.close(); net = null; } L = null; }
  function setStatus(id, text, cls) { var e = $('#' + id); e.textContent = text; e.className = 'status' + (cls ? ' ' + cls : ''); }

  function openHost(code, resuming) {
    closeNet();
    L = { role: 'host', code: code || Net.makeCode(), linked: false, guest: null, fog: $('#fog-host').checked, tries: 0 };
    $('#host-code').textContent = L.code;
    setStatus('host-status', 'Opening the lobby…');
    hostRefresh();
    var mine = L;
    net = Net.open('host', L.code, {
      onReady: function () { if (L !== mine) return; setStatus('host-status', 'Lobby open. Waiting for a friend to join…'); },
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
      }
    });
  }
  function sendLobby() { if (net && L) net.send({ t: 'lobby', faction: picks.host, fog: $('#fog-host').checked }); }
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
    var state = E.newGame({ factions: [picks.host, gf], fog: $('#fog-host').checked, first: first });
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
    var b = $('#join-ready');
    b.textContent = L.ready ? 'Ready. Waiting for the host to start…' : 'Ready';
    b.disabled = L.ready;
  }
  function guestMsg(m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'lobby' && F[m.faction]) { L.host = { faction: m.faction, fog: !!m.fog }; joinRefresh(); }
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
    sheet('menu', false); sheet('over', false);
    show('home');
  }

  function boot(hot) {
    drawRoster(); drawRules();
    drawPicker('ai');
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
    $('#menu-flat').onclick = function () {
      pref('flat', !pref('flat'));
      if (G) { G.flat = !!pref('flat'); buildBoard(); render(); }
      sheet('menu', false);
    };
    $('#btn-menu').onclick = function () { $('#menu-flat').textContent = pref('flat') ? 'Switch to tilted board' : 'Switch to flat board'; $('#menu-resign').hidden = !G || G.over || (G.mode === 'net' && !(L && L.linked)); sheet('menu', true); };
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
        var s = G.state, state = E.newGame({ factions: [s.players[0].faction, s.players[1].faction], fog: s.fog, first: Math.random() < 0.5 ? 0 : 1 });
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

  window.miSkirmish = { state: function () { return G ? E.serialize(G.state) : null; }, me: function () { return G ? G.me : null; } }; // for debugging from the console

  var hot = window.claude && window.claude.hot;
  if (hot && hot.ready) hot.ready(boot); else boot((hot && hot.data) || {});
})();
