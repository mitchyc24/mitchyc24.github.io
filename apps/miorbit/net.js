// Peer-to-peer link. The PeerJS public broker only introduces the two browsers;
// after that the game data goes directly between them over WebRTC.
const PREFIX = 'miorbit-v2-', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => ABC[b % ABC.length]).join('');
export const embedded = () => !!window.claude || !window.RTCPeerConnection;

let lib;
const load = () => lib ??= new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = 'vendor/peerjs.min.js'; s.onload = ok;
  s.onerror = () => { lib = null; no(new Error('Could not load the connection library.')); };
  document.head.append(s);
});
const WHY = {
  'peer-unavailable': 'No game with that code. Check it with the host.',
  'unavailable-id': 'That code is taken. Host again for a new one.',
  network: 'Could not reach the matchmaking server. Check your connection.',
  'browser-incompatible': 'This browser cannot make a direct connection.',
};
// on: {ready, open, data, close, error}
export class Link {
  constructor(code, host, on) {
    this.on = on; this.dead = false;
    load().then(() => {
      if (this.dead) return;
      const cfg = window.MI_PEER || {};       // set this to use your own PeerJS server or TURN relay
      const p = this.peer = host ? new window.Peer(PREFIX + code, cfg) : new window.Peer(cfg);
      p.on('error', e => this.fail(WHY[e.type] || 'Connection problem: ' + e.type));
      p.on('open', () => {
        if (host) on.ready();
        else {
          this.wire(p.connect(PREFIX + code, { serialization: 'json', reliable: true }));
          this.timer = setTimeout(() => this.fail('Could not connect. One of your networks may block direct connections; try mobile data or the same Wi-Fi.'), 20000);
        }
      });
      if (host) p.on('connection', c => this.conn ? c.close() : this.wire(c));
    }).catch(e => this.fail(e.message));
  }
  wire(c) {
    this.conn = c;
    c.on('open', () => { clearTimeout(this.timer); this.live = true; this.last = performance.now(); this.on.open(); });
    c.on('data', d => { this.last = performance.now(); if (d?.t === 'bye') this.drop(); else if (d && typeof d === 'object') this.on.data(d); });
    c.on('close', () => this.drop());
  }
  send(d) { if (this.live && this.conn.open) this.conn.send(d); }
  drop() { if (!this.dead) { this.close(); this.on.close(); } }
  fail(m) { if (this.dead || this.live) return; this.close(); this.on.error(m); }  // broker hiccups don't matter once connected
  close() { this.dead = true; this.live = false; clearTimeout(this.timer); this.peer?.destroy(); }
}
