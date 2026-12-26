import * as T from './vendor/three.module.min.js';
import { C, SHELLS, newRound, step, shoot, orbit, forecast, canShoot, nextOut, pack, unpack } from './sim.js';
import { Bot } from './bot.js';
import { Link, newCode, embedded } from './net.js';

const $ = i => document.getElementById(i);
const COL = ['#3fdccf', '#ffcb45'], TAU = Math.PI * 2;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---------- settings ---------- */
const set = { aim: 'full', goal: '100', sound: 'on' };
const KEY = 'miorbit.settings';                          // the whole site shares one localStorage
try { Object.assign(set, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(set)); } catch {} };

/* ---------- match state ---------- */
// mode: demo | bot | local | host | guest
const G = { mode: 'demo', s: newRound({ goal: 1e9 }), seat: 0, bots: [], count: 0, acc: 0, link: null, out: [], sent: 0, off: null, aim: 'full', wins: [0, 0], over: false };
G.bots = [new Bot(0, 'normal'), new Bot(1, 'normal')];

/* ---------- scene ---------- */
const canvas = $('c');
const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.15;
gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;
const scene = new T.Scene(); scene.background = new T.Color('#3b0b1b');
const cam = new T.PerspectiveCamera(32, 1, 1, 200);

const H = r => 0.35 - 3.4 / Math.max(r, 0.95);          // depth of the bowl at distance r
const P = (x, y, up = 0) => [x, H(Math.hypot(x, y)) + up, -y];

{ // soft boxes for the glass to reflect
  const e = new T.Scene(); e.background = new T.Color('#4a1526');
  const box = (c, k, x, y, z, w, h, d) => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k) }));
    m.position.set(x, y, z); e.add(m);
  };
  box('#fff4e4', 9, -5, 9, -3, 6, .2, 4); box('#ffd9c0', 3, 8, 4, 2, .2, 5, 5); box('#c9e9ff', 2, -8, 3, 4, .2, 4, 3);
  const g = new T.PMREMGenerator(gl); scene.environment = g.fromScene(e, .03).texture; g.dispose();
}
const sun = new T.DirectionalLight('#fff0dd', 2.1);
sun.position.set(-7, 16, -5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -12.5, right: 12.5, top: 12.5, bottom: -12.5, near: 2, far: 36 }); sun.shadow.bias = -0.002;
scene.add(sun);
const glow = new T.PointLight('#ff8a55', 26, 14, 1.7); glow.position.y = -0.6; scene.add(glow);

const lathe = (r0, r1, color, rough = .42) => {
  const pts = []; const n = 14;
  for (let i = 0; i <= n; i++) { const r = r0 + (r1 - r0) * i / n; pts.push(new T.Vector2(r, H(r))); }
  const m = new T.Mesh(new T.LatheGeometry(pts, 128), new T.MeshStandardMaterial({ color, roughness: rough, metalness: .05, envMapIntensity: .55, side: T.DoubleSide, emissive: '#000' }));
  m.receiveShadow = true; scene.add(m); return m;
};
const B = C.BANDS;
lathe(.9, B[0], '#2c0711');
const bands = [lathe(B[0], B[1], '#8b2c47'), lathe(B[1], B[2], '#6f2038'), lathe(B[2], B[3], '#8b2c47')];
lathe(B[3], C.EDGE, '#541628');
const brass = new T.MeshStandardMaterial({ color: '#e0a85c', metalness: .9, roughness: .28 });
for (const [r, t] of [[B[0], .035], [B[1], .035], [B[2], .035], [B[3], .035], [C.EDGE + .1, .17]]) {
  const m = new T.Mesh(new T.TorusGeometry(r, t, 10, 160), brass); m.rotation.x = Math.PI / 2; m.position.y = H(r); scene.add(m);
}
{ // the star, with a pale halo
  const m = new T.Mesh(new T.SphereGeometry(C.STAR, 40, 28), new T.MeshBasicMaterial({ color: '#ffb27a', toneMapped: false }));
  m.position.y = H(1) + .35; scene.add(m);
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 18, 64, 64, 64); g.addColorStop(0, 'rgba(255,190,130,.95)'); g.addColorStop(.35, 'rgba(255,110,60,.35)'); g.addColorStop(1, 'rgba(255,80,40,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), blending: T.AdditiveBlending, depthWrite: false, depthTest: false }));
  s.position.y = m.position.y + .6; s.scale.setScalar(5.4); scene.add(s); G.halo = s;
}

