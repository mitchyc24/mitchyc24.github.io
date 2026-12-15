/*
  Quiz de party de Noël 2026 : le jeu.
  Réglages (page d'accueil) → paquet de cartes → diapos (titre, équipes, manches, questions, pointage, finale).
  L'animateur fait avancer les diapos et indique quelle équipe a répondu en premier; l'app tient le compte.
  Avec les téléphones (phones.js), la partie vit en ligne : chaque joueur répond sur son appareil, et n'importe
  quel navigateur qui a le lien de l'animateur peut servir d'écran ou de télécommande.
  Diffusé sur un Chromecast (cast.js), le quiz tourne sur la télé en mode télé (?tv) et le téléphone devient la
  télécommande : voir « Télé (Chromecast) » plus bas.
*/
(function () {
  "use strict";

  const APP_ID = "quiz-noel-2026";
  const A = window.QuizAudio;
  const P = window.QuizPhones;
  const PHONES_OK = !!(P && P.available);
  const C = window.QuizCast;
  const TV = /[?&]tv(?:&|$)/.test(location.search);   // cette page est l'écran de la télé (dans le récepteur Cast)
  const CATS = window.QUIZ_CATEGORIES;
  const QS = window.QUIZ_QUESTIONS;
  const FLAGS = window.QUIZ_FLAGS || {};
  const FLAG_CODES = window.QUIZ_FLAG_CODES || {};
  const QBY = {}, CBY = {};
  QS.forEach((q) => { QBY[q.id] = q; });
  CATS.forEach((c) => { CBY[c.id] = c; });

  /* ── Petits outils ── */
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  /* Échappe le HTML et pose les espaces insécables de la typographie française (avant : ; ! ? » et après «). */
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]).replace(/ ([:;!?»])/g, "\u00a0$1").replace(/« /g, "«\u00a0");
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const plural = (n, one, many) => n + " " + (n > 1 ? many || one + "s" : one);
  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  const store = {
    get(key, fallback) {
      try { const v = localStorage.getItem(APP_ID + "." + key); return v == null ? fallback : JSON.parse(v); }
      catch (e) { return fallback; }
    },
    set(key, value) { try { localStorage.setItem(APP_ID + "." + key, JSON.stringify(value)); } catch (e) { /* stockage plein ou bloqué */ } },
    del(key) { try { localStorage.removeItem(APP_ID + "." + key); } catch (e) { /* idem */ } }
  };
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ── Réglages ── */
  const TEAM_COLORS = ["#d6373c", "#1f9d5b", "#2f7fd1", "#e09a1f", "#9b59d0", "#17a2a2"];
  const TEAM_EMOJI = ["🧝", "🦌", "⛄", "🧶", "🧤", "🔔"];
  const TEAM_NAMES = ["Les Lutins", "Les Rennes", "Les Bonshommes de neige", "Les Tuques", "Les Mitaines", "Les Grelots"];
  const PRESETS = [[3, 10], [5, 10], [4, 15], [5, 20], [10, 10]];
  /* Raccourcis de catégories : un clic coche exactement ce groupe. */
  const CAT_GROUPS = [
    ["Tout", null],
    ["📰 Québec 2026", ["pop", "actu", "region", "sport", "noel"]],
    ["📚 Culture générale", ["histoire", "geo", "drapeaux", "art", "science", "noel"]],
    ["🥳 Pour rire", ["genz", "mille", "emoji", "qui", "defi"]]
  ];
  const TIMERS = [[0, "Aucune"], [15, "15 s"], [20, "20 s"], [30, "30 s"], [45, "45 s"], [60, "60 s"]];
  const THEMES = [["auto", "Automatique"], ["night", "🌙 Nuit de Noël"], ["snow", "☀️ Matin de neige"]];
  const DEFAULTS = {
    rounds: 5, per: 10, catsOff: [], thematic: false,
    scoring: true, players: "", teamCount: 2, teamNames: TEAM_NAMES.slice(),
    timer: 30, double: true, music: 60, sfx: true, voice: true, theme: "auto",
    avoidUsed: true, excluded: [], phones: false
  };
  const S = Object.assign({}, DEFAULTS, store.get("settings", {}));
  if (!PHONES_OK) S.phones = false;
  S.rounds = clamp(S.rounds | 0, 1, 10);
  S.per = clamp(S.per | 0, 3, 25);
  S.teamCount = clamp(S.teamCount | 0, 2, 6);
  S.catsOff = (S.catsOff || []).filter((id) => CBY[id]);
  S.excluded = (S.excluded || []).filter((id) => QBY[id]);
  S.teamNames = TEAM_NAMES.map((d, i) => (S.teamNames && S.teamNames[i]) || d);
  const saveS = () => store.set("settings", S);

  let drawn = null;        // le tirage des équipes montré dans les réglages
  let G = null;            // la partie en cours
  let steps = [];

  const setup = $("#setup"), stage = $("#stage"), wrap = $("#wrap"), slide = $("#slide"), overlay = $("#overlay");
  const remoteEl = $("#remote"), tvWait = $("#tv-wait");

  /* ── Drapeaux : l'image de flagcdn.com, ou le dessin de secours si elle ne se charge pas ── */
  const hasFlag = (q) => !!(q.f && (FLAG_CODES[q.f] || FLAGS[q.f]));
  const flagUrl = (key) => "https://flagcdn.com/" + FLAG_CODES[key] + ".svg";
  const flagHtml = (key) => (FLAG_CODES[key] ? '<img class="flag-img" src="' + flagUrl(key) + '" data-f="' + key + '" alt="Drapeau" decoding="async">' : FLAGS[key] || "");
  document.addEventListener("error", (e) => {
    const img = e.target;
    if (img && img.classList && img.classList.contains("flag-img") && FLAGS[img.dataset.f]) img.outerHTML = FLAGS[img.dataset.f];
  }, true);
  function preloadFlags(g) {
    for (const rd of g.rounds) for (const ent of rd.qs) {
      const q = QBY[ent.id];
      if (q && q.f && FLAG_CODES[q.f]) new Image().src = flagUrl(q.f);
    }
  }

  /* ── Thème ── */
  const lightMq = window.matchMedia("(prefers-color-scheme: light)");
  function applyTheme() {
    const t = S.theme === "auto" ? (lightMq.matches ? "snow" : "night") : S.theme;
    document.documentElement.dataset.theme = t;
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.content = t === "snow" ? "#bfdcf2" : "#050f22";
    snow.recolor();
  }
  if (lightMq.addEventListener) lightMq.addEventListener("change", applyTheme);

  /* ── Neige ── */
  const snow = (function () {
    const cv = $("#snow"), c = cv.getContext("2d");
    let W = 0, H = 0, flakes = [], raf = 0, last = 0, color = "255,255,255";
    function make(anywhere) {
      const z = Math.random();
      return { x: Math.random() * W, y: anywhere ? Math.random() * H : -8, r: 1 + z * 3, v: 16 + z * 44, s: Math.random() * 6.28, a: 0.3 + z * 0.6 };
    }
    function draw(dt) {
      c.clearRect(0, 0, W, H);
      for (const f of flakes) {
        f.y += f.v * dt; f.s += dt; f.x += Math.sin(f.s) * 14 * dt;
        if (f.y > H + 6) Object.assign(f, make(false));
        c.beginPath(); c.fillStyle = "rgba(" + color + "," + f.a + ")";
        c.arc(f.x, f.y, f.r, 0, 6.283); c.fill();
      }
    }
    function frame(t) {
      const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
      draw(dt); raf = requestAnimationFrame(frame);
    }
    function run() {
      cancelAnimationFrame(raf); raf = 0;
      if (document.hidden) return;
      if (reducedMotion.matches) draw(0); else raf = requestAnimationFrame(frame);
    }
    function size() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      W = window.innerWidth; H = window.innerHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = clamp(Math.round(W * H / 13000), 40, 150);
      while (flakes.length < n) flakes.push(make(true));
      flakes.length = n;
      run();
    }
    document.addEventListener("visibilitychange", run);
    return {
      size,
      recolor() { color = getComputedStyle(document.documentElement).getPropertyValue("--flake").trim() || color; if (reducedMotion.matches && W) draw(0); }
    };
  })();

  /* ── Confettis ── */
  const fx = (function () {
    const cv = $("#fx"), c = cv.getContext("2d");
    const COLORS = ["#d6373c", "#1f9d5b", "#f5c451", "#ffffff", "#2f7fd1"];
    let W = 0, H = 0, parts = [], raf = 0, last = 0;
    function size() { W = cv.width = window.innerWidth; H = cv.height = window.innerHeight; }
    function frame(t) {
      const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
      const k = Math.max(W, H) / 1000;
      c.clearRect(0, 0, W, H);
      parts = parts.filter((p) => p.life > 0 && p.y < H + 40);
      for (const p of parts) {
        p.vy += 950 * k * dt; p.vx *= 1 - 0.9 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.life -= dt;
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
        c.globalAlpha = Math.min(1, p.life * 1.5); c.fillStyle = p.c;
        c.fillRect(-p.w / 2, -p.h / 2 * Math.cos(p.rot * 2), p.w, p.h * Math.cos(p.rot * 2));
        c.restore();
      }
      raf = parts.length ? requestAnimationFrame(frame) : 0;
      if (!raf) c.clearRect(0, 0, W, H);
    }
    function burst(n, o) {
      if (reducedMotion.matches) return;
      o = o || {};
      const k = Math.max(W, H) / 1000, colors = o.colors || COLORS;
      const x = o.x == null ? W / 2 : o.x, y = o.y == null ? H * 0.5 : o.y;
      for (let i = 0; i < n; i++) {
        const ang = -Math.PI / 2 + (Math.random() - 0.5) * (o.spread || Math.PI * 1.3);
        const sp = (300 + Math.random() * 700) * k * (o.power || 1);
        parts.push({
          x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp,
          w: (7 + Math.random() * 8) * k, h: (5 + Math.random() * 6) * k,
          rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 14, c: colors[i % colors.length], life: 2.2 + Math.random() * 1.4
        });
      }
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
    }
    return { size, burst, at(el, n, o) { const r = el.getBoundingClientRect(); burst(n, Object.assign({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, o)); } };
  })();

  /* ── Guirlande ── */
  function buildLights() {
    const colors = ["#ff4d4d", "#ffd24d", "#4dd17a", "#4da6ff", "#ff8ad1"];
    const n = clamp(Math.round(window.innerWidth / 52), 9, 36);
    let html = "";
    for (let i = 0; i < n; i++) html += '<span class="bulb" style="--c:' + colors[i % colors.length] + ";--d:" + (-(i * 0.37) % 2.4).toFixed(2) + 's"></span>';
    $("#lights").innerHTML = html;
  }

  /* ── Voix du père Noël ── */
  let duckLevel = 1;
  function setDuck(v) { duckLevel = v; A.duck(v); }
  function frenchVoice() {
    if (!("speechSynthesis" in window)) return null;
    const voices = window.speechSynthesis.getVoices().filter((v) => /^fr/i.test(v.lang));
    return voices.find((v) => /fr[-_]CA/i.test(v.lang)) || voices[0] || null;
  }
  function say(text) {
    const voice = S.voice && frenchVoice();
    if (!voice) return;
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice; u.lang = voice.lang; u.pitch = 0.45; u.rate = 0.92; u.volume = 1;
    A.duck(0.25);
    u.onend = u.onerror = () => A.duck(duckLevel);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  }
  function hush() { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); }
  if ("speechSynthesis" in window) window.speechSynthesis.getVoices();

  /* ═════════ Réglages ═════════ */
  const pool = () => QS.filter((q) => !S.catsOff.includes(q.c) && !S.excluded.includes(q.id));
  const parsePlayers = (text) => text.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean).slice(0, 60);
  const usedIds = () => store.get("used", []).filter((id) => QBY[id]);

  function groupByCat(list, used) {
    const by = {};
    for (const c of CATS) {
      const l = shuffle(list.filter((q) => q.c === c.id));
      l.sort((a, b) => used.has(a.id) - used.has(b.id));   // les cartes jamais jouées d'abord
      if (l.length) by[c.id] = l;
    }
    return by;
  }
  /* Répartit n cartes entre les catégories, au prorata de leur taille (plus fort reste). */
  function quotas(by, n) {
    const ids = Object.keys(by);
    const total = ids.reduce((s, k) => s + by[k].length, 0);
    n = Math.min(n, total);
    const q = {}, rest = [];
    let sum = 0;
    for (const k of ids) {
      const exact = total ? by[k].length * n / total : 0;
      q[k] = Math.floor(exact); sum += q[k]; rest.push([exact - q[k], k]);
    }
    rest.sort((a, b) => b[0] - a[0]);
    for (let i = 0; sum < n; i = (i + 1) % rest.length) {
      const k = rest[i][1];
      if (q[k] < by[k].length) { q[k]++; sum++; }
    }
    return q;
  }
  const kind = (q) => q.t || "quiz";

  /* Ordre d'une manche : le moins possible de cartes « spéciales » de même genre côte à côte,
     un défi en finale s'il y en a un, et jamais un « Qui parmi nous » (sans point) en dernier. */
  function arrange(list) {
    let best = list, bestCost = Infinity;
    for (let n = 0; n < 14; n++) {
      const cand = shuffle(list);
      let cost = 0;
      for (let i = 1; i < cand.length; i++) if (kind(cand[i]) !== "quiz" && kind(cand[i]) === kind(cand[i - 1])) cost++;
      if (kind(cand[0]) === "defi") cost += 0.5;
      if (cost < bestCost) { best = cand; bestCost = cost; }
    }
    const last = best.length - 1;
    let swap = best.findIndex((q) => kind(q) === "defi");
    if (swap < 0 && kind(best[last]) === "qui") swap = best.findIndex((q) => kind(q) !== "qui");
    if (swap >= 0 && swap !== last) [best[swap], best[last]] = [best[last], best[swap]];
    return best;
  }
  function buildDeck() {
    const used = new Set(S.avoidUsed ? usedIds() : []);
    const by = groupByCat(pool(), used);
    const rounds = [];
    if (S.thematic) {
      const order = shuffle(Object.keys(by)), times = {};
      for (let r = 0; r < S.rounds; r++) {
        const avail = order.filter((k) => by[k].length);
        if (!avail.length) break;
        avail.sort((a, b) => (times[a] || 0) - (times[b] || 0) || (by[a].length >= S.per ? 0 : 1) - (by[b].length >= S.per ? 0 : 1));
        const k = avail[0];
        times[k] = (times[k] || 0) + 1;
        const qs = by[k].splice(0, S.per);
        while (qs.length < S.per) {              // catégorie trop petite : on complète avec les autres
          const other = shuffle(Object.keys(by).filter((x) => by[x].length))[0];
          if (!other) break;
          qs.push(by[other].shift());
        }
        rounds.push({ cat: k, qs: arrange(qs) });
      }
    } else {
      const q = quotas(by, S.rounds * S.per), picked = [];
      for (const k of shuffle(Object.keys(by))) picked.push(...by[k].slice(0, q[k]));
      const R = Math.min(S.rounds, Math.ceil(picked.length / S.per));
      for (let r = 0; r < R; r++) rounds.push({ cat: null, qs: [] });
      picked.forEach((item, i) => rounds[i % R].qs.push(item));   // distribuées comme des cartes : chaque manche a le même mélange
      for (const rd of rounds) rd.qs = arrange(rd.qs);
    }
    for (const rd of rounds) rd.qs = rd.qs.map((q) => (q.o ? { id: q.id, perm: shuffle([0, 1, 2, 3]) } : { id: q.id }));
    return rounds;
  }

  function renderSeg(el, options, value, onPick) {
    el.innerHTML = options.map(([v, label]) =>
      '<button type="button" role="radio" aria-checked="' + (v === value) + '" data-v="' + v + '">' + label + "</button>").join("");
    el.onclick = (e) => {
      const b = e.target.closest("button"); if (!b) return;
      const opt = options.find(([v]) => String(v) === b.dataset.v);
      $$("button", el).forEach((x) => x.setAttribute("aria-checked", x === b));
      onPick(opt[0]);
    };
  }

  function renderFormat() {
    $("#presets").innerHTML = PRESETS.map(([r, p]) =>
      '<button type="button" data-r="' + r + '" data-p="' + p + '" class="' + (S.rounds === r && S.per === p ? "on" : "") + '">' +
      r + " × " + p + "<small>" + r * p + " questions</small></button>").join("");
    $$(".stepper").forEach((st) => {
      const key = st.dataset.key, min = +st.dataset.min, max = +st.dataset.max;
      $("output", st).textContent = S[key];
      $('[data-d="-1"]', st).disabled = S[key] <= min;
      $('[data-d="1"]', st).disabled = S[key] >= max;
    });
    renderSummary();
  }
  function renderSummary() {
    const list = pool(), want = S.rounds * S.per, n = Math.min(want, list.length);
    const used = new Set(S.avoidUsed ? usedIds() : []);
    const by = groupByCat(list, used), q = quotas(by, want);
    let nQuiz = 0, secs = 0;
    const extra = [];
    for (const k of Object.keys(q)) {
      const sample = by[k][0], t = kind(sample);
      if (t === "quiz") { nQuiz += q[k]; secs += q[k] * ((S.timer || 20) + 35); }
      else if (q[k]) {
        secs += q[k] * (t === "emoji" ? (S.timer || 20) + 30 : t === "qui" ? 50 : 150);
        extra.push(t === "emoji" ? plural(q[k], "énigme") : t === "qui" ? q[k] + " « Qui parmi nous »" : plural(q[k], "défi"));
      }
    }
    const R = Math.min(S.rounds, Math.ceil(n / S.per)) || 0;
    let html = plural(n, "question") + " en " + plural(R, "manche") + ", environ " + Math.max(5, Math.round(secs / 300) * 5) + " minutes.";
    if (!S.thematic && extra.length && n) html += "<br><small>Le mélange : " + [nQuiz ? plural(nQuiz, "question") + " de quiz" : ""].concat(extra).filter(Boolean).join(", ") + ".</small>";
    if (list.length < want) html += '<span class="warn">Les catégories choisies ne contiennent que ' + plural(list.length, "question") + " : la partie sera plus courte.</span>";
    else {
      const fresh = list.filter((x) => !used.has(x.id)).length;
      if (S.avoidUsed && fresh < n) html += "<br><small>Il reste " + plural(fresh, "question") + " jamais " + (fresh > 1 ? "jouées" : "jouée") + " : quelques-unes reviendront.</small>";
    }
    $("#summary").innerHTML = html;
    $("#start").disabled = !n;
  }
  function renderCats() {
    $("#cats").innerHTML = CATS.map((c) => {
      const count = QS.filter((q) => q.c === c.id && !S.excluded.includes(q.id)).length;
      return '<label class="cat" style="--c:' + c.color + '"><input type="checkbox" data-cat="' + c.id + '"' + (S.catsOff.includes(c.id) ? "" : " checked") + ">" +
        '<span class="box"><span class="ic">' + c.icon + '</span><span class="nm">' + esc(c.name) + '</span><span class="ct">' + count + "</span></span></label>";
    }).join("");
    renderCatGroups();
  }
  function renderCatGroups() {
    $("#materiel").hidden = S.catsOff.includes("defi");
    $("#cat-groups").innerHTML = CAT_GROUPS.map(([label, ids], i) => {
      const on = ids ? CATS.every((c) => ids.includes(c.id) !== S.catsOff.includes(c.id)) : !S.catsOff.length;
      return '<button type="button" data-g="' + i + '" class="' + (on ? "on" : "") + '">' + label + "</button>";
    }).join("");
  }
  function renderTeams() {
    $("#phones-row").hidden = !PHONES_OK;
    $("#phones-hint").hidden = !S.phones;
    $("#scoring-row").hidden = S.phones;
    $("#teams-zone").hidden = !S.scoring || S.phones;
    const names = parsePlayers(S.players), n = names.length, t = S.teamCount;
    let msg;
    if (!n) msg = "Aucun nom pour l'instant : les équipes porteront seulement leur nom.";
    else if (n < t) msg = plural(n, "joueur") + " : il en faut au moins un par équipe.";
    else {
      const lo = Math.floor(n / t), hi = Math.ceil(n / t);
      msg = plural(n, "joueur") + " → " + t + " équipes de " + (lo === hi ? lo : lo + " ou " + hi) + ".";
    }
    $("#players-count").textContent = msg;
    $("#team-names").innerHTML = Array.from({ length: t }, (_, i) =>
      '<label class="tn" style="--c:' + TEAM_COLORS[i] + '"><span class="dot">' + TEAM_EMOJI[i] + "</span>" +
      '<input type="text" data-i="' + i + '" maxlength="26" value="' + esc(S.teamNames[i]) + '" aria-label="Nom de l\'équipe ' + (i + 1) + '"></label>').join("");
    $("#draw").disabled = n < t;
    $("#draw").textContent = drawn ? "🎲 Rebrasser les équipes" : "🎲 Former les équipes au hasard";
    $("#draw-preview").innerHTML = !drawn ? "" : drawn.map((members, i) =>
      '<div class="tcard" style="--c:' + TEAM_COLORS[i] + ";animation-delay:" + i * 0.08 + 's"><h3>' + TEAM_EMOJI[i] + " " + esc(S.teamNames[i] || TEAM_NAMES[i]) + "</h3><ul>" +
      members.map((m) => "<li>" + esc(m) + "</li>").join("") + "</ul></div>").join("");
  }
  function drawTeams(names, count) {
    const teams = Array.from({ length: count }, () => []);
    const off = Math.floor(Math.random() * count);
    shuffle(names).forEach((name, i) => teams[(i + off) % count].push(name));
    return teams;
  }
  function renderUsed() {
    const n = usedIds().length;
    $("#used-count").textContent = n ? plural(n, "question") + " déjà " + (n > 1 ? "jouées" : "jouée") + " sur cet appareil" : "aucune question jouée pour l'instant";
    $("#used-reset").hidden = !n;
  }
  function bankText(q) {
    const t = kind(q);
    if (t === "emoji") return "<b>" + q.e + " <small>(" + q.k.toLowerCase() + ")</small></b><span>→ " + esc(q.a) + "</span>";
    if (t === "qui") return "<b>Qui parmi nous " + esc(q.q) + "</b>";
    if (t === "defi") return "<b>" + esc(q.q) + (q.s ? " <small>(" + q.s + " s)</small>" : "") + "</b><span>" + esc(q.d) + (q.m ? " Matériel : " + esc(q.m) + "." : "") + "</span>";
    if (hasFlag(q)) return '<b><span class="mini-flag">' + flagHtml(q.f) + "</span> " + esc(q.q) + "</b><span>→ " + esc(q.o[0]) + "</span>";
    return "<b>" + esc(q.q) + "</b><span>→ " + esc(q.o[0]) + "</span>";
  }
  function renderBank() {
    const used = new Set(usedIds());
    $("#bank-list").innerHTML = CATS.map((c) => {
      const list = QS.filter((q) => q.c === c.id);
      return "<h3>" + c.icon + " " + esc(c.name) + " <small>(" + list.length + ")</small></h3>" + list.map((q) => {
        const off = S.excluded.includes(q.id);
        return '<label class="bq' + (off ? " off" : "") + '"><input type="checkbox" data-id="' + q.id + '"' + (off ? "" : " checked") + ">" +
          '<span class="t">' + bankText(q) + "</span>" + (used.has(q.id) ? '<span class="used">jouée</span>' : "") + "</label>";
      }).join("");
    }).join("");
  }
  function refreshResume() {
    const saved = store.get("game", null);
    const ok = saved && saved.v === 1 && !saved.done && (saved.pos > 0 || saved.phones) && saved.rounds.every((rd) => rd.qs.every((e) => QBY[e.id]));
    $("#resume").hidden = !ok;
    if (!ok) return;
    const st = stepsOf(saved)[saved.pos] || {};
    let where = st.r != null ? "manche " + (st.r + 1) + (st.i != null ? ", question " + (st.i + 1) : "") : "au début";
    if (st.t === "final") where = "à la finale";
    const sc = scoresOf(saved);
    $("#resume-text").textContent = (saved.phones ? "Partie en ligne " + saved.room + ". " : "") + "Vous en étiez à : " + where + "." + (saved.teams.length ? " " + saved.teams.map((t, i) => t.name + " " + sc[i]).join(" · ") : "");
  }

  function initSetup() {
    renderFormat(); renderCats(); renderTeams(); renderUsed(); refreshResume();
    $("#thematic").checked = S.thematic; $("#phones").checked = S.phones; $("#scoring").checked = S.scoring; $("#double").checked = S.double;
    $("#sfx").checked = S.sfx; $("#voice").checked = S.voice; $("#avoidUsed").checked = S.avoidUsed;
    $("#players").value = S.players;
    $("#music").value = S.music;
    const musicLabel = () => { $("#music-val").textContent = S.music ? S.music + " %" : "coupée"; };
    musicLabel();

    $("#presets").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      S.rounds = +b.dataset.r; S.per = +b.dataset.p; saveS(); renderFormat();
    });
    setup.addEventListener("click", (e) => {
      const b = e.target.closest(".stepper button"); if (!b) return;
      const st = b.closest(".stepper"), key = st.dataset.key;
      S[key] = clamp(S[key] + +b.dataset.d, +st.dataset.min, +st.dataset.max);
      if (key === "teamCount") { drawn = null; renderTeams(); }
      saveS(); renderFormat();
    });
    $("#cats").addEventListener("change", (e) => {
      const id = e.target.dataset.cat; if (!id) return;
      if (e.target.checked) S.catsOff = S.catsOff.filter((x) => x !== id);
      else if (S.catsOff.length >= CATS.length - 1) { e.target.checked = true; return; }   // il en faut au moins une
      else S.catsOff.push(id);
      saveS(); renderCatGroups(); renderSummary();
    });
    $("#cat-groups").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      const ids = CAT_GROUPS[+b.dataset.g][1];
      S.catsOff = ids ? CATS.map((c) => c.id).filter((id) => !ids.includes(id)) : [];
      saveS(); renderCats(); renderSummary();
    });
    const toggle = (id, key, after) => $(id).addEventListener("change", (e) => { S[key] = e.target.checked; saveS(); if (after) after(); });
    toggle("#thematic", "thematic", renderSummary);
    toggle("#scoring", "scoring", renderTeams);
    toggle("#phones", "phones", renderTeams);
    toggle("#double", "double");
    toggle("#sfx", "sfx", () => { A.setSfx(S.sfx); A.play("ding"); });
    toggle("#voice", "voice", () => { if (S.voice) say("Ho! Ho! Ho! Joyeux Noël!"); else hush(); });
    toggle("#avoidUsed", "avoidUsed", renderSummary);

    $("#players").addEventListener("input", (e) => { S.players = e.target.value; drawn = null; saveS(); renderTeams(); });
    $("#team-names").addEventListener("input", (e) => {
      const i = e.target.dataset.i; if (i == null) return;
      S.teamNames[i] = e.target.value; saveS();
      const h = $$("#draw-preview h3")[i]; if (h) h.textContent = TEAM_EMOJI[i] + " " + (e.target.value.trim() || TEAM_NAMES[i]);
    });
    $("#draw").addEventListener("click", () => {
      drawn = drawTeams(parsePlayers(S.players), S.teamCount);
      A.setSfx(S.sfx); A.play("jingle");
      renderTeams();
    });

    renderSeg($("#timer"), TIMERS, S.timer, (v) => { S.timer = v; saveS(); renderSummary(); });
    renderSeg($("#theme"), THEMES, S.theme, (v) => { S.theme = v; saveS(); applyTheme(); });
    $("#music").addEventListener("input", (e) => { S.music = +e.target.value; saveS(); musicLabel(); A.setMusicVolume(S.music / 100); });
    $("#music-test").addEventListener("click", (e) => {
      if (A.musicPlaying) { A.stopMusic(); e.currentTarget.textContent = "▶ Écouter"; }
      else { A.setMusicVolume(S.music / 100); A.startMusic(); e.currentTarget.textContent = "⏸ Arrêter"; }
    });

    $("#used-reset").addEventListener("click", () => { store.del("used"); renderUsed(); renderSummary(); if ($("#bank").open) renderBank(); });
    $("#bank").addEventListener("toggle", (e) => { if (e.target.open) renderBank(); });
    $("#bank-list").addEventListener("change", (e) => {
      const id = e.target.dataset.id; if (!id) return;
      S.excluded = S.excluded.filter((x) => x !== id);
      if (!e.target.checked) S.excluded.push(id);
      e.target.closest(".bq").classList.toggle("off", !e.target.checked);
      saveS(); renderCats(); renderSummary();
    });

    $("#start").addEventListener("click", startGame);
    $("#resume-go").addEventListener("click", () => { G = store.get("game", null); if (G) play(); });
    $("#resume-drop").addEventListener("click", () => { store.del("game"); refreshResume(); });
  }
  /* ═════════ Partie ═════════ */
  function startGame() {
    const rounds = buildDeck();
    if (!rounds.length) return;
    if (S.phones && PHONES_OK) {   // les joueurs arriveront par leur téléphone : chacun pour soi
      G = { v: 1, timer: S.timer, double: S.double, teams: [], rounds, pos: 0, revealed: {}, awards: {}, adjust: [], seenTeams: false, done: false,
        phones: true, room: P.newCode(), key: P.secret(16), answers: {}, locked: null, rev: 0 };
      play();
      return;
    }
    let teams = [];
    if (S.scoring) {
      const names = parsePlayers(S.players);
      const members = drawn && drawn.length === S.teamCount ? drawn : names.length >= S.teamCount ? drawTeams(names, S.teamCount) : null;
      teams = Array.from({ length: S.teamCount }, (_, i) => ({
        name: (S.teamNames[i] || "").trim() || TEAM_NAMES[i], color: TEAM_COLORS[i], emoji: TEAM_EMOJI[i], members: members ? members[i] : []
      }));
    }
    G = { v: 1, timer: S.timer, double: S.double, teams, rounds, pos: 0, revealed: {}, awards: {}, adjust: teams.map(() => 0), seenTeams: false, done: false };
    play();
  }
  /* Une partie prête : sur la télé si ce téléphone y est connecté, sinon sur cet écran. */
  function play() {
    if (castOn()) toTv(); else enterStage();
  }

  function stepsOf(g) {
    const list = [{ t: "title" }];
    if (g.phones) list.push({ t: "lobby" });
    if (g.teams.some((t) => t.members.length)) list.push({ t: "teams" });
    g.rounds.forEach((rd, r) => {
      list.push({ t: "round", r });
      rd.qs.forEach((_, i) => list.push({ t: "q", r, i }));
      if ((g.teams.length || g.phones) && r < g.rounds.length - 1) list.push({ t: "scores", r });
    });
    list.push({ t: "final" });
    return list;
  }
  function pointsOf(g, r, i) {
    const rd = g.rounds[r], q = QBY[rd.qs[i].id], t = kind(q);
    const base = t === "qui" ? 0 : t === "defi" ? 2 : 1;
    return g.double && i === rd.qs.length - 1 && rd.qs.length > 1 ? base * 2 : base;
  }
  function scoresOf(g) {
    const s = g.adjust.slice();
    for (const key of Object.keys(g.awards)) {
      const t = g.awards[key];
      if (t >= 0 && t < s.length) { const [r, i] = key.split("-").map(Number); s[t] += pointsOf(g, r, i); }
    }
    if (g.phones && g.answers) {              // les réponses des téléphones : le point à chaque joueur qui a vu juste
      const at = {};
      g.teams.forEach((t, i) => { at[t.pid] = i; });
      for (const key of Object.keys(g.answers)) {
        if (!g.revealed[key]) continue;
        const [r, i] = key.split("-").map(Number), ent = g.rounds[r] && g.rounds[r].qs[i];
        if (!ent || !ent.perm) continue;
        const pts = pointsOf(g, r, i), picks = g.answers[key];
        for (const pid of Object.keys(picks)) if (at[pid] != null && ent.perm[picks[pid]] === 0) s[at[pid]] += pts;
      }
    }
    return s;
  }
  const scores = () => scoresOf(G);
  const cur = () => steps[G.pos];
  const saveG = () => { store.set("game", G); if (G.phones) Net.push(); castStatus(); };
  const scored = () => G.teams.length > 0 || !!G.phones;
  function markUsed(id) {
    const u = store.get("used", []);
    if (!u.includes(id)) { u.push(id); store.set("used", u); }
  }

  /* Minuteries de la diapo courante : tout est annulé quand on change de diapo. */
  let timers = [], ticker = 0, busy = false, optsDone = true, chronoStarted = false, nagged = false;
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
  function every(fn, ms) { timers.push(setInterval(fn, ms)); }
  function stopTimer() { clearInterval(ticker); ticker = 0; }
  function clearTimers() { timers.forEach((id) => { clearTimeout(id); clearInterval(id); }); timers = []; stopTimer(); }

  let wakeLock = null;
  function keepAwake() {
    if (!("wakeLock" in navigator) || stage.hidden) return;
    navigator.wakeLock.request("screen").then((l) => { wakeLock = l; }).catch(() => {});
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) keepAwake(); });
  function goFullscreen() {
    const el = document.documentElement;
    try { const p = (el.requestFullscreen || el.webkitRequestFullscreen || function () {}).call(el); if (p && p.catch) p.catch(() => {}); } catch (e) { /* refusé : tant pis */ }
  }
  function toggleFullscreen() {
    if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else goFullscreen();
  }

  function fit() {
    if (stage.hidden) return;
    const w = wrap.clientWidth, h = wrap.clientHeight;
    const portrait = w < h;
    stage.classList.toggle("portrait", portrait);
    const fs = portrait ? w / 46 : Math.min(w / 100, h / 56.25);
    slide.style.fontSize = fs + "px";
    slide.style.height = portrait ? h / fs + "em" : "";
  }

  function enterStage() {
    steps = stepsOf(G);
    G.pos = clamp(G.pos, 0, steps.length - 1);
    setup.hidden = true; tvWait.hidden = true; stage.hidden = false;
    document.body.classList.add("playing");
    $("#music-test").textContent = "▶ Écouter";
    fit(); preloadFlags(G);
    Net.start();
    A.resume(); A.setSfx(S.sfx); A.setMusicVolume(S.music / 100);
    if (S.music > 0) A.startMusic(A.indexOf("Vive le vent")); else A.stopMusic();
    updateMusicButton();
    goFullscreen(); keepAwake(); wake();
    render(1);
  }
  function quit(finished) {
    clearTimers(); hush(); A.stopMusic(); closeOverlay();
    if (finished) { G.done = true; store.del("game"); } else saveG();
    Net.stop();
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
    stage.hidden = true; setup.hidden = TV; tvWait.hidden = !TV;
    document.body.classList.remove("playing");
    slide.innerHTML = "";
    drawn = null;
    renderTeams(); renderUsed(); renderSummary(); refreshResume(); renderCast();
    window.scrollTo(0, 0);
    castStatus();
  }

  /* ── Diapos ── */
  function show(cls, html, dir) {
    slide.innerHTML = '<div class="s s-' + cls + (dir < 0 ? " back" : "") + '">' + html + "</div>";
    return slide.firstElementChild;
  }
  function render(dir) {
    clearTimers(); hush();
    busy = false; nagged = false; optsDone = true; chronoStarted = false;
    const st = cur();
    if (st.t === "title") slideTitle(dir);
    else if (st.t === "lobby") slideLobby(dir);
    else if (st.t === "teams") slideTeams(dir);
    else if (st.t === "round") slideRound(st, dir);
    else if (st.t === "q") slideQuestion(st, dir);
    else if (st.t === "scores") slideScores(st, dir);
    else slideFinal(dir);
    updateBar(); saveG();
  }

  function slideTitle(dir) {
    const n = G.rounds.reduce((s, rd) => s + rd.qs.length, 0);
    const bits = [plural(G.rounds.length, "manche"), plural(n, "question")];
    if (G.teams.length) bits.push(G.teams.length + " équipes");
    show("title", '<div class="tree">🎄</div><h1 class="h-d"><span>Quiz de party</span><span>de Noël <b>2026</b></span></h1>' +
      '<p class="sub">' + bits.join(" · ") + '</p><p class="tap">' + (TV ? "Touchez «\u00a0Commencer\u00a0» sur votre téléphone" : "Espace ou → pour commencer") + "</p>", dir);
    setDuck(1);
  }

  /* ── Téléphones : la salle d'attente ── */
  const joinUrl = () => new URL("play.html", location.href).href.split(/[?#]/)[0] + "?r=" + G.room;
  const hostUrl = () => location.href.split(/[?#]/)[0] + "?room=" + G.room + "#k=" + G.key;
  const playerChip = (t, cls) => '<span class="pl' + (cls || "") + '" style="--c:' + t.color + '"><i>' + t.emoji + "</i>" + esc(t.name) + "</span>";
  function slideLobby(dir) {
    const url = joinUrl();
    show("lobby", '<h2 class="h-d">À vos téléphones!</h2><div class="lob"><div class="lob-join"><div class="qr" id="lob-qr"></div>' +
      '<p class="lob-code">Code <b>' + G.room + '</b></p><p class="lob-url">' + esc(url.replace(/^https?:\/\//, "")) + "</p></div>" +
      '<div class="lob-who"><p class="lob-n"></p><div class="lob-grid"></div></div></div><p class="tap lob-tap"></p>', dir);
    setDuck(1);
    P.qr(url).then((svg) => { const el = $("#lob-qr"); if (el) el.innerHTML = svg; }).catch(() => {});
    fillLobby();
  }
  function fillLobby(fresh) {
    const grid = $(".lob-grid", slide); if (!grid) return;
    const n = G.teams.length;
    $(".lob-n", slide).textContent = n ? plural(n, "joueur") + (n > 1 ? " sont là" : " est là") : "En attente des joueurs…";
    grid.className = "lob-grid" + (n > 24 ? " lots" : n > 12 ? " many" : "");
    grid.innerHTML = G.teams.map((t) => playerChip(t, fresh && fresh.includes(t.pid) ? " new" : "")).join("");
    $(".lob-tap", slide).textContent = Net.status === "error" ? "Connexion à la partie en ligne impossible… nouvel essai en cours"
      : Net.status !== "open" ? "Ouverture de la salle…" : n ? (TV ? "Touchez «\u00a0Suivant\u00a0» sur le téléphone de l'animateur quand tout le monde est là" : "Espace ou → quand tout le monde est là") : "Scannez le code avec l'appareil photo de votre téléphone";
  }
  /* Des joueurs sont arrivés, ont changé de nom, ou des réponses sont entrées. */
  function phonesChanged(fresh) {
    const st = cur();
    if (fresh.length) A.play("pop", G.teams.length % 4);
    if (st.t === "lobby") fillLobby(fresh);
    else if (st.t === "q" && !busy) fillBottom();
    updateBar(); saveG();
  }
  function answersHtml(key) {
    const a = (G.answers || {})[key] || {}, tot = G.teams.length, n = G.teams.filter((t) => a[t.pid] != null).length;
    if (!tot) return '<p class="wait">Aucun joueur pour l\'instant. Code de la partie : ' + G.room + "</p>";
    return '<div class="pans"><p class="pans-n">' + (G.locked === key ? "⏰ Temps écoulé! " : n === tot ? "✅ Tout le monde a répondu! " : "📱 ") +
      "<b>" + n + "</b> / " + tot + (n > 1 ? " réponses" : " réponse") + '</p><div class="pdots' + (tot > 20 ? " many" : "") + '">' +
      G.teams.map((t) => '<span class="' + (a[t.pid] != null ? "on" : "") + '" style="--c:' + t.color + '">' + t.emoji + "</span>").join("") + "</div></div>";
  }
  function winnersHtml(key, ent) {
    const a = (G.answers || {})[key] || {}, good = ent.perm.indexOf(0), w = G.teams.filter((t) => a[t.pid] === good);
    return '<div class="pwin"><span class="ask">' + (w.length ? "✔ " + plural(w.length, "bonne réponse", "bonnes réponses") : G.teams.length ? "Personne n'a trouvé!" : "") +
      '</span><div class="pwin-l">' + w.map((t) => playerChip(t)).join("") + "</div></div>";
  }

  function slideTeams(dir) {
    const biggest = Math.max(...G.teams.map((t) => t.members.length));
    const cls = (biggest > 6 ? " dense" : "") + (G.teams.length > 3 ? " many" : "");
    const el = show("teams", '<h2 class="h-d">Les équipes</h2><div class="tcols' + cls + '">' + G.teams.map((t, i) =>
      '<div class="tcol" style="--c:' + t.color + ";animation-delay:" + i * 0.15 + 's"><div class="th"><span class="em">' + t.emoji + "</span>" + esc(t.name) + "</div><ul>" +
      t.members.map((m) => "<li>" + esc(m) + "</li>").join("") + "</ul></div>").join("") + "</div>" +
      (Object.keys(G.awards).length ? "" : '<button type="button" class="redraw">🎲 Rebrasser</button>'), dir);
    setDuck(0.8);
    const lists = $$("ul", el).map((ul) => $$("li", ul));
    if (dir < 0 || G.seenTeams || reducedMotion.matches) { lists.flat().forEach((li) => li.classList.add("in")); return; }
    let n = 0;
    A.play("drumroll", 0.8);
    for (let row = 0; row < biggest; row++) for (const list of lists) {
      const li = list[row]; if (!li) continue;
      const k = n++;
      later(() => { li.classList.add("in"); A.play("pop", k % 8); }, 900 + k * 420);
    }
    later(() => { G.seenTeams = true; saveG(); A.play("tada"); fx.burst(120); }, 900 + n * 420 + 200);
  }
  function redraw() {
    const all = shuffle(G.teams.flatMap((t) => t.members));
    const teams = drawTeams(all, G.teams.length);
    G.teams.forEach((t, i) => { t.members = teams[i]; });
    G.seenTeams = false;
    render(1);
  }

  function slideRound(st, dir) {
    const rd = G.rounds[st.r], cat = rd.cat && CBY[rd.cat], R = G.rounds.length, n = rd.qs.length;
    const lastRound = R > 1 && st.r === R - 1;
    const theme = cat ? cat.icon + " " + esc(cat.name) : lastRound ? "La grande finale" : st.r === 0 ? "C'est parti!" : "Pot-pourri des Fêtes";
    show("round", '<div class="sleigh">🦌🦌🦌🛷</div><div class="kick">Manche</div><div class="orn"><span>' + (st.r + 1) + '</span></div>' +
      '<h2 class="theme">' + theme + '</h2><p class="sub">' + plural(n, "question") +
      (G.double && scored() && n > 1 ? " · <b>la dernière compte double!</b>" : "") + "</p>", dir);
    setDuck(1);
    if (dir > 0) {
      A.play("jingle");
      later(() => say("Ho! Ho! Ho! " + (lastRound ? "Dernière manche!" : "Manche " + (st.r + 1) + "!") + (cat ? " " + cat.name.replace("…", "") + "." : "")), 500);
    }
  }

  const ASK = { Pays: "Quel <b>pays</b> se cache derrière ces émojis?", Film: "Quel <b>film</b> se cache derrière ces émojis?", Expression: "Quelle <b>expression</b> se cache derrière ces émojis?" };
  const AFTER_QUI = [
    "La personne la plus pointée a 15 secondes pour se défendre!",
    "L'élu ou l'élue nous doit une anecdote.",
    "Les accusés ont le droit de protester. Ça ne changera rien."
  ];
  const RING = 276.46;   // circonférence de l'anneau de la minuterie (r = 44)

  function qInfo(st) {
    const rd = G.rounds[st.r], ent = rd.qs[st.i], q = QBY[ent.id];
    return { rd, ent, q, type: kind(q), key: st.r + "-" + st.i, pts: pointsOf(G, st.r, st.i), cat: CBY[q.c] };
  }
  function miniScores() {
    if (!G.teams.length || G.teams.length > 4) return "";
    const sc = scores();
    return '<div class="mini">' + G.teams.map((t, i) => '<span style="--c:' + t.color + '" data-t="' + i + '">' + t.emoji + " <b>" + sc[i] + "</b></span>").join("") + "</div>";
  }

  function slideQuestion(st, dir) {
    const { rd, ent, q, type, key, pts, cat } = qInfo(st);
    const rev = !!G.revealed[key];
    const secs = type === "defi" ? q.s || 0 : type === "qui" ? 0 : G.timer;
    const isLast = st.i === rd.qs.length - 1 && rd.qs.length > 1 && G.double;
    let bonus = "";
    if (scored()) {
      if (pts === 0) bonus = '<span class="chip">Pour le plaisir, sans point</span>';
      else if (type === "defi") bonus = '<span class="chip bonus">★ ' + (isLast ? "Défi double : " : "Défi : ") + pts + " points</span>";
      else if (isLast) bonus = '<span class="chip bonus">★ Compte double</span>';
    }
    let html = '<div class="q-top"><span class="chip cat" style="--c:' + cat.color + '">' + cat.icon + " " + esc(cat.name) + "</span>" +
      '<span class="chip num">' + (G.rounds.length > 1 ? "Manche " + (st.r + 1) + " · " : "") + (st.i + 1) + " / " + rd.qs.length + "</span>" + bonus +
      '<span class="grow"></span>' + miniScores() +
      (secs ? '<div class="timer"><svg viewBox="0 0 100 100"><circle class="tb" cx="50" cy="50" r="44"/><circle class="tf" cx="50" cy="50" r="44" stroke-dasharray="' + RING + '" stroke-dashoffset="0"/></svg><b>' + secs + "</b></div>" : "") + "</div>";

    if (type === "quiz") {
      const len = q.q.length, longest = Math.max(...q.o.map((o) => o.length));
      html += (hasFlag(q) ? '<div class="q-flag"><h2 class="q-ask">' + esc(q.q) + '</h2><div class="flag">' + flagHtml(q.f) + "</div></div>"
        : '<h2 class="q-text ' + (len <= 60 ? "z1" : len <= 110 ? "z2" : len <= 160 ? "z3" : "z4") + '">' + esc(q.q) + "</h2>") +
        '<div class="opts ' + (longest <= 26 ? "t1" : longest <= 44 ? "t2" : "t3") + '">' + ent.perm.map((src, k) =>
          '<div class="opt o' + k + (src === 0 ? " good" : " bad") + '"><span class="ltr">' + "ABCD"[k] + '</span><span class="txt">' + esc(q.o[src]) + '</span><span class="mark">' + (src === 0 ? "✔" : "") + "</span></div>").join("") + "</div>";
    } else if (type === "emoji") {
      const count = Array.from(q.e.replace(/[\uFE0F\u200D]/g, "")).length;
      html += '<div class="zone e-zone"><p class="e-ask">' + ASK[q.k] + '</p><div class="e-str ' + (count <= 3 ? "n3" : count === 4 ? "n4" : "n5") + '">' + q.e + "</div>" +
        '<div class="e-ans"><span>' + esc(q.a) + "</span></div></div>";
    } else if (type === "qui") {
      html += '<div class="zone w-zone"><p class="w-kick">👉 Qui parmi nous…</p><h2 class="w-text ' + (q.q.length > 62 ? "long" : "") + '">…' + esc(q.q) + '</h2><div class="w-count"></div></div>';
    } else {
      html += '<div class="zone d-zone"><p class="d-kick">🎯 Défi!</p><h2 class="d-title h-d">' + esc(q.q) + '</h2><p class="d-desc">' + esc(q.d) + "</p>" +
        (q.m ? '<p class="d-mat">🧰 Matériel : ' + esc(q.m) + "</p>" : "") +
        (q.s ? '<button type="button" class="chrono">⏱ Lancer le chrono · ' + q.s + " s</button>" : "") + "</div>";
    }
    html += '<div class="q-bottom"></div>';

    const shut = !!G.phones && G.locked === key;   // le temps était déjà écoulé (reprise, ou un autre appareil anime aussi)
    const el = show("q k-" + type + (rev ? " revealed instant" : dir < 0 || shut ? " instant" : ""), html, dir);
    setDuck(0.45);
    fillBottom();
    if (rev || dir < 0 || shut) return;

    A.play("whoosh");
    if (type === "quiz") {
      optsDone = false;
      $$(".opt", el).forEach((o, k) => later(() => { o.classList.add("in"); A.play("pop", k); }, 1000 + k * 550));
      later(finishOpts, 1000 + 3 * 550 + 500);
    } else if (type === "emoji") {
      later(() => A.play("pop", 3), 450);
      later(() => startTimer(secs), 1200);
    }
  }
  function finishOpts() {
    if (optsDone) return;
    optsDone = true;
    $$(".opt", slide).forEach((o) => o.classList.add("in"));
    startTimer(G.timer);
  }
  function startTimer(secs) {
    const el = $(".timer", slide);
    stopTimer();
    if (!el || !secs) return;
    const ring = $(".tf", el), num = $("b", el);
    let left = secs;
    el.classList.remove("low", "over");
    num.textContent = left;
    ring.style.transition = "none"; ring.style.strokeDashoffset = 0; ring.getBoundingClientRect(); ring.style.transition = "";
    ring.style.strokeDashoffset = RING / secs;
    ticker = setInterval(() => {
      left--;
      ring.style.strokeDashoffset = Math.min(RING, RING * (secs - left + 1) / secs);
      if (left <= 0) {
        stopTimer();
        el.classList.remove("low"); el.classList.add("over"); num.textContent = "⏰";
        A.play("timeup");
        if (G.phones && cur().t === "q") {       // les téléphones ne peuvent plus répondre
          const info = qInfo(cur());
          if (info.type === "quiz" && !G.revealed[info.key]) { G.locked = info.key; fillBottom(); saveG(); return; }
        }
        const b = $(".q-bottom", slide);
        if (b && !b.firstChild) b.innerHTML = '<p class="wait">Temps écoulé!</p>';
        return;
      }
      num.textContent = left;
      if (left <= 5) { el.classList.add("low"); A.play("urgent"); } else A.play("tick", left % 2);
    }, 1000);
  }
  function startChrono() {
    const st = cur(); if (st.t !== "q") return;
    const { q, type, key } = qInfo(st);
    if (type !== "defi" || !q.s || G.revealed[key]) return;
    chronoStarted = true;
    const b = $(".q-bottom", slide); if (b) b.innerHTML = "";
    const btn = $(".chrono", slide); if (btn) btn.textContent = "↺ Relancer le chrono";
    A.play("whoosh"); A.play("ding");
    startTimer(q.s);
    updateBar();
  }

  function fillBottom() {
    const st = cur(), { q, type, key, pts, ent } = qInfo(st);
    const b = $(".q-bottom", slide);
    if (!b) return;
    const byPhone = !!G.phones && type === "quiz";
    if (!G.revealed[key]) {
      b.innerHTML = byPhone ? answersHtml(key) : type === "qui" ? '<p class="wait">À trois, tout le monde pointe quelqu\'un du doigt!</p>' : "";
      return;
    }
    let html = "";
    if (type === "qui") html += '<div class="fact">' + AFTER_QUI[(st.r * 7 + st.i) % AFTER_QUI.length] + "</div>";
    else if (q.x) html += '<div class="fact">' + esc(q.x) + "</div>";
    if (byPhone) html += winnersHtml(key, ent);
    else if (G.teams.length && pts > 0) {
      const a = G.awards[key];
      html += '<div class="award' + (G.phones ? " phones" : "") + (a !== undefined ? " chosen" : "") + (G.teams.length > 2 ? " many" : "") + (G.teams.length > 4 ? " lots" : "") + '"><span class="ask">' + (type === "defi" ? "Qui remporte le défi?" : "Qui a répondu en premier?") + '</span><div class="tbs">' +
        G.teams.map((t, i) => '<button type="button" class="team-btn' + (a === i ? " on" : "") + '" data-t="' + i + '" style="--c:' + t.color + '"><kbd>' + (i + 1) + '</kbd><span class="nm">' + t.emoji + " " + esc(t.name) + "</span></button>").join("") +
        '<button type="button" class="team-btn none' + (a === -1 ? " on" : "") + '" data-t="-1"><kbd>0</kbd><span class="nm">Personne</span></button></div></div>';
    }
    b.innerHTML = html;
    const sc = scores();
    $$(".mini span", slide).forEach((sp) => { $("b", sp).textContent = sc[+sp.dataset.t]; });
  }

  function reveal() {
    const st = cur(), { q, type, key } = qInfo(st);
    const el = slide.firstElementChild;
    if (busy || G.revealed[key]) return;
    stopTimer();
    const done = (party) => {
      busy = false;
      G.revealed[key] = true; markUsed(q.id);
      el.classList.remove("suspense"); el.classList.add("revealed");
      fillBottom(); updateBar(); saveG();
      if (party) { A.play("tada"); fx.burst(150, { y: window.innerHeight * 0.62 }); }
    };
    if (type === "defi") { done(false); A.play("ding"); return; }
    busy = true;
    if (type === "qui") {
      const box = $(".w-count", el);
      $(".q-bottom", el).innerHTML = "";
      ["3", "2", "1", "Pointez! 👉"].forEach((txt, n) => later(() => {
        box.innerHTML = '<span class="' + (n === 3 ? "go" : "") + '">' + txt + "</span>";
        if (n < 3) A.play("urgent"); else { A.play("tada"); done(false); }
      }, n * 800));
      updateBar();
      return;
    }
    el.classList.add("suspense");
    A.duck(0.2); A.play("drumroll", 0.9);
    later(() => { A.duck(duckLevel); done(true); }, 950);
  }

  function award(t) {
    const st = cur(); if (st.t !== "q") return;
    const { key, pts, type } = qInfo(st);
    if (!G.revealed[key] || !G.teams.length || pts === 0 || t >= G.teams.length || (G.phones && type === "quiz")) return;
    const before = scores();
    if (G.awards[key] === t) { delete G.awards[key]; A.play("undo"); }
    else {
      G.awards[key] = t;
      A.play(t >= 0 ? "ding" : "click");
      const btn = $('.team-btn[data-t="' + t + '"]', slide);
      if (t >= 0 && btn) fx.at(btn, 50, { colors: [G.teams[t].color, "#ffffff", "#f5c451"], power: 0.7 });
    }
    const a = G.awards[key], row = $(".award", slide);
    if (row) {
      row.classList.toggle("chosen", a !== undefined);
      $$(".team-btn", row).forEach((b) => b.classList.toggle("on", +b.dataset.t === a));
    }
    const after = scores();
    $$(".mini span", slide).forEach((sp) => {
      const i = +sp.dataset.t;
      $("b", sp).textContent = after[i];
      if (after[i] !== before[i]) { sp.classList.remove("bump"); sp.getBoundingClientRect(); sp.classList.add("bump"); }
    });
    nagged = false;
    saveG();
  }

  function countUp(el, to, ms) {
    if (!to || reducedMotion.matches) { el.textContent = to; return; }
    const t0 = performance.now();
    every(() => { const k = Math.min(1, (performance.now() - t0) / ms); el.textContent = Math.round(to * k); }, 50);
    later(() => { el.textContent = to; }, ms + 80);
  }
  function slideScores(st, dir) {
    const sc = scores(), order = G.teams.map((_, i) => i).sort((a, b) => sc[b] - sc[a]);
    const title = '<h2 class="h-d">Pointage après la manche ' + (st.r + 1) + "</h2>";
    setDuck(1);
    if (!order.length) { show("scores", title + '<p class="sub">Aucun joueur pour l\'instant.</p>', dir); return; }
    const top = sc[order[0]], max = Math.max(1, top), tied = order.filter((i) => sc[i] === top).length > 1;
    const lead = '<p class="sub">' + (top === 0 ? "Tout reste à jouer!" : tied ? "Égalité en tête!" : esc(G.teams[order[0]].name) + " en tête!") + "</p>";
    if (G.phones && order.length > 5) {       // beaucoup de joueurs : un classement en colonnes
      const n = order.length;
      show("scores", title + '<div class="board' + (n > 30 ? " max" : n > 24 ? " huge" : n > 16 ? " lots" : n > 12 ? " many" : "") + '">' + order.map((i, k) => {
        const t = G.teams[i];
        return '<div class="brow' + (sc[i] === top && top > 0 ? " lead" : "") + '" style="--c:' + t.color + ";animation-delay:" + Math.min(k, 20) * 0.05 + 's"><span class="rk">' +
          (1 + sc.filter((x) => x > sc[i]).length) + '</span><span class="em">' + t.emoji + '</span><span class="nm">' + esc(t.name) + '</span><span class="pts">' + sc[i] + "</span></div>";
      }).join("") + "</div>" + lead, dir);
      if (dir > 0) A.play("jingle");
      return;
    }
    const el = show("scores", title + '<div class="rows' + (G.teams.length > 3 ? " many" : "") + '">' +
      order.map((i, n) => {
        const t = G.teams[i];
        return '<div class="srow' + (sc[i] === top && top > 0 ? " lead" : "") + '" style="--c:' + t.color + ";animation-delay:" + n * 0.12 + 's"><div class="who">' + esc(t.name) +
          "<small>" + esc(t.members.join(", ")) + '</small></div><div class="track"><div class="fill" data-w="' + sc[i] / max * 100 + '"><span>' + t.emoji + '</span></div></div><div class="pts" data-n="' + sc[i] + '">0</div></div>';
      }).join("") + "</div>" + lead, dir);
    if (dir > 0) A.play("jingle");
    later(() => {
      $$(".fill", el).forEach((f) => { f.style.width = f.dataset.w + "%"; });
      $$(".pts", el).forEach((p) => countUp(p, +p.dataset.n, 1300));
    }, 350);
  }

  function slideFinal(dir) {
    setDuck(1);
    const finale = () => {
      busy = false;
      let html;
      if (!G.teams.length) {
        html = '<div class="cup">🎄</div><h2 class="win">Joyeux Noël!</h2><p class="who">Merci d\'avoir joué.</p><p class="bye">Et bonne année 2027! 🥂</p>';
      } else {
        const sc = scores(), top = Math.max(...sc);
        const winners = G.teams.filter((_, i) => sc[i] === top), others = G.teams.map((t, i) => [t, sc[i]]).filter((x) => x[1] !== top).sort((a, b) => b[1] - a[1]);
        const names = winners.map((t) => esc(t.name));
        const members = winners.flatMap((t) => t.members);
        html = '<div class="cup">🏆</div><p class="sub kick">' + (winners.length > 1 ? "Égalité!" : "Victoire!") + '</p><h2 class="win' + (winners.length > 1 ? " tie" : "") + '">' +
          (names.length > 1 ? names.slice(0, -1).join(", ") + " et " + names[names.length - 1] : names[0]) + '</h2><p class="who">' +
          (members.length ? esc(members.join(", ")) + " · " : "") + plural(top, "point") + "</p>" +
          (others.length ? '<div class="rest' + (others.length > 14 ? " lots" : others.length > 5 ? " many" : "") + '">' + others.map(([t, s]) => '<span style="--c:' + t.color + '">' + t.emoji + " " + esc(t.name) + " · " + s + "</span>").join("") + "</div>" : "") +
          '<p class="bye">Joyeux Noël et bonne année 2027! 🎄</p>';
      }
      show("final", html, 1);
      A.play("fanfare");
      fx.burst(220);
      every(() => fx.burst(70, { x: Math.random() * window.innerWidth, y: window.innerHeight * (0.25 + Math.random() * 0.3), power: 0.8 }), 1100);
      G.done = true; saveG(); updateBar();
    };
    if (dir < 0 || G.done || !G.teams.length) { finale(); return; }
    busy = true;
    show("final", '<div class="cup">🥁</div><h2 class="h-d">Et la victoire va à…</h2>', dir);
    A.duck(0.2); A.play("drumroll", 2.2);
    later(() => { A.duck(1); finale(); }, 2300);
  }

  /* ── Navigation ── */
  function nag() {
    const ask = $(".award .ask", slide); if (!ask) return;
    ask.classList.remove("nag"); ask.getBoundingClientRect(); ask.classList.add("nag");
    A.play("urgent");
  }
  function next() {
    if (busy) return;
    const st = cur();
    if (st.t === "q") {
      const { q, type, key, pts } = qInfo(st);
      if (!G.revealed[key]) {
        if (type === "quiz" && !optsDone) { finishOpts(); return; }
        if (type === "defi" && q.s && !chronoStarted) { startChrono(); return; }
        reveal(); return;
      }
      if (G.teams.length && pts > 0 && G.awards[key] === undefined && !nagged && !(G.phones && type === "quiz")) { nagged = true; nag(); return; }   // un rappel, puis on laisse passer
    }
    if (st.t === "final") { quit(true); return; }
    G.pos++; render(1);
  }
  function prev() {
    if (G.pos === 0) return;
    G.pos--; render(-1);
  }
  function updateBar() {
    const st = cur(), btn = $("#btn-next");
    let label = "Suivant ▶";
    if (st.t === "title") label = "Commencer ▶";
    else if (st.t === "final") label = "Terminer 🎁";
    else if (st.t === "q") {
      const { q, type, key } = qInfo(st);
      if (!G.revealed[key]) label = type === "qui" ? "3, 2, 1… 👉" : type === "defi" ? (q.s && !chronoStarted ? "Chrono ⏱" : "Gagnant 🏅") : "Révéler ✨";
    }
    btn.textContent = label;
    $('[data-act="scores"]', stage).hidden = !G.teams.length;
    castStatus();
  }

  /* ═════════ Partie en ligne (téléphones) ═════════
     La partie est enregistrée dans la base à chaque changement, avec ce que les téléphones doivent afficher.
     Les joueurs et leurs réponses en reviennent ; un autre navigateur qui anime la même salle suit le mouvement. */
  function phoneView() {
    const st = cur(), sc = scores(), v = { phase: st.t, room: G.room, seq: G.rev || 0, scores: {} };   // seq : pour écarter un signal arrivé en retard
    G.teams.forEach((t, i) => { v.scores[t.pid] = sc[i]; });
    if (st.r != null) { v.round = st.r + 1; v.rounds = G.rounds.length; }
    if (st.t === "q") {
      const { rd, ent, q, type, key, pts, cat } = qInfo(st);
      Object.assign(v, { n: st.i + 1, total: rd.qs.length, cat: cat.icon + " " + cat.name, key, pts });
      if (type === "quiz") {
        const rev = !!G.revealed[key];
        Object.assign(v, { phase: rev ? "reveal" : "question", q: q.q, opts: ent.perm.map((src) => q.o[src]), locked: G.locked === key });
        if (q.f && FLAG_CODES[q.f]) v.flag = FLAG_CODES[q.f];
        if (rev) { v.good = ent.perm.indexOf(0); v.fact = q.x || ""; }      // la bonne réponse ne part qu'à la révélation
      } else {
        Object.assign(v, { phase: "watch", kind: type, text: type === "emoji" ? q.e : type === "qui" ? "Qui parmi nous… " + q.q : q.q });
      }
    }
    if (G.done) v.phase = "final";
    if (v.phase === "scores" || v.phase === "final") {
      v.top = G.teams.map((t, i) => ({ name: t.name, avatar: t.emoji, score: sc[i] })).sort((a, b) => b.score - a.score).slice(0, 5);
    }
    return v;
  }

  const Net = (function () {
    const me = P ? P.secret(6) : "";
    let ch = null, poll = 0, pushTimer = 0, retryTimer = 0, active = false, opened = false, opening = false, saving = false, dirty = false, pulling = false;
    let lastGame = "", lastView = "";
    const api = { status: "off", start, stop, push, pull };
    const gameJson = (g) => JSON.stringify(g, (k, v) => (k === "rev" ? undefined : v));
    function setStatus(s) {
      if (api.status === s) return;
      api.status = s;
      if (active && cur() && cur().t === "lobby") fillLobby();
    }
    function listen() {
      if (ch) ch.close();
      ch = P.channel(G.room, { ping: () => pull(), game: (m) => { if (m.from !== me) follow(); } });
    }
    function start() {
      if (!G.phones || !PHONES_OK) return;
      active = true; opened = false; opening = false; saving = false; dirty = false; lastGame = lastView = ""; api.status = "off";
      listen();
      clearInterval(poll);
      poll = setInterval(() => { if (!document.hidden) { pull(); if (!opened) open(); } }, 4000);
      open();
    }
    /* Ouvre la salle (ou la retrouve). Si la base en garde une version plus avancée, c'est elle qu'on reprend. */
    function open() {
      if (!active || opening || opened) return;
      opening = true; setStatus("connecting");
      const code = G.room;
      P.rpc("quiz_load", { p_code: code, p_key: G.key }).then((g) => {
        if (!active || G.room !== code) return null;
        if (usable(g) && (g.rev || 0) > (G.rev || 0)) take(g);
        return P.rpc("quiz_open", { p_code: code, p_key: G.key, p_game: G, p_view: phoneView() });
      }).then((r) => {
        opening = false;
        if (!active || G.room !== code || r == null) return;
        if (r === "taken") {                       // ce code sert déjà à une autre partie : on en tire un autre
          G.room = P.newCode(); store.set("game", G);
          listen();
          if (cur().t === "lobby") render(1);
          open();
          return;
        }
        opened = true; lastGame = gameJson(G); lastView = JSON.stringify(phoneView());
        setStatus("open");
        ch.send("view", phoneView());
        pull();
      }).catch(() => {
        opening = false;
        if (!active) return;
        setStatus("error");
        clearTimeout(retryTimer); retryTimer = setTimeout(open, 4000);
      });
    }
    function push() { if (!active) return; clearTimeout(pushTimer); pushTimer = setTimeout(flush, 100); }
    function flush() {
      clearTimeout(pushTimer);
      if (!active || !opened) return;
      if (saving) { dirty = true; return; }       // un enregistrement à la fois, pour qu'ils arrivent dans l'ordre
      const gj = gameJson(G), moved = gj !== lastGame, code = G.room;
      if (!moved && JSON.stringify(phoneView()) === lastView) return;
      G.rev = (G.rev || 0) + 1; store.set("game", G);
      const view = phoneView();
      lastGame = gj; lastView = JSON.stringify(view); saving = true;
      P.rpc("quiz_save", { p_code: code, p_key: G.key, p_game: G, p_view: view }).then((ok) => {
        saving = false;
        if (!active || G.room !== code) return;
        if (ok === false) { opened = false; open(); return; }   // la salle a disparu de la base : on la rouvre
        setStatus("open");
        ch.send("view", view);
        if (moved) ch.send("game", { from: me });
        if (view.phase === "reveal") pull();      // les réponses arrivées à la dernière seconde
        if (dirty) { dirty = false; flush(); }
      }).catch(() => {
        saving = false; lastGame = lastView = "";
        if (!active) return;
        setStatus("error");
        clearTimeout(retryTimer); retryTimer = setTimeout(flush, 3000);
      });
    }
    /* Les joueurs inscrits et leurs réponses. */
    function pull() {
      if (!active || !opened || pulling) return;
      pulling = true;
      const code = G.room;
      P.rpc("quiz_host_state", { p_code: code, p_key: G.key }).then((s) => {
        pulling = false;
        if (!active || G.room !== code || !s) return;
        const fresh = [];
        let changed = false;
        (s.players || []).forEach((p) => {
          const name = P.cleanName(p.name) || "Joueur", avatar = P.cleanAvatar(p.avatar);
          const t = G.teams.find((x) => x.pid === p.id);
          if (!t) {
            G.teams.push({ pid: p.id, name, emoji: avatar, color: P.COLORS[G.teams.length % P.COLORS.length], members: [] });
            G.adjust.push(0); fresh.push(p.id); changed = true;
          } else if (t.name !== name || t.emoji !== avatar) { t.name = name; t.emoji = avatar; changed = true; }
        });
        const answers = s.answers || {};
        const count = (a) => Object.keys(a).reduce((n, k) => n + Object.keys(a[k]).length, 0);
        if (count(answers) !== count(G.answers || {})) { G.answers = answers; changed = true; }
        if (changed) phonesChanged(fresh);
      }).catch(() => { pulling = false; });
    }
    const usable = (g) => !!(g && g.v === 1 && g.phones && Array.isArray(g.rounds) && g.rounds.every((rd) => rd.qs.every((e) => QBY[e.id])));
    /* Un autre appareil a fait avancer la partie : on la relit et on se met à sa page. */
    function follow() {
      if (!active || !opened) return;
      const code = G.room;
      P.rpc("quiz_load", { p_code: code, p_key: G.key }).then((g) => {
        if (!active || G.room !== code || !usable(g) || (g.rev || 0) < (G.rev || 0) || gameJson(g) === gameJson(G)) return;
        take(g);
      }).catch(() => {});
    }
    function take(g) {
      const was = G, wasStep = steps[was.pos];
      G = g; steps = stepsOf(G); G.pos = clamp(G.pos, 0, steps.length - 1);
      store.set("game", G);
      lastGame = gameJson(G); lastView = JSON.stringify(phoneView());
      if (stage.hidden) return;
      const st = cur();
      if (was.pos === G.pos && wasStep && wasStep.t === st.t && st.t === "q") {
        const { key } = qInfo(st);
        if (!!was.revealed[key] === !!G.revealed[key]) {     // même diapo : on ne rejoue pas l'entrée de la question
          if (G.locked === key && was.locked !== key) stopTimer();
          fillBottom(); updateBar();
          return;
        }
      }
      render(G.pos >= was.pos ? 1 : -1);
    }
    function stop() {
      if (!active) return;
      clearTimeout(pushTimer); clearTimeout(retryTimer); clearInterval(poll);
      active = false;
      const c = ch; ch = null;
      const done = () => setTimeout(() => { if (c) c.close(); }, 600);
      if (!opened) { done(); return; }
      const view = phoneView();
      P.rpc("quiz_save", { p_code: G.room, p_key: G.key, p_game: G, p_view: view }).then(() => { if (c) c.send("view", view); }).catch(() => {}).then(done);
    }
    document.addEventListener("visibilitychange", () => { if (!document.hidden && active) { pull(); follow(); } });
    return api;
  })();

  /* Un lien d'animateur (?room=CODE#k=clé) : on va chercher la partie en ligne pour la reprendre sur cet appareil. */
  function adoptHostLink() {
    const room = /[?&]room=([A-Za-z]{4})(?:&|$)/.exec(location.search), key = /[#&]k=([0-9a-f]{16,64})/.exec(location.hash);
    if (!room || !key) return;
    history.replaceState(null, "", location.pathname);     // la clé ne reste ni dans la barre d'adresse ni dans l'historique
    if (!PHONES_OK) return;
    P.rpc("quiz_load", { p_code: room[1].toUpperCase(), p_key: key[1] }).then((g) => {
      if (!g || g.v !== 1 || !g.phones || !stage.hidden) return;
      store.set("game", g); refreshResume();
      if (!$("#resume").hidden) $("#resume").scrollIntoView({ block: "center" });
    }).catch(() => {});
  }
  function updateMusicButton() {
    const b = $("#btn-music");
    b.textContent = A.musicPlaying ? "🔊" : "🔇";
    b.classList.toggle("off", !A.musicPlaying);
  }
  function toggleMusic() {
    if (A.musicPlaying) A.stopMusic();
    else { if (!S.music) { S.music = 50; saveS(); $("#music").value = 50; $("#music-val").textContent = "50 %"; } A.setMusicVolume(S.music / 100); A.startMusic(); A.duck(duckLevel); }
    updateMusicButton();
    castStatus();
  }

  /* ── Superpositions ── */
  let overlayKind = null;
  function closeOverlay() { overlay.hidden = true; overlay.innerHTML = ""; overlayKind = null; castStatus(); }
  function openScores() {
    if (!G.teams.length) return;
    const sc = scores();
    overlayKind = "scores";
    overlay.innerHTML = '<div class="panel" role="dialog" aria-label="Pointage"><h2>Pointage</h2>' + G.teams.map((t, i) =>
      '<div class="prow" style="--c:' + t.color + '"><span class="em">' + t.emoji + '</span><span class="nm">' + esc(t.name) + "<small>" + esc(t.members.join(", ")) + "</small></span>" +
      '<button type="button" class="adj" data-t="' + i + '" data-d="-1" aria-label="Retirer un point">−</button><span class="pts">' + sc[i] + '</span>' +
      '<button type="button" class="adj" data-t="' + i + '" data-d="1" aria-label="Ajouter un point">+</button></div>').join("") +
      '<p class="note">Les boutons + et − corrigent le pointage à la main.</p><div class="foot"><button type="button" class="btn primary" data-do="close">Fermer</button></div></div>';
    overlay.hidden = false;
    castStatus();
  }
  /* Corrige le pointage à la main : d = +1 ou −1 pour l'équipe t. */
  function adjust(t, d) {
    if (!G.teams[t] || (d !== 1 && d !== -1) || scores()[t] + d < 0) return;
    G.adjust[t] += d; saveG(); A.play(d > 0 ? "ding" : "undo");
    const sc = scores();
    $$(".prow .pts", overlay).forEach((p, i) => { p.textContent = sc[i]; });
    $$(".mini span", slide).forEach((sp) => { $("b", sp).textContent = sc[+sp.dataset.t]; });
  }
  function openMenu() {
    overlayKind = "menu";
    overlay.innerHTML = '<div class="panel" role="dialog" aria-label="Menu"><h2>Pause</h2><div class="menu">' +
      '<button type="button" class="btn primary" data-do="close">Reprendre</button>' +
      (G.teams.length ? '<button type="button" class="btn" data-do="scores">🏆 Pointage</button>' : "") +
      '<button type="button" class="btn" data-do="music">' + (A.musicPlaying ? "🔇 Couper la musique" : "🔊 Remettre la musique") + "</button>" +
      '<button type="button" class="btn" data-do="full">⛶ Plein écran</button>' +
      (!TV && C && (C.state === "idle" || C.state === "on") ? '<button type="button" class="btn" data-do="cast">📺 Continuer sur la télé</button>' : "") +
      (G.phones ? '<button type="button" class="btn" data-do="join">📱 Faire entrer un joueur</button><button type="button" class="btn" data-do="remote">🔗 Animer depuis un autre appareil</button>' : "") +
      '<button type="button" class="btn danger" data-do="quit">Quitter la partie</button></div>' +
      '<p class="note">La partie est sauvegardée : vous pourrez la reprendre.</p></div>';
    overlay.hidden = false;
  }
  function openLink(kind) {
    const host = kind === "remote", url = host ? hostUrl() : joinUrl();
    overlayKind = "link";
    overlay.innerHTML = '<div class="panel link" role="dialog" aria-label="' + (host ? "Lien de l\'animateur" : "Rejoindre la partie") + '"><h2>' +
      (host ? "Animer depuis un autre appareil" : "Rejoindre la partie") + '</h2><div class="qr" id="link-qr"></div>' +
      (host ? '<p class="note">Scannez ce code avec l\'appareil qui servira d\'écran ou de télécommande, puis touchez « Reprendre la partie ». Gardez-le pour vous : il donne les commandes de la partie.</p>'
        : '<p class="code">Code <b>' + G.room + '</b></p><p class="note">' + esc(url.replace(/^https?:\/\//, "")) + "</p>") +
      '<div class="foot"><button type="button" class="btn primary" data-do="close">Fermer</button></div></div>';
    overlay.hidden = false;
    P.qr(url).then((svg) => { const el = $("#link-qr"); if (el) el.innerHTML = svg; }).catch(() => {});
  }
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) { closeOverlay(); return; }
    const adj = e.target.closest(".adj");
    if (adj) { adjust(+adj.dataset.t, +adj.dataset.d); return; }
    const b = e.target.closest("[data-do]"); if (!b) return;
    const act = b.dataset.do;
    if (act === "close") closeOverlay();
    else if (act === "scores") openScores();
    else if (act === "music") { toggleMusic(); closeOverlay(); }
    else if (act === "full") { toggleFullscreen(); closeOverlay(); }
    else if (act === "join" || act === "remote") openLink(act);
    else if (act === "cast") { closeOverlay(); if (castOn()) moveToTv(); else { moveOnConnect = true; C.request(); } }
    else if (act === "quit") quit(false);
  });

  /* ── Commandes ── */
  let idleTimer = 0;
  function wake() {
    stage.classList.remove("idle");
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => stage.classList.add("idle"), 3500);
  }
  stage.addEventListener("mousemove", wake);
  stage.addEventListener("touchstart", wake, { passive: true });

  $("#bar").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    b.blur();
    const act = b.dataset.act;
    if (act === "prev") prev();
    else if (act === "next") next();
    else if (act === "scores") openScores();
    else if (act === "music") toggleMusic();
    else if (act === "full") toggleFullscreen();
    else if (act === "menu") openMenu();
  });
  slide.addEventListener("click", (e) => {
    const tb = e.target.closest(".team-btn");
    if (tb) { tb.blur(); award(+tb.dataset.t); return; }
    const b = e.target.closest("button");
    if (b) { b.blur(); if (b.classList.contains("chrono")) startChrono(); else if (b.classList.contains("redraw")) redraw(); return; }
    if (cur().t !== "q" && cur().t !== "final" && cur().t !== "lobby") next();   // comme un diaporama : un clic fait avancer (sauf sur une question)
  });
  document.addEventListener("keydown", (e) => {
    if (remote && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) {   // un clavier sur la télécommande
      const k = e.key;
      if (k === " " || k === "ArrowRight" || k === "PageDown") { e.preventDefault(); if (!e.repeat) cmd("next"); }
      else if (k === "ArrowLeft" || k === "PageUp") { e.preventDefault(); if (!e.repeat) cmd("prev"); }
      else if (/^[0-9]$/.test(k)) cmd("award", { a: +k - 1 });
      else if (k.toLowerCase() === "c") cmd("chrono");
      else if (k.toLowerCase() === "m") cmd("music");
      else if (k.toLowerCase() === "p") cmd("scores");
      return;
    }
    if (stage.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (overlayKind) {
      if (k === "Escape" || (k.toLowerCase() === "p" && overlayKind === "scores")) { e.preventDefault(); closeOverlay(); }
      return;
    }
    if (k === " " || k === "Enter" || k === "ArrowRight" || k === "PageDown") { e.preventDefault(); if (!e.repeat) next(); }
    else if (k === "ArrowLeft" || k === "PageUp" || k === "Backspace") { e.preventDefault(); if (!e.repeat) prev(); }
    else if (/^[0-9]$/.test(k)) award(+k - 1);
    else if (k.toLowerCase() === "p") openScores();
    else if (k.toLowerCase() === "m") toggleMusic();
    else if (k.toLowerCase() === "f") toggleFullscreen();
    else if (k.toLowerCase() === "c") startChrono();
    else if (k === "Escape") openMenu();
  });

  /* ═════════ Télé (Chromecast) ═════════
     Diffusé sur un Chromecast, le quiz s'ouvre dans le récepteur d'Observatory (host/index.html), dans un cadre, en
     mode télé (?tv). La partie vit alors sur la télé : elle anime les diapos, joue la musique et compte les points.
     Le téléphone qui a lancé la diffusion devient la télécommande. Les messages passent par cast.js et le récepteur :
       téléphone → télé  {t: "hello"}                  redemande l'état
                         {t: "start", game, opts}     joue cette partie (opts : music, sfx, voice, theme)
                         {t: "cmd", c, a?, d?}        next, prev, award (a : l'équipe, -1 : personne), chrono, music,
                                                      scores (le pointage à l'écran), adjust (a : l'équipe, d : ±1), redraw, quit
       télé → téléphone  {t: "status", playing, game, ui}   après chaque changement ; ui : ce que la partie ne garde pas
                                                      (libellé du bouton Suivant, musique, pointage affiché…)
     Avec les téléphones des joueurs, c'est la télé qui tient la salle en ligne (Net), pas la télécommande. */
  const validGame = (g) => !!(g && g.v === 1 && Array.isArray(g.rounds) && Array.isArray(g.teams) && g.rounds.every((rd) => rd.qs.every((e) => QBY[e.id])));
  let statusTimer = 0;
  function castStatus() {
    if (!TV) return;
    clearTimeout(statusTimer);
    statusTimer = setTimeout(sendStatus, 60);
  }
  function tvPost(m) { try { parent.postMessage(Object.assign({ miapps: APP_ID }, m), location.origin); } catch (e) { /* pas de récepteur */ } }
  function sendStatus() {
    const playing = !!G && !stage.hidden, st = playing && cur();
    // Les réponses des téléphones restent sur la télé (un message Cast est limité à 64 Ko) : on envoie les points
    // et le nombre de réponses à la question en cours.
    const game = G && G.phones ? Object.assign({}, G, { answers: {} }) : G;
    let ans = null;
    if (playing && G.phones && st.t === "q") { const a = (G.answers || {})[qInfo(st).key] || {}; ans = G.teams.filter((t) => a[t.pid] != null).length; }
    tvPost({ data: { t: "status", playing, game, ui: playing ? {
      label: $("#btn-next").textContent, music: A.musicPlaying, scores: overlayKind === "scores", busy, chronoStarted, sc: scores(), ans
    } : null } });
  }
  function tvInit() {
    document.body.classList.add("tv");
    setup.hidden = true; tvWait.hidden = false;
    const url = location.href.split(/[?#]/)[0];
    $("#tvw-url").textContent = url.replace(/^https?:\/\//, "");
    P.qr(url).then((svg) => { $("#tvw-qr").innerHTML = svg; }).catch(() => { $("#tvw-qr").hidden = true; });
    window.addEventListener("message", (e) => {
      if (e.source !== window.parent || e.origin !== location.origin) return;
      const m = e.data;
      if (m && m.miapps === "cast" && m.data) onTv(m.data);
    });
    tvPost({ ready: true });
    castStatus();
  }
  function onTv(d) {
    if (d.t === "hello") castStatus();
    else if (d.t === "start") {
      if (!validGame(d.game)) return;
      if (!stage.hidden) quit(false);
      const o = d.opts || {};
      if (o.music != null) S.music = clamp(+o.music || 0, 0, 100);
      if (o.sfx != null) S.sfx = !!o.sfx;
      if (o.voice != null) S.voice = !!o.voice;
      if (THEMES.some((t) => t[0] === o.theme)) S.theme = o.theme;
      saveS(); applyTheme();
      G = d.game; store.set("game", G);
      enterStage();
    } else if (d.t === "cmd") tvCmd(d);
  }
  function tvCmd(d) {
    if (stage.hidden || !G) return;
    const c = d.c, a = Number.isInteger(d.a) ? d.a : null;
    if (c === "next" || c === "prev") { if (overlayKind) closeOverlay(); if (c === "next") next(); else prev(); }
    else if (c === "award" && a != null) award(a);
    else if (c === "chrono") startChrono();
    else if (c === "music") toggleMusic();
    else if (c === "scores") { if (overlayKind === "scores") closeOverlay(); else openScores(); }
    else if (c === "adjust" && a != null) adjust(a, d.d);
    else if (c === "redraw") { if (cur().t === "teams" && !Object.keys(G.awards).length) redraw(); }
    else if (c === "quit") quit(false);
    castStatus();
  }

  /* ── Télécommande : ce téléphone commande le quiz qui tourne sur la télé ── */
  let remote = false, tvUi = null, peek = false, peekAt = -1, moveOnConnect = false, waitGid = "", waitUntil = 0, castNote = "", remoteLock = null;
  const castOn = () => !TV && !!C && C.state === "on";
  function cmd(c, extra) {
    if (!castOn()) return;
    C.send(Object.assign({ t: "cmd", c }, extra || {}));
    if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) { /* tant pis */ }
  }
  /* Envoie la partie G à la télé, et passe en télécommande. */
  function toTv() {
    G.gid = G.gid || P.secret(4);            // pour reconnaître cette partie dans les états qui reviennent de la télé
    waitGid = G.gid; waitUntil = Date.now() + 8000;
    store.set("game", G);
    castNote = "";
    C.send({ t: "start", game: G, opts: { music: S.music, sfx: S.sfx, voice: S.voice, theme: S.theme } });
    tvUi = null;
    enterRemote();
  }
  /* La partie en cours sur cet écran continue sur la télé. */
  function moveToTv() {
    moveOnConnect = false;
    if (stage.hidden || !G) return;
    quit(false);
    toTv();
  }
  function remoteAwake() {
    if (!remote || !("wakeLock" in navigator)) return;
    navigator.wakeLock.request("screen").then((l) => { remoteLock = l; }).catch(() => {});
  }
  function enterRemote() {
    remote = true; peek = false;
    setup.hidden = true; remoteEl.hidden = false;
    document.body.classList.add("remote-on");
    window.scrollTo(0, 0);
    remoteAwake();
    renderRemote();
  }
  function leaveRemote(note) {
    if (!remote) return;
    remote = false; tvUi = null;
    remoteEl.hidden = true; setup.hidden = false;
    document.body.classList.remove("remote-on");
    if (remoteLock) { remoteLock.release().catch(() => {}); remoteLock = null; }
    castNote = note || "";
    drawn = null;
    renderTeams(); renderUsed(); renderSummary(); refreshResume(); renderCast();
    window.scrollTo(0, 0);
  }
  function onStatus(d) {
    if (waitGid) {             // une partie vient de partir : on ignore les états d'avant, le temps qu'elle arrive
      if (d.playing && d.game && d.game.gid === waitGid) waitGid = "";
      else if (Date.now() < waitUntil) return;
      else waitGid = "";
    }
    if (moveOnConnect) { if (!stage.hidden) { moveToTv(); return; } moveOnConnect = false; }
    if (!stage.hidden) return;   // cette page joue sa propre partie : on n'y touche pas
    const g = validGame(d.game) ? d.game : null;
    if (g) {
      store.set("game", g);      // pour la reprendre ici si la diffusion s'arrête
      for (const key of Object.keys(g.revealed || {})) {
        const [r, i] = key.split("-").map(Number), ent = g.rounds[r] && g.rounds[r].qs[i];
        if (ent) markUsed(ent.id);
      }
    }
    if (d.playing && g) {
      G = g; steps = stepsOf(G); G.pos = clamp(G.pos, 0, steps.length - 1);
      tvUi = d.ui || {};
      if (!remote) enterRemote(); else renderRemote();
    } else if (remote) leaveRemote(g && g.done ? "Partie terminée. Joyeux Noël!" : "");
    else refreshResume();
  }
  function castInit() {
    if (!C) return;
    C.on((kind, data) => {
      if (kind === "state") {
        if (C.state === "idle" || C.state === "none") { moveOnConnect = false; if (remote) leaveRemote("La diffusion s'est arrêtée. La partie est sauvegardée : reprenez-la ici, ou rediffusez-la."); }
        renderCast();
      } else if (kind === "app") {
        if (C.app === APP_ID) C.send({ t: "hello" });
        else if (remote) leaveRemote("La télé est revenue à Observatory. La partie est sauvegardée.");
        renderCast();
      } else if (kind === "msg" && data.t === "status") onStatus(data);
    });
    $("#cast-btn").addEventListener("click", () => { if (castOn()) C.stop(); else C.request(); });
    $("#cast-earth").addEventListener("click", () => C.close());
    $("#r-stop").addEventListener("click", () => C.stop());
    remoteEl.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b || b.disabled) return;
      if (b.dataset.r === "peek") { peek = !peek; renderRemote(); return; }
      const c = b.dataset.c; if (!c) return;
      if (c === "quit" && !window.confirm("Quitter la partie? Elle reste sauvegardée sur ce téléphone et sur la télé.")) return;
      const extra = {};
      if (b.dataset.a != null) extra.a = +b.dataset.a;
      if (b.dataset.d != null) extra.d = +b.dataset.d;
      cmd(c, extra);
    });
    document.addEventListener("visibilitychange", () => { if (!document.hidden) remoteAwake(); });
    renderCast();
  }
  function renderCast() {
    if (TV || !C) return;
    const st = C.state, on = st === "on", btn = $("#cast-btn");
    $("#cast").hidden = st === "pending";
    btn.hidden = st === "none" || st === "pending";
    btn.disabled = st === "connecting";
    btn.textContent = on ? "Arrêter la diffusion" : st === "connecting" ? "Connexion…" : "📺 Diffuser sur la télé";
    btn.classList.toggle("primary", !on); btn.classList.toggle("ghost", on);
    $("#cast-earth").hidden = !(on && C.app === APP_ID);
    let text;
    if (st === "none") text = "Pour diffuser le quiz sur un Chromecast, ouvrez cette page dans Chrome, sur Android ou sur un ordinateur. Sinon, diffusez simplement l'écran de cet appareil.";
    else if (on) text = "Connecté à <b>" + esc(C.device) + "</b>. Touchez «\u00a0Commencer sur la télé\u00a0»\u00a0: les questions, la musique et le pointage passent sur la télé, et ce téléphone devient la télécommande.";
    else if (st === "connecting") text = "Connexion à la télé…";
    else text = (C.noDevices ? "Aucun Chromecast trouvé sur ce réseau pour l'instant. " : "") + "Diffusez le quiz sur un Chromecast : la télé affiche les questions et joue la musique, et ce téléphone devient la télécommande.";
    $("#cast-text").innerHTML = (castNote ? '<b class="cast-note">' + esc(castNote) + "</b> " : "") + text;
    $("#start").textContent = on ? "Commencer sur la télé 📺" : "Commencer le quiz 🎅";
    $("#resume-go").textContent = on ? "Reprendre sur la télé 📺" : "Reprendre la partie";
  }

  /* L'écran de la télécommande : où en est la télé, la question et sa réponse, et les boutons qui conviennent. */
  const remoteScores = () => (tvUi && Array.isArray(tvUi.sc) && tvUi.sc.length === G.teams.length ? tvUi.sc : scoresOf(G));
  function rankHtml() {
    const sc = remoteScores();
    return '<ol class="r-rank">' + G.teams.map((t, i) => [t, sc[i]]).sort((a, b) => b[1] - a[1]).map(([t, s]) =>
      '<li style="--c:' + t.color + '"><span>' + t.emoji + " " + esc(t.name) + "</span><b>" + s + "</b></li>").join("") + "</ol>";
  }
  function renderRemote() {
    if (!remote) return;
    $("#r-tv").textContent = "📺 " + ((C && C.device) || "La télé");
    const scr = $("#r-screen"), extra = $("#r-extra"), board = $("#r-board");
    const ready = !!(tvUi && G && steps.length);
    $$(".r-nav button, .r-tools button, .r-quit", remoteEl).forEach((b) => { b.disabled = !ready; });
    if (!ready) {
      scr.innerHTML = '<p class="r-where">Ouverture du quiz sur la télé…</p>';
      extra.innerHTML = ""; board.hidden = true;
      return;
    }
    const st = steps[G.pos];
    if (peekAt !== G.pos) { peek = false; peekAt = G.pos; }
    $("#r-next").textContent = tvUi.label || "Suivant ▶";
    $('[data-c="prev"]', remoteEl).disabled = G.pos === 0;
    const music = $("#r-music");
    music.textContent = tvUi.music ? "🔊 Musique" : "🔇 Musique";
    music.classList.toggle("off", !tvUi.music);
    const sb = $("#r-scores");
    sb.hidden = !G.teams.length;
    sb.classList.toggle("on", !!tvUi.scores);
    sb.textContent = tvUi.scores ? "🏆 Cacher le pointage" : "🏆 Pointage à l'écran";

    let where = "", body = "", ex = "";
    const nQ = G.rounds.reduce((s, rd) => s + rd.qs.length, 0);
    if (st.t === "title") {
      where = "Écran titre";
      body = '<h2 class="r-big">Quiz de party de Noël 2026</h2><p>' + plural(G.rounds.length, "manche") + " · " + plural(nQ, "question") + "</p>";
    } else if (st.t === "lobby") {
      where = "Salle d'attente";
      body = '<p class="r-code">Code <b>' + esc(G.room || "") + "</b></p><p>" + (G.teams.length ? plural(G.teams.length, "joueur") : "Personne pour l'instant") + "</p>" +
        '<div class="r-chips">' + G.teams.map((t) => playerChip(t)).join("") + "</div>";
    } else if (st.t === "teams") {
      where = "Les équipes";
      body = G.teams.map((t) => '<p class="r-team" style="--c:' + t.color + '"><b>' + t.emoji + " " + esc(t.name) + "</b> " + esc(t.members.join(", ")) + "</p>").join("");
      if (!Object.keys(G.awards).length) ex = '<button type="button" class="btn" data-c="redraw">🎲 Rebrasser les équipes</button>';
    } else if (st.t === "round") {
      const rd = G.rounds[st.r], cat = rd.cat && CBY[rd.cat], R = G.rounds.length;
      where = "Manche " + (st.r + 1) + " / " + R;
      body = '<h2 class="r-big">' + (cat ? cat.icon + " " + esc(cat.name) : R > 1 && st.r === R - 1 ? "La grande finale" : st.r === 0 ? "C'est parti!" : "Pot-pourri des Fêtes") + "</h2><p>" + plural(rd.qs.length, "question") + "</p>";
    } else if (st.t === "q") {
      const { rd, ent, q, type, key, pts, cat } = qInfo(st), rev = !!G.revealed[key], show = rev || peek;
      where = (G.rounds.length > 1 ? "Manche " + (st.r + 1) + " · " : "") + "Question " + (st.i + 1) + " / " + rd.qs.length + " · " + cat.icon + " " + esc(cat.name) +
        (scored() && pts > 1 ? " · ★ " + pts + " points" : "");
      if (type === "quiz") {
        body = '<p class="r-q">' + esc(q.q) + "</p>" + (hasFlag(q) ? '<p class="r-note">🏳️ Le drapeau est à l\'écran</p>' : "") +
          '<ol class="r-opts' + (show ? " shown" : "") + '">' + ent.perm.map((src, k) => '<li class="' + (src === 0 ? "good" : "") + '"><span>' + "ABCD"[k] + "</span>" + esc(q.o[src]) + "</li>").join("") + "</ol>";
        if (G.phones) {
          const n = tvUi.ans || 0;
          body += '<p class="r-note">📱 ' + n + " / " + G.teams.length + (n > 1 ? " réponses" : " réponse") + (G.locked === key ? " · ⏰ temps écoulé" : "") + "</p>";
        }
      } else if (type === "emoji") {
        body = '<p class="r-q r-emoji">' + q.e + "</p><p>" + ASK[q.k].replace(/<\/?b>/g, "") + '</p><p class="r-ans' + (show ? " shown" : "") + '">' + esc(q.a) + "</p>";
      } else if (type === "qui") {
        body = '<p class="r-q">Qui parmi nous… ' + esc(q.q) + "</p>";
      } else {
        body = '<p class="r-q">🎯 ' + esc(q.q) + "</p><p>" + esc(q.d) + "</p>" + (q.m ? '<p class="r-note">🧰 ' + esc(q.m) + "</p>" : "");
      }
      if (!rev && (type === "quiz" || type === "emoji")) body += '<button type="button" class="btn small ghost r-peek" data-r="peek">' + (peek ? "🙈 Cacher la réponse" : "👁 Voir la réponse (pour vous)") + "</button>";
      if (type === "defi" && q.s && !rev) ex = '<button type="button" class="btn" data-c="chrono">' + (tvUi.chronoStarted ? "↺ Relancer le chrono" : "⏱ Lancer le chrono · " + q.s + " s") + "</button>";
      if (rev && G.teams.length && pts > 0 && !(G.phones && type === "quiz")) {
        const aw = G.awards[key];
        ex = '<p class="r-ask">' + (type === "defi" ? "Qui remporte le défi?" : "Qui a répondu en premier?") + '</p><div class="r-awards">' +
          G.teams.map((t, i) => '<button type="button" class="r-award' + (aw === i ? " on" : "") + '" data-c="award" data-a="' + i + '" style="--c:' + t.color + '">' + t.emoji + " " + esc(t.name) + "</button>").join("") +
          '<button type="button" class="r-award none' + (aw === -1 ? " on" : "") + '" data-c="award" data-a="-1">Personne</button></div>';
      }
    } else if (st.t === "scores") {
      where = "Pointage après la manche " + (st.r + 1);
      body = G.teams.length ? rankHtml() : "<p>Aucun joueur pour l'instant.</p>";
    } else {
      where = "Finale";
      body = G.teams.length ? rankHtml() : '<h2 class="r-big">Joyeux Noël!</h2>';
    }
    scr.innerHTML = '<p class="r-where">' + where + "</p>" + body;
    extra.innerHTML = ex;

    board.hidden = !G.teams.length;
    if (G.teams.length) {
      const sc = remoteScores();
      $("#r-board-list").innerHTML = G.teams.map((t, i) => '<div class="prow" style="--c:' + t.color + '"><span class="em">' + t.emoji + '</span><span class="nm">' + esc(t.name) + "</span>" +
        '<button type="button" class="adj" data-c="adjust" data-a="' + i + '" data-d="-1" aria-label="Retirer un point à ' + esc(t.name) + '">−</button><span class="pts">' + sc[i] + "</span>" +
        '<button type="button" class="adj" data-c="adjust" data-a="' + i + '" data-d="1" aria-label="Ajouter un point à ' + esc(t.name) + '">+</button></div>').join("");
    }
  }

  /* ── Départ ── */
  let resizeTimer = 0;
  function onResize() { snow.size(); fx.size(); fit(); clearTimeout(resizeTimer); resizeTimer = setTimeout(buildLights, 150); }
  window.addEventListener("resize", onResize);
  buildLights(); fx.size(); snow.size(); applyTheme();
  initSetup();
  if (TV) tvInit();
  else { adoptHostLink(); castInit(); }
})();
