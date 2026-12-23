/* miStarCrafty networking: one host, one guest, joined by a lobby code.
   The two phones talk peer to peer over WebRTC (PeerJS); a public PeerJS broker only introduces them.
   A second transport over BroadcastChannel links two tabs of one browser, for testing: open the app
   with ?net=local in both tabs. */
(function (root) {
  'use strict';

  var PREFIX = 'mistarcrafty-2-';   // the number changes whenever the rules do, so old copies cannot join new games
  var ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no I, L, O, 0, 1
  var PING_MS = 4000, DEAD_MS = 13000;
  var LINK_MS = 22000;   // how long two devices get to reach each other before the attempt is called off

  function makeCode() {
    var out = '', buf = new Uint8Array(5);
    (root.crypto || root.msCrypto).getRandomValues(buf);
    for (var i = 0; i < 5; i++) out += ALPHA[buf[i] % ALPHA.length];
    return out;
  }
  function cleanCode(v) { return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); }
  function useLocal() { return /[?&]net=local\b/.test(root.location.search); }

  /* A guest keeps one id for the session, so the host can tell a returning friend from a third player. */
  var CID = (function () {
    var v = null;
    try { v = root.sessionStorage.getItem('mistarcrafty.cid'); } catch (e) {}
    if (!v) { v = makeCode() + makeCode(); try { root.sessionStorage.setItem('mistarcrafty.cid', v); } catch (e) {} }
    return v;
  })();

  /* open(role, code, h) -> { send(msg), close(), retry() }
     h.onReady()        host only: the lobby is registered and can be joined
     h.onConnect()      the other player is linked
     h.onMessage(msg)
     h.onDisconnect()   the link dropped (the guest retries by itself)
     h.onError(kind)    'no-lobby' | 'code-taken' | 'offline' | 'unsupported' | 'full' | 'no-route'
     h.onStage(stage)   optional progress before a link exists. Guest: 'service' (reached the lobby service),
                        'found' (the host answered; the two devices are now trying to reach each other).
                        Host: 'knock' (someone is connecting), 'knock-failed' (they could not get through).

     Finding a lobby and linking to it are separate steps. The broker only passes notes between the two
     devices; the link itself is direct, and some networks (many mobile carriers, guest Wi-Fi, offices)
     do not allow that. 'no-route' and 'knock-failed' are that case. */
  function open(role, code, h) {
    if (useLocal()) return openLocal(role, code, h);
    var inner = null, closed = false;
    loadPeer(function (ok) {
      if (closed) return;
      if (ok) inner = openPeer(role, code, h); else h.onError('unsupported');
    });
    return {
      send: function (m) { return inner ? inner.send(m) : false; },
      retry: function () { if (inner) inner.retry(); },
      close: function () { closed = true; if (inner) inner.close(); }
    };
  }

  /* The PeerJS library is only fetched when someone hosts or joins. */
  function loadPeer(cb) {
    if (root.Peer) { setTimeout(function () { cb(true); }, 0); return; }
    var s = root.document.createElement('script');
    s.src = 'vendor/peerjs.min.js';
    s.onload = function () { cb(!!root.Peer); };
    s.onerror = function () { cb(false); };
    root.document.head.appendChild(s);
  }

  /* How to reach the broker and how the two devices may link.
     ?broker=host:port points the game at a PeerJS broker of your own (for testing: `npx peerjs --port 9000`). */
  function peerOptions() {
    var o = { debug: 0, config: { iceServers: [
      { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
      // PeerJS's own free relay, for networks that block direct links; it comes with no promises
      { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }
    ] } };
    // ?ice=relay allows only relayed links: a way to check whether the relay works from a given network
    if (/[?&]ice=relay\b/.test(root.location.search)) o.config.iceTransportPolicy = 'relay';
    var m = /[?&]broker=([\w.-]+):(\d+)/.exec(root.location.search);
    if (m) { o.host = m[1]; o.port = +m[2]; o.path = '/'; o.secure = false; }
    return o;
  }

  function openPeer(role, code, h) {
    if (!root.Peer || !root.RTCPeerConnection) { setTimeout(function () { h.onError('unsupported'); }, 0); return dummy(); }
    var id = PREFIX + code, closed = false, conn = null, linked = false, everLinked = false, giveUp = false, lastSeen = 0, timers = [], guestCid = null;
    var peer;
    try { peer = role === 'host' ? new root.Peer(id, peerOptions()) : new root.Peer(peerOptions()); }
    catch (e) { setTimeout(function () { h.onError('unsupported'); }, 0); return dummy(); }

    function later(fn, ms) { var t = setTimeout(fn, ms); timers.push(t); return t; }
    function stage(s) { if (!closed && h.onStage) h.onStage(s); }

    /* Watches one connection attempt until it links or fails, and reports which. */
    function watch(c) {
      var done = false, pc = c.peerConnection;
      function fail() {
        if (done || closed || c.open) return;
        done = true;
        if (role === 'host') { if (conn === c) { conn = null; try { c.close(); } catch (e) {} } stage('knock-failed'); }
        else if (!everLinked) { giveUp = true; drop(c); h.onError('no-route'); }
        else drop(c);
      }
      if (pc && pc.addEventListener) {
        pc.addEventListener('signalingstatechange', function () { if (role === 'guest' && pc.signalingState === 'stable' && pc.remoteDescription && !c.open) stage('found'); });
        pc.addEventListener('iceconnectionstatechange', function () { if (pc.iceConnectionState === 'failed') fail(); });
      }
      later(fail, LINK_MS);
    }

    function wire(c) {
      conn = c;
      c.on('open', function () {
        if (closed || conn !== c) return;
        linked = everLinked = true; lastSeen = Date.now(); h.onConnect();
      });
      c.on('data', function (d) {
        if (conn !== c) return;
        lastSeen = Date.now();
        if (d && d.t === 'ping') return;
        if (d && d.t === 'full') { h.onError('full'); return; }
        h.onMessage(d);
      });
      c.on('close', function () { drop(c); });
      c.on('error', function () { drop(c); });
    }
    function drop(c) {
      if (conn !== c) return;
      conn = null;
      try { c.close(); } catch (e) {}
      if (linked) { linked = false; if (!closed) h.onDisconnect(); }
      if (!closed && !giveUp && role === 'guest') later(dial, 2500);
    }
    function dial() {
      if (closed || conn) return;
      if (peer.disconnected && !peer.destroyed) { try { peer.reconnect(); } catch (e) {} later(dial, 1500); return; }
      var c = peer.connect(id, { reliable: true, metadata: { cid: CID } });
      wire(c); watch(c);
    }

    peer.on('open', function () { if (role === 'host') h.onReady(); else { stage('service'); dial(); } });
    peer.on('connection', function (c) {
      var cid = c.metadata && c.metadata.cid;
      if (conn && conn.open && cid !== guestCid) { // a third player: turn them away
        c.on('open', function () { try { c.send({ t: 'full' }); } catch (e) {} later(function () { c.close(); }, 400); });
        return;
      }
      if (conn) { // the same friend coming back before the old link was noticed dead
        var old = conn; conn = null;
        try { old.close(); } catch (e) {}
        if (linked) { linked = false; h.onDisconnect(); }
      }
      guestCid = cid;
      wire(c); watch(c);
      if (!linked) stage('knock');
    });
    peer.on('disconnected', function () { if (!closed) later(function () { if (!closed && !peer.destroyed) { try { peer.reconnect(); } catch (e) {} } }, 1200); });
    peer.on('error', function (err) {
      var type = err && err.type;
      if (type === 'peer-unavailable') { if (!linked) h.onError('no-lobby'); if (conn && !conn.open) conn = null; if (role === 'guest' && !giveUp) later(dial, 3000); }
      else if (type === 'unavailable-id') h.onError('code-taken');
      else if (type === 'browser-incompatible') h.onError('unsupported');
      else if (type === 'network' || type === 'server-error' || type === 'socket-error' || type === 'socket-closed') h.onError('offline');
    });

    // heartbeat: mobile browsers can take half a minute to notice a dead link by themselves
    var beat = setInterval(function () {
      if (closed || !conn || !conn.open) return;
      try { conn.send({ t: 'ping' }); } catch (e) {}
      if (Date.now() - lastSeen > DEAD_MS) drop(conn);
    }, PING_MS);

    function wake() {
      if (closed || root.document.hidden) return;
      lastSeen = Date.now();
      if (peer.disconnected && !peer.destroyed) { try { peer.reconnect(); } catch (e) {} }
      if (role === 'guest' && !conn) later(dial, 600);
    }
    root.document.addEventListener('visibilitychange', wake);

    return {
      send: function (m) { if (conn && conn.open) { try { conn.send(m); return true; } catch (e) {} } return false; },
      retry: function () { if (role === 'guest') { giveUp = false; if (!conn) dial(); } else wake(); },
      close: function () {
        closed = true; clearInterval(beat); timers.forEach(clearTimeout);
        root.document.removeEventListener('visibilitychange', wake);
        try { if (conn) conn.close(); } catch (e) {}
        try { peer.destroy(); } catch (e) {}
      }
    };
  }

  function openLocal(role, code, h) {
    if (!root.BroadcastChannel) { setTimeout(function () { h.onError('unsupported'); }, 0); return dummy(); }
    var ch = new root.BroadcastChannel(PREFIX + code), linked = false, closed = false, hello;
    ch.onmessage = function (e) {
      var m = e.data;
      if (closed || !m || m.from === role) return;
      if (m.sys === 'hello' && role === 'host') {
        ch.postMessage({ from: role, sys: 'welcome' });
        if (linked) h.onDisconnect(); // the guest tab reloaded
        linked = true; h.onConnect();
      }
      else if (m.sys === 'welcome' && role === 'guest') { if (!linked) { linked = true; clearInterval(hello); h.onConnect(); } }
      else if (m.sys === 'bye') { if (linked) { linked = false; h.onDisconnect(); if (role === 'guest') knock(); } }
      else if (m.d !== undefined && linked) h.onMessage(m.d);
    };
    function knock() { clearInterval(hello); hello = setInterval(function () { ch.postMessage({ from: role, sys: 'hello' }); }, 500); }
    setTimeout(function () { if (closed) return; if (role === 'host') h.onReady(); else knock(); }, 50);
    return {
      send: function (m) { if (!linked) return false; ch.postMessage({ from: role, d: m }); return true; },
      retry: function () {},
      close: function () { closed = true; clearInterval(hello); try { ch.postMessage({ from: role, sys: 'bye' }); ch.close(); } catch (e) {} }
    };
  }

  function dummy() { return { send: function () { return false; }, retry: function () {}, close: function () {} }; }

  root.Net = { open: open, makeCode: makeCode, cleanCode: cleanCode, isLocal: useLocal };
})(typeof self !== 'undefined' ? self : this);