/* A flat strip that follows the bowl: used for rails, trails, rings, orbits and the aim guide. */
class Ribbon {
  constructor(n, color, alpha = 1, up = .05) {
    this.n = n; this.up = up;
    this.pos = new Float32Array(n * 6);
    const idx = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = this.g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(this.pos, 3)); g.setIndex(idx);
    this.m = new T.Mesh(g, new T.MeshBasicMaterial({ color, transparent: true, opacity: alpha, depthWrite: false, side: T.DoubleSide, toneMapped: false }));
    this.m.frustumCulled = false; scene.add(this.m);
  }
  // pts: flat [x,y,...] in board coordinates; w: half width, or a function of 0..1 along the strip
  draw(pts, w) {
    const k = Math.min(this.n, pts.length >> 1); this.m.visible = k > 1; if (k < 2) return;
    for (let i = 0; i < k; i++) {
      const a = Math.max(0, i - 1) * 2, b = Math.min(k - 1, i + 1) * 2;
      let dx = pts[b] - pts[a], dy = pts[b + 1] - pts[a + 1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
      const h = typeof w === 'function' ? w(i / (k - 1)) : w, x = pts[i * 2], y = pts[i * 2 + 1];
      this.pos.set(P(x - dy * h, y + dx * h, this.up), i * 6); this.pos.set(P(x + dy * h, y - dx * h, this.up), i * 6 + 3);
    }
    this.g.setDrawRange(0, (k - 1) * 6); this.g.attributes.position.needsUpdate = true;
  }
  hide() { this.m.visible = false; }
  drop() { scene.remove(this.m); this.g.dispose(); this.m.material.dispose(); }
}

/* rails and aiming aids, one set per player */
const aims = [0, 1].map(o => {
  const sg = o ? 1 : -1, rail = new Ribbon(24, COL[o], .85, .04), pts = [];
  for (let i = 0; i < 24; i++) pts.push(0, sg * (C.RAIL[0] + (C.RAIL[1] - C.RAIL[0]) * i / 23));
  rail.draw(pts, .07);
  return { o, sg, rail, on: false, r: 6, px: 0, py: 0, path: new Ribbon(200, '#fff6e6', .9, .07), sling: new Ribbon(2, COL[o], .95, .5), load: null };
});

/* marbles: turquoise swirls against yellow-striped cream, so they differ by pattern too */
function skin(o) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
  if (o) { x.fillStyle = '#fff3d6'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#ffb90f'; x.fillRect(0, 34, 256, 60); }
  else {
    x.fillStyle = '#12b5ab'; x.fillRect(0, 0, 256, 128); x.lineWidth = 13;
    ['#8ff5ea', '#067f86', '#c9fff8'].forEach((k, i) => { x.strokeStyle = k; x.beginPath(); for (let u = -10; u <= 266; u += 6) x.lineTo(u, 32 + i * 32 + Math.sin(u / 256 * TAU * 2 + i) * 15); x.stroke(); });
  }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
const ballGeo = new T.SphereGeometry(C.R, 28, 20);
const ballMat = [0, 1].map(o => new T.MeshPhysicalMaterial({ map: skin(o), roughness: .12, clearcoat: 1, clearcoatRoughness: .04, emissive: COL[o], emissiveIntensity: .16 }));
const litMat = ballMat.map(m => { const k = m.clone(); k.emissiveIntensity = .55; return k; });
for (const a of aims) { a.load = new T.Mesh(ballGeo, ballMat[a.o]); a.load.castShadow = true; scene.add(a.load); }

const views = new Map(), axis = new T.Vector3();
function view(m) {
  let v = views.get(m.id);
  if (!v) {
    const mesh = new T.Mesh(ballGeo, ballMat[m.o]); mesh.castShadow = true; scene.add(mesh);
    v = { mesh, x: m.x, y: m.y, ex: 0, ey: 0, o: m.o, tr: [], tt: 0, trail: new Ribbon(26, COL[m.o], .42, .04), ring: new Ribbon(41, COL[m.o], 1, .1), orb: new Ribbon(121, COL[m.o], .5, .05) };
    views.set(m.id, v);
  }
  return v;
}
function unview(id) { const v = views.get(id); scene.remove(v.mesh); v.trail.drop(); v.ring.drop(); v.orb.drop(); views.delete(id); }

/* sparks */
const SP = 240, sp = { i: 0, p: new Float32Array(SP * 3).fill(1e4), c: new Float32Array(SP * 3), v: Array.from({ length: SP }, () => [0, 0, 0, 0]) };
{
  const g = sp.g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(sp.p, 3)); g.setAttribute('color', new T.BufferAttribute(sp.c, 3));
  const m = new T.Points(g, new T.PointsMaterial({ size: .2, vertexColors: true, toneMapped: false, transparent: true, depthWrite: false })); m.frustumCulled = false; scene.add(m);
}
function burst(x, y, color, n, pow) {
  if (calm) n = Math.min(n, 5);
  const k = new T.Color(color), [a, b, c] = P(x, y, .3);
  for (let i = 0; i < n; i++) {
    const j = sp.i = (sp.i + 1) % SP, t = Math.random() * TAU, q = pow * (.3 + Math.random());
    sp.p.set([a, b, c], j * 3); sp.c.set([k.r, k.g, k.b], j * 3); sp.v[j] = [Math.cos(t) * q, pow * Math.random() * 1.1, Math.sin(t) * q, .7];
  }
}

/* ---------- sound ---------- */
let ac;
const wake = () => { try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch {} };
function tone(f, len, vol, type = 'sine', to = f) {
  if (!ac || ac.state !== 'running' || set.sound !== 'on' || G.mode === 'demo') return;
  const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len);
}
const buzz = n => { if (G.mode !== 'demo' && set.sound === 'on') navigator.vibrate?.(n); };

function react(e) {
  if (e.k === 'hit') {
    const f = Math.min(1, e.f / 4.5); burst(e.x, e.y, e.u ? '#ffffff' : '#ffd9b8', 5 + f * 16, 1.5 + f * 4);
    tone(620 + f * 260, .11, .1 + f * .22, 'triangle', 330); tone(1900, .03, .04 + f * .07); if (e.u) buzz(18);
  } else if (e.k === 'burn') { burst(e.x, e.y, '#ff9a5c', 18, 3.4); tone(220, .4, .14, 'sawtooth', 45); }
  else if (e.k === 'lost') tone(500, .3, .06, 'sine', 160);
  else if (e.k === 'retire') burst(e.x, e.y, COL[e.o], 8, 1.4);
  else if (e.k === 'shoot') tone(190, .13, .14, 'triangle', 480);
  else if (e.k === 'lit') { burst(e.x, e.y, COL[e.o], 14, 2.2); const b = [784, 659, 523][e.sh] || 523; tone(b, .35, .13); tone(b * 1.5, .5, .07); }
  else if (e.k === 'all') { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, .4, .1), i * 80)); if (G.mode !== 'demo') flash('Double points!', COL[e.o]); }
  else if (e.k === 'win') [392, 523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, .7, .12), i * 130));
}

/* ---------- HUD ---------- */
const hud = [0, 1].map(o => {
  const el = $('h' + o);
  el.innerHTML = `<b class="n">0</b><div><div class="who"><span class="nm"></span><span class="say"></span></div><div class="bar"><i></i></div><div class="mag">${'<i></i>'.repeat(C.MAG)}</div></div>
  <svg viewBox="0 0 52 52" fill="none" stroke-width="4"><circle cx="26" cy="26" r="4"/><circle cx="26" cy="26" r="10"/><circle cx="26" cy="26" r="17"/><circle cx="26" cy="26" r="24"/></svg>`;
  const q = s => el.querySelector(s), [star, ...rings] = el.querySelectorAll('circle'); star.setAttribute('fill', '#ff8a55');
  return { el, n: q('b'), nm: q('.nm'), say: q('.say'), bar: q('.bar i'), mag: [...el.querySelectorAll('.mag i')], rings };
});
const txt = (el, t) => { if (el.textContent !== t) el.textContent = t; };
const seatAt = i => (G.seat ? 1 - i : i);              // which player the bottom (0) or top (1) panel shows
function names() {
  const two = G.mode === 'local';
  hud.forEach((h, i) => {
    const o = seatAt(i); h.el.style.setProperty('--c', COL[o]); h.el.hidden = G.mode === 'demo';
    h.el.classList.toggle('flip', two && i === 1);
    txt(h.nm, two ? ['Turquoise', 'Yellow'][o] : i ? (G.mode === 'bot' ? 'Bot' : 'Rival') : 'You');
  });
}
function drawHud() {
  hud.forEach((h, i) => {
    const o = seatAt(i), p = G.s.p[o], a = aims[o];
    txt(h.n, String(Math.min(G.s.goal, Math.floor(p.pts)))); h.bar.style.width = Math.min(100, p.pts / G.s.goal * 100) + '%';
    h.mag.forEach((m, j) => m.style.setProperty('--f', j < p.mag ? '100%' : j === p.mag ? Math.round(p.load * 100) + '%' : '0%'));
    h.rings.forEach((c, j) => c.setAttribute('stroke', p.held[j] ? COL[o] : '#ffffff2e'));
    const rate = p.lit * (p.all ? 2 : 1);
    txt(h.say, a.on ? a.text : G.first && human(o) ? 'Touch your rail, pull back, let go' : p.mag ? (rate ? `+${rate} a second` : '') : `Next shot in ${Math.max(1, Math.ceil((1 - p.load) * C.RELOAD))}` + (rate ? `, +${rate} a second` : ''));
  });
}
let flashT;
function flash(t, c = '#fff1dc', ms = 1300) { const b = $('big'); b.textContent = t; b.style.color = c; clearTimeout(flashT); if (ms) flashT = setTimeout(() => { b.textContent = ''; }, ms); }

/* ---------- camera: fit the whole board between the panels ---------- */
let sheetOpen = $('s-home');
function fit() {
  const w = innerWidth, h = innerHeight; if (!w || !h) return;
  gl.setPixelRatio(Math.min(devicePixelRatio || 1, G.dpr || 2)); gl.setSize(w, h, false);
  let L = 4, R = 4, U = 86, D = 86;
  if (sheetOpen) { U = 8; D = 8; if (w >= 860) L = 408; else D = Math.min(h * .72, sheetOpen.offsetHeight) + 4; }
  const top = G.mode === 'local', tilt = top ? 0 : h > w ? .38 : .5, flip = G.seat ? -1 : 1;
  const aw = w - L - R, ah = Math.max(120, h - U - D);
  cam.aspect = w / h; cam.clearViewOffset(); cam.up.set(0, top ? 0 : 1, top ? -1 : 0);
  const v = new T.Vector3(); let x0, x1, y0, y1;
  for (let d = 14; d < 190; d *= 1.02) {
    cam.position.set(0, d * Math.cos(tilt), flip * d * Math.sin(tilt)); cam.lookAt(0, -.5, 0); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    x0 = y0 = 1e9; x1 = y1 = -1e9;
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * TAU; v.set(Math.cos(a) * (C.EDGE + .3), 0, Math.sin(a) * (C.EDGE + .3)).project(cam);
      const X = (v.x + 1) * w / 2, Y = (1 - v.y) * h / 2; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
    }
    if (x1 - x0 <= aw && y1 - y0 <= ah) break;
  }
  cam.setViewOffset(w, h, (x0 + x1) / 2 - (L + aw / 2), (y0 + y1) / 2 - (U + ah / 2), w, h); cam.updateProjectionMatrix();
}
addEventListener('resize', fit);

/* ---------- aiming ---------- */
const ray = new T.Raycaster(), flat = new T.Plane(new T.Vector3(0, 1, 0), .35), hitP = new T.Vector3(), fingers = new Map();
function board(e) {
  ray.setFromCamera(new T.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), cam);
  return ray.ray.intersectPlane(flat, hitP) ? [hitP.x, -hitP.z] : null;
}
const human = o => G.mode === 'local' || (G.mode !== 'demo' && o === G.seat);
const PULL = .8;                                        // launch speed per unit of pull
canvas.addEventListener('pointerdown', e => {
  wake(); if (G.mode === 'demo' || sheetOpen || G.over || e.button) return;
  const p = board(e); if (!p) return;
  const o = G.mode === 'local' ? (p[1] > 0 ? 1 : 0) : G.seat, a = aims[o], along = p[1] * a.sg;
  if (a.on || along < .8) return;
  a.r = Math.min(C.RAIL[1], Math.max(C.RAIL[0], along)); a.on = true; a.vx = a.vy = 0; a.text = 'Pull back'; a.at = p; a.good = false;
  fingers.set(e.pointerId, a); try { canvas.setPointerCapture(e.pointerId); } catch {}
});
canvas.addEventListener('pointermove', e => {
  const a = fingers.get(e.pointerId); if (!a) return; const p = board(e); if (!p) return;
  a.px = p[0] - a.at[0]; a.py = p[1] - a.at[1]; const len = Math.hypot(a.px, a.py);
  const k = -PULL * Math.min(1, C.VMAX / PULL / (len || 1)); a.vx = a.px * k; a.vy = a.py * k;
  a.good = len > .5; const f = forecast(orbit(0, a.sg * a.r, a.vx, a.vy)); a.f = f; a.text = a.good ? f.text : 'Pull back'; a.dirty = true;
});
function letGo(e, fire) {
  const a = fingers.get(e.pointerId); if (!a) return; fingers.delete(e.pointerId); a.on = false; a.path.hide(); a.sling.hide();
  if (!fire || !a.good || G.over || G.count > 0 || !canShoot(G.s, a.o)) return;
  G.first = false;
  if (G.mode === 'guest') { G.link.send({ t: 'shot', r: a.r, x: a.vx, y: a.vy }); tone(190, .13, .14, 'triangle', 480); }
  else shoot(G.s, a.o, a.r, a.vx, a.vy);
}
canvas.addEventListener('pointerup', e => letGo(e, true));
canvas.addEventListener('pointercancel', e => letGo(e, false));
canvas.addEventListener('contextmenu', e => e.preventDefault());
const dropAims = () => { for (const [id] of fingers) letGo({ pointerId: id }, false); };
addEventListener('keydown', e => { if (e.key === 'Escape') dropAims(); });

function predict(a) {                                   // the star's pull only: other marbles are the surprise
  let x = 0, y = a.sg * a.r, vx = a.vx, vy = a.vy, sw = 0; const pts = [x, y], dt = 1 / 60, max = G.aim === 'full' ? TAU : TAU * .2;
  const T0 = Math.min(45, (G.aim === 'full' ? 1 : .25) * TAU * Math.sqrt(Math.max(1, orbit(x, y, vx, vy).a) ** 3 / C.GM)) || 4, every = Math.max(1, Math.ceil(T0 / dt / 190));
  for (let i = 1; i < 3000 && pts.length < 398; i++) {
    let r2 = x * x + y * y, k = -C.GM / (r2 * Math.sqrt(r2)) * dt / 2; vx += x * k; vy += y * k; const ox = x, oy = y; x += vx * dt; y += vy * dt;
    r2 = x * x + y * y; k = -C.GM / (r2 * Math.sqrt(r2)) * dt / 2; vx += x * k; vy += y * k;
    sw += Math.atan2(ox * y - oy * x, ox * x + oy * y); const stop = r2 < 1.4 || r2 > C.EDGE ** 2 || Math.abs(sw) > max;
    if (stop || i % every === 0) pts.push(x, y); if (stop) break;
  }
  return pts;
}

/* ---------- frame ---------- */
function marks(dt) {
  const seen = new Set(), going = aims.map(a => (a.on && a.good ? nextOut(G.s, a.o)?.id : null));
  for (const m of G.s.marbles) {
    seen.add(m.id); const v = view(m), d = Math.exp(-dt * 9); v.ex *= d; v.ey *= d;
    const x = m.x + v.ex, y = m.y + v.ey, dx = x - v.x, dy = y - v.y, go = Math.hypot(dx, dy);
    v.x = x; v.y = y; v.mesh.position.set(...P(x, y, C.R));
    if (go > 1e-5) { axis.set(-dy / go, 0, -dx / go); v.mesh.rotateOnWorldAxis(axis, go / C.R); }
    v.mesh.material = (m.lit ? litMat : ballMat)[m.o];
    if ((v.tt += dt) > .04) { v.tt = 0; v.tr.push(x, y); if (v.tr.length > 48) v.tr.splice(0, 2); }
    v.trail.draw([...v.tr, x, y], u => u * .14);
    const n = m.lit ? 1 : Math.min(1, Math.abs(m.sw) / TAU), pts = [], s0 = Math.sign(m.sw) || 1;
    if (n > .02) for (let i = 0; i <= 40; i++) { const t = Math.PI / 2 - s0 * -n * TAU * i / 40; pts.push(x + Math.cos(t) * .56, y + Math.sin(t) * .56); }
    v.ring.m.material.opacity = going[m.o] === m.id ? (calm ? .25 : .5 + .5 * Math.sin(performance.now() / 90)) : 1;   // blinks if this shot would replace it
    v.ring.draw(pts, m.lit ? .085 : .055);
    if (m.lit) {                                        // the ellipse this marble is really on
      const r = Math.hypot(m.x, m.y), v2 = m.vx ** 2 + m.vy ** 2, rv = m.x * m.vx + m.y * m.vy, h = m.x * m.vy - m.y * m.vx;
      const ex = ((v2 - C.GM / r) * m.x - rv * m.vx) / C.GM, ey = ((v2 - C.GM / r) * m.y - rv * m.vy) / C.GM, e = Math.hypot(ex, ey), w = Math.atan2(ey, ex), q = h * h / C.GM, o = [];
      if (e < .9) for (let i = 0; i <= 120; i++) { const t = i / 120 * TAU, k = q / (1 + e * Math.cos(t - w)); o.push(k * Math.cos(t), k * Math.sin(t)); }
      v.orb.draw(o, .035);
    } else v.orb.hide();
  }
  for (const id of [...views.keys()]) if (!seen.has(id)) unview(id);

  bands.forEach(b => b.material.emissive.set('#000'));
  for (const a of aims) {
    a.load.visible = G.s.p[a.o].mag > 0 && !G.over; a.load.position.set(...P(0, a.sg * a.r, C.R));
    a.rail.m.material.opacity = human(a.o) ? .95 : .4;
    if (!a.on || !a.dirty) continue;
    const l = Math.min(1, C.VMAX / PULL / (Math.hypot(a.px, a.py) || 1));
    a.sling.draw([0, a.sg * a.r, a.px * l, a.sg * a.r + a.py * l], .09);
    if (a.good) { a.path.draw(predict(a), G.aim === 'full' ? .075 : u => .1 * (1 - u)); a.path.m.material.color.set(a.f.ok ? '#fff6e6' : '#ff8d70'); } else a.path.hide();
    if (a.good && a.f.shell >= 0) bands[a.f.shell].material.emissive.set(COL[a.o]).multiplyScalar(.06);
  }
  for (let i = 0; i < SP; i++) {
    const v = sp.v[i]; if (v[3] <= 0) continue; v[3] -= dt; v[1] -= 9 * dt;
    sp.p[i * 3] += v[0] * dt; sp.p[i * 3 + 1] = v[3] <= 0 ? 1e4 : sp.p[i * 3 + 1] + v[1] * dt; sp.p[i * 3 + 2] += v[2] * dt;
  }
  sp.g.attributes.position.needsUpdate = sp.g.attributes.color.needsUpdate = true;
}

function advance(dt) {
  const s = G.s;
  if (G.mode === 'guest') {
    if (G.off === null || G.count > 0 || G.wait) return;
    const goal = Math.min(G.seenTick + 60, performance.now() * .12 - G.off);       // 120 ticks a second
    for (let i = 0; i < 40 && s.tick < goal; i++) step(s);
    s.ev.length = 0; return;
  }
  if (G.count > 0) { const b = Math.ceil(G.count); G.count -= dt; if (Math.ceil(G.count) !== b) tick(); }
  else if (!G.wait) {
    G.acc = Math.min(.1, G.acc + dt);
    for (; G.acc >= C.DT; G.acc -= C.DT) step(s);
    if (s.winner < 0) for (const b of G.bots) { const k = b.think(s, dt); if (k) { shoot(s, b.me, k.r, k.vx, k.vy); aims[b.me].r = k.r; } }
  }
  for (const e of s.ev) react(e);
  if (G.mode === 'host') {
    G.out.push(...s.ev.map(e => ({ ...e })));
    if ((G.sent += dt) > 1 / 18) { G.sent = 0; G.link.send({ t: 's', c: Math.ceil(G.count), d: pack(s), e: G.out }); G.out = []; }
  }
  s.ev.length = 0;
  if (s.winner >= 0 && !G.over && G.mode !== 'demo') finish();
}
const tick = () => { const n = Math.ceil(G.count); if (n > 0) { flash(String(n), undefined, 0); tone(440, .12, .1); } else { flash('Go!', undefined, 700); tone(880, .3, .12); } };

let last = performance.now(), slow = 0, seenF = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000, dt = Math.min(.1, Math.max(0, raw)); last = now;
  if (raw < .5) { slow += raw; if (++seenF === 90) { if (slow / 90 > .026 && (G.dpr || 2) > 1) { G.dpr = (G.dpr || Math.min(2, devicePixelRatio)) > 1.4 ? 1.35 : 1; sun.castShadow = G.dpr > 1; fit(); } slow = seenF = 0; } }
  advance(dt); marks(dt); if (G.mode !== 'demo') drawHud();
  if (!calm) G.halo.scale.setScalar(5.4 + Math.sin(now / 500) * .22);
  gl.render(scene, cam);
}

/* ---------- screens ---------- */
function show(id) {
  for (const s of document.querySelectorAll('.sheet')) s.hidden = s.id !== id;
  sheetOpen = id ? $(id) : null; $('h0').style.visibility = id ? 'hidden' : ''; $('menuBtn').hidden = !!id || G.mode === 'demo'; fit();
}
function reset(goal) {
  dropAims(); G.s = newRound({ goal }); G.acc = 0; G.over = false; G.out = []; G.off = null; aims.forEach(a => { a.r = 6; });
}
function start(mode, seat, opts = {}) {
  G.mode = mode; G.seat = seat; G.aim = opts.aim ?? set.aim; G.bots = mode === 'bot' ? [new Bot(1, G.level)] : [];
  G.first = true; reset(opts.goal ?? +set.goal); G.count = 3.01; names(); show(null); flash('3', undefined, 0); awake();
}
function demo() {
  G.link?.close(); G.link = null; G.mode = 'demo'; G.seat = 0; G.wins = [0, 0]; G.count = 0; G.wait = false; reset(1e9);
  G.bots = [new Bot(0, 'normal'), new Bot(1, 'normal')]; flash('', undefined, 0); names();
}
function finish() {
  const w = G.s.winner, two = G.mode === 'local', me = w === G.seat; G.over = true; G.wins[w]++; dropAims();
  $('endT').textContent = two ? ['Turquoise', 'Yellow'][w] + ' wins' : me ? 'You win' : G.mode === 'bot' ? 'The bot wins' : 'Your rival wins';
  $('endT').style.color = COL[w]; const p = G.s.p.map(q => Math.floor(q.pts)), a = two ? 0 : G.seat, b = 1 - a;
  $('endP').textContent = two ? `Turquoise ${p[0]}, yellow ${p[1]}. Games won: ${G.wins[0]} to ${G.wins[1]}.` : `You ${p[a]}, ${G.mode === 'bot' ? 'bot' : 'rival'} ${p[b]}. Games won: ${G.wins[a]} to ${G.wins[b]}.`;
  setTimeout(() => { if (G.over) show('s-end'); }, 900);
}
let lock; const awake = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch {} };

/* ---------- online ---------- */
const onMsg = (t, waiting) => { $('onmsg').textContent = t; $('on-a').hidden = !!waiting; $('on-b').hidden = !waiting; if (sheetOpen?.id === 's-online') fit(); };
const HELLO = 'One of you hosts and shares the code. The other types it in.';
let code = '';
const lost = () => { demo(); show('s-online'); onMsg('The other player left or the connection dropped.'); };
const guard = h => ({ ...h, close: lost, error: m => { G.link = null; onMsg(m); } });
function host() {
  G.link?.close(); code = newCode(); $('room').textContent = ''; onMsg('Setting up your game…', true); wake();
  const go = () => { const o = { goal: +set.goal, aim: set.aim }; G.link.send({ t: 'start', ...o }); start('host', 0, o); };
  G.go = go;
  G.link = new Link(code, true, guard({
    ready() { $('room').textContent = code; onMsg('Send this code to your rival. The game starts when they join.', true); },
    open: go,
    data(d) {
      if (d.t === 'shot' && G.mode === 'host' && G.count <= 0) shoot(G.s, 1, +d.r, +d.x, +d.y);
      else if (d.t === 'again' && G.over) go();
    },
  }));
}
function join(c) {
  c = c.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length !== 5) return onMsg('The code has 5 letters or numbers.');
  G.link?.close(); wake(); onMsg('Joining ' + c + '…');
  G.link = new Link(c, false, guard({
    open() { onMsg('Connected. Starting…'); },
    data(d) {
      if (d.t === 'start') start('guest', 1, { goal: +d.goal || 100, aim: d.aim === 'short' ? 'short' : 'full' });
      else if (d.t === 'wait') { G.wait = !!d.on; flash(d.on ? 'Rival paused' : '', undefined, 0); }
      else if (d.t === 's' && G.mode === 'guest' && !(G.over && d.d[2] < 0)) sync(d);
    },
  }));
}
function sync(d) {
  const c = +d.c || 0; if (c !== Math.ceil(G.count)) { G.count = c; tick(); } G.count = c;
  const old = new Map([...views].map(([id, v]) => [id, [v.x, v.y]]));
  const s = G.s = unpack(d.d); G.seenTick = s.tick; const est = performance.now() * .12 - s.tick;
  if (G.off === null || c > 0 || Math.abs(est - G.off) > 40) G.off = est; else G.off += (est - G.off) * (est < G.off ? 1 : .02);
  if (!c) for (let i = 0; i < 40 && s.tick < performance.now() * .12 - G.off; i++) step(s);
  s.winner = d.d[2];
  for (const m of s.marbles) { const o = old.get(m.id), v = views.get(m.id); if (o && v) { v.ex = o[0] - m.x; v.ey = o[1] - m.y; if (Math.hypot(v.ex, v.ey) > 1.5) v.ex = v.ey = 0; } }
  s.ev.length = 0; for (const e of d.e || []) if (!(e.k === 'shoot' && e.o === 1)) react(e);
  if (s.winner >= 0 && !G.over) finish();
}
document.addEventListener('visibilitychange', () => {
  if (G.mode === 'host') G.link?.send({ t: 'wait', on: document.hidden });
  if (!document.hidden) { last = performance.now(); if (G.mode !== 'demo') awake(); }
});
addEventListener('pagehide', () => G.link?.send({ t: 'bye' }));
setInterval(() => {                                     // a dead link is silent, so listen for that too
  const l = G.link; if (!l?.live) return; l.send({ t: 'hi' });
  if (performance.now() - l.last > (G.wait || document.hidden ? 45000 : 9000)) l.drop();
}, 1500);

const invite = () => location.href.split('#')[0] + '#join-' + code;
async function share(b) {
  const url = invite();
  try { if (navigator.share) return await navigator.share({ title: 'miOrbit', text: `Play me at miOrbit. Code ${code}`, url }); } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); b.textContent = 'Link copied'; setTimeout(() => { b.textContent = 'Share invite'; }, 1800); } catch { onMsg('Your invite link: ' + url, true); }
}

const act = {
  home() { if (G.link) demo(); show('s-home'); },
  online() {
    show('s-online'); if (!embedded()) return onMsg(HELLO);
    onMsg('Online play needs a direct link between two browsers, which this preview blocks. It works once the game is on its own web address. Same screen and the bots work here.');
    document.querySelectorAll('[data-do=host],[data-do=join],#code,label[for=code]').forEach(e => { e.hidden = true; }); fit();
  },
  help() { show('s-help'); }, opts() { show('s-opts'); },
  local() { G.wins = [0, 0]; start('local', 0); },
  host, join() { join($('code').value); }, share,
  again() { if (G.mode === 'host') G.go(); else if (G.mode === 'guest') { G.link.send({ t: 'again' }); $('endP').textContent = 'Asking for a rematch…'; } else start(G.mode, 0); },
  quit() { demo(); show('s-home'); },
};
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; wake();
  if (b.dataset.do) act[b.dataset.do](b);
  else if (b.dataset.bot) { G.level = b.dataset.bot; G.wins = [0, 0]; start('bot', 0); }
  else if (b.dataset.v) { set[b.parentNode.dataset.set] = b.dataset.v; save(); segs(); }
  else if (b.id === 'menuBtn') act.quit();
});
$('code').addEventListener('keydown', e => { if (e.key === 'Enter') act.join(); });
const segs = () => document.querySelectorAll('.seg button').forEach(b => b.setAttribute('aria-pressed', set[b.parentNode.dataset.set] === b.dataset.v));

segs(); names(); show('s-home'); document.fonts?.ready.then(fit);
for (let i = 0; i < 120 * 14; i++) { step(G.s); for (const b of G.bots) { const k = b.think(G.s, C.DT); if (k) shoot(G.s, b.me, k.r, k.vx, k.vy); } } G.s.ev.length = 0;   // open on a board already in motion
requestAnimationFrame(frame);
const inv = /^#join-([A-Za-z0-9]{5})$/.exec(location.hash);
if (inv && !embedded()) { history.replaceState(null, '', location.pathname); show('s-online'); $('code').value = inv[1]; join(inv[1]); }
if ('serviceWorker' in navigator && !window.claude) navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
window.miOrbit = G;
