/*
  Quiz de party de Noël 2026 : la page des joueurs.
  Le téléphone entre dans la salle (code à quatre lettres, lu dans le code QR), affiche ce que l'animateur
  publie (phones.js : le canal « view », et une relecture de la base toutes les quelques secondes), et envoie
  la réponse du joueur. Le secret du joueur ne quitte son téléphone que pour s'identifier auprès de la base.
*/
(function () {
  "use strict";

  const APP_ID = "quiz-noel-2026";
  const P = window.QuizPhones;
  const app = document.getElementById("app");
  const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ESC[c]).replace(/ ([:;!?»])/g, " $1").replace(/« /g, "« ");
  const plural = (n, one, many) => n + " " + (n > 1 ? many || one + "s" : one);
  const store = {
    get(key, fallback) { try { const v = localStorage.getItem(APP_ID + "." + key); return v == null ? fallback : JSON.parse(v); } catch (e) { return fallback; } },
    set(key, value) { try { localStorage.setItem(APP_ID + "." + key, JSON.stringify(value)); } catch (e) { /* stockage plein ou bloqué */ } }
  };

  const me = Object.assign({ pid: "", name: "", avatar: "", room: "", joined: false }, store.get("player", {}));
  if (!/^[0-9a-f]{32}$/.test(me.pid)) me.pid = P.secret(16);
  if (!P.AVATARS.includes(me.avatar)) me.avatar = P.AVATARS[Math.floor(Math.random() * P.AVATARS.length)];
  const saveMe = () => store.set("player", me);

  let room = P.cleanCode(new URLSearchParams(location.search).get("r"));
  let screen = "join";      // "join" (le formulaire) ou "game"
  let myId = "", view = null, picks = {}, sending = false, chan = null, poll = 0, offline = false, gone = false, formError = "", busy = false;

  /* ── Formulaire : code, nom, avatar ── */
  function drawJoin() {
    const editing = !!myId;
    app.innerHTML = (editing ? "" : '<a class="home" href="../../">&larr; miApps</a>') +
      "<h1>Quiz de party <b>de Noël</b></h1>" +
      '<p class="lead">' + (editing ? "Change ton nom ou ton avatar." : "Choisis ton nom et ton avatar pour entrer dans la partie.") + "</p>" +
      '<form class="card" id="form" autocomplete="off">' +
      (editing ? "" : '<label class="f" for="code">Code de la partie</label><input type="text" id="code" class="code" maxlength="4" inputmode="text" autocapitalize="characters" spellcheck="false" placeholder="ABCD" value="' + esc(room) + '">') +
      '<label class="f" for="name">Ton nom</label><input type="text" id="name" maxlength="16" enterkeyhint="go" spellcheck="false" placeholder="Ton prénom" value="' + esc(me.name) + '">' +
      '<div class="f" id="av-label" style="font-weight:900;margin-bottom:6px">Ton avatar</div><div class="avatars" role="radiogroup" aria-labelledby="av-label">' +
      P.AVATARS.map((a) => '<button type="button" role="radio" aria-checked="' + (a === me.avatar) + '" data-a="' + a + '">' + a + "</button>").join("") + "</div></form>" +
      '<p class="err" id="err">' + esc(formError) + "</p>" +
      '<button type="button" class="go" id="go"' + (busy ? " disabled" : "") + ">" + (busy ? "Un instant…" : editing ? "Enregistrer" : "Entrer dans la partie 🎅") + "</button>" +
      (editing ? '<button type="button" class="ghost" id="cancel">Annuler</button>' : "");
    const name = document.getElementById("name"), code = document.getElementById("code");
    if (code) code.addEventListener("input", () => { code.value = P.cleanCode(code.value); room = code.value; });
    name.addEventListener("input", () => { me.name = name.value; });
    document.getElementById("form").addEventListener("submit", (e) => { e.preventDefault(); join(); });
    document.getElementById("go").addEventListener("click", join);
    app.querySelector(".avatars").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return;
      me.avatar = b.dataset.a;
      app.querySelectorAll(".avatars button").forEach((x) => x.setAttribute("aria-checked", x === b));
    });
    const cancel = document.getElementById("cancel");
    if (cancel) cancel.addEventListener("click", () => { screen = "game"; formError = ""; draw(); });
  }

  function join(silent) {
    if (busy) return;
    me.name = P.cleanName(me.name);
    if (!silent) {
      if (room.length !== 4) { formError = "Entre le code de quatre lettres affiché à l'écran."; draw(); return; }
      if (!me.name) { formError = "Écris ton nom pour entrer."; draw(); return; }
      busy = true; formError = ""; draw();
    }
    P.rpc("quiz_join", { p_code: room, p_pid: me.pid, p_name: me.name, p_avatar: me.avatar }).then((r) => {
      busy = false;
      if (!r) { leave("Partie introuvable. Vérifie le code affiché à l'écran."); return; }
      if (r.error) { leave(r.error === "full" ? "La partie est complète." : "Impossible d'entrer dans la partie."); return; }
      const first = !myId;
      myId = r.id; me.name = r.name; me.room = room; me.joined = true; saveMe();
      gone = false; offline = false; formError = "";
      screen = "game";
      if (first) { setView(r.view, true); listen(); } else draw();
      ping();
    }).catch(() => {
      busy = false;
      if (silent && myId) return;
      formError = "Pas de connexion. Vérifie ton réseau et réessaie."; screen = "join"; draw();
    });
  }
  function leave(message) {
    me.joined = false; saveMe();
    myId = ""; screen = "join"; formError = message;
    stopListening(); draw();
  }

  /* ── En partie ── */
  function ping() { setTimeout(() => { if (chan) chan.send("ping", {}); }, 700); }
  function listen() {
    stopListening();
    chan = P.channel(room, { view: (v) => setView(v), bye: () => peek() });
    poll = setInterval(() => { if (!document.hidden) peek(); }, 5000);
    peek();
  }
  function stopListening() { clearInterval(poll); poll = 0; if (chan) { chan.close(); chan = null; } }
  function setView(v, force) {
    if (!v || typeof v !== "object") return;
    if (!force && view && (v.seq || 0) < (view.seq || 0)) return;     // un signal en retard : on garde le plus récent
    if (!force && view && JSON.stringify(v) === JSON.stringify(view)) return;
    view = v;
    if (screen === "game") draw();
  }
  function peek() {
    if (!myId) return;
    P.rpc("quiz_peek", { p_code: room, p_pid: me.pid }).then((r) => {
      const wasOffline = offline; offline = false;
      if (!r) { if (!gone) { gone = true; draw(); } return; }
      gone = false;
      if (!r.known) { join(true); return; }
      if (r.pick != null && r.view && r.view.key) picks[r.view.key] = r.pick;
      const before = JSON.stringify(view);
      setView(r.view, true);
      if (wasOffline && JSON.stringify(view) === before && screen === "game") draw();
    }).catch(() => { if (!offline) { offline = true; if (screen === "game") draw(); } });
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && myId) peek(); });
  window.addEventListener("online", () => { if (myId) peek(); });

  function answer(k) {
    const v = view;
    if (!v || v.phase !== "question" || v.locked || picks[v.key] != null || sending) return;
    const key = v.key;
    picks[key] = k; sending = true;
    if (navigator.vibrate) { try { navigator.vibrate(20); } catch (e) { /* refusé */ } }
    draw();
    const send = (retry) => P.rpc("quiz_answer", { p_code: room, p_pid: me.pid, p_qkey: key, p_k: k }).then((r) => {
      if (r && r.error === "unknown" && retry) return P.rpc("quiz_join", { p_code: room, p_pid: me.pid, p_name: me.name, p_avatar: me.avatar }).then(() => send(false));
      sending = false;
      if (r && r.k != null) { picks[key] = r.k; if (chan) chan.send("ping", {}); }
      else { delete picks[key]; toast(r && r.error === "closed" ? "Trop tard pour cette question!" : "Réponse refusée. Réessaie."); }
      draw();
    });
    send(true).catch(() => { sending = false; delete picks[key]; toast("Pas de réseau : touche ta réponse de nouveau."); draw(); });
  }

  let toastTimer = 0;
  function toast(text) {
    let el = document.querySelector(".toast");
    if (!el) { el = document.createElement("div"); el.className = "toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
    el.textContent = text; el.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
  }

  function standing() {
    const sc = (view && view.scores) || {}, mine = sc[myId] || 0, all = Object.keys(sc);
    return { score: mine, rank: 1 + all.filter((id) => sc[id] > mine).length, of: all.length };
  }
  const rankText = (s) => (s.of > 1 ? "<b>" + s.rank + (s.rank === 1 ? "<sup>er</sup>" : "<sup>e</sup>") + "</b> sur " + s.of : "");

  let lastShown = "";
  function drawGame() {
    const v = view || { phase: "title" }, s = standing();
    let body;
    const chips = v.n ? '<div class="chips">' + (v.cat ? '<span class="chip">' + esc(v.cat) + "</span>" : "") +
      '<span class="chip">' + (v.rounds > 1 ? "Manche " + v.round + " · " : "") + v.n + " / " + v.total + "</span>" +
      (v.pts > 1 ? '<span class="chip bonus">★ ' + v.pts + " points</span>" : "") + "</div>" : "";

    if (gone) {
      body = '<p class="big">🎄</p><p class="title">Partie terminée</p><p class="note">Merci d\'avoir joué!<small>Si la partie continue à l\'écran, cette page se rebranchera toute seule.</small></p>';
    } else if (v.phase === "question" || v.phase === "reveal") {
      const rev = v.phase === "reveal", pick = picks[v.key], done = rev || pick != null || v.locked;
      let head = "";
      if (rev) {
        head = pick == null ? '<p class="title ko">😴 Pas de réponse</p>' : pick === v.good ? '<p class="title ok">✅ Bravo! +' + v.pts + "</p>" : '<p class="title ko">❌ Raté!</p>';
      }
      body = chips + head + '<p class="q">' + esc(v.q) + "</p>" +
        (v.flag ? '<img class="flag" src="https://flagcdn.com/' + esc(v.flag) + '.svg" alt="Drapeau">' : "") +
        '<div class="opts' + (done ? " done" : "") + '">' + (v.opts || []).map((o, k) =>
          '<button type="button" class="opt o' + k + (pick === k ? " mine" : "") + (rev && v.good === k ? " good" : "") + '" data-k="' + k + '"' + (done ? " disabled" : "") +
          '><span class="ltr">' + "ABCD"[k] + '</span><span class="txt">' + esc(o) + "</span></button>").join("") + "</div>" +
        (rev ? (v.fact ? '<p class="fact">' + esc(v.fact) + "</p>" : "") + (s.of > 1 ? '<p class="rank">' + rankText(s) + "</p>" : "")
          : pick != null ? '<p class="note">' + (sending ? "Envoi…" : "Réponse envoyée ✔") + "<small>Regarde l'écran pour la suite.</small></p>"
            : v.locked ? '<p class="note">⏰ Temps écoulé!</p>' : '<p class="note"><small>Touche ta réponse : la première compte.</small></p>');
    } else if (v.phase === "watch") {
      body = chips + (v.kind === "emoji" ? '<p class="title">🧩 Énigme en émojis</p><p class="emoji">' + esc(v.text) + '</p><p class="note">Crie ta réponse!<small>Celle-ci se joue à voix haute.</small></p>'
        : v.kind === "qui" ? '<p class="big">👉</p><p class="q">' + esc(v.text) + '</p><p class="note"><small>À trois, pointe quelqu\'un du doigt!</small></p>'
          : '<p class="big">🎯</p><p class="title">Défi!</p><p class="q">' + esc(v.text) + '</p><p class="note"><small>Regarde l\'écran.</small></p>');
    } else if (v.phase === "scores" || v.phase === "final") {
      const fin = v.phase === "final";
      body = '<p class="big">' + (fin ? (s.rank === 1 && s.of > 0 ? "🏆" : "🎄") : "📊") + '</p><p class="title">' + (fin ? (s.rank === 1 && s.of > 1 ? "Victoire!" : "C'est fini!") : "Pointage") + "</p>" +
        '<p class="rank">' + (rankText(s) ? rankText(s) + " · " : "") + plural(s.score, "point") + "</p>" +
        '<ol class="toplist">' + (v.top || []).map((t) => "<li>" + esc(t.avatar) + " <span>" + esc(t.name) + "</span>" + t.score + "</li>").join("") + "</ol>" +
        (fin ? '<p class="note">Joyeux Noël et bonne année 2027! 🎄</p>' : "");
    } else if (v.phase === "round") {
      body = '<p class="big">🔔</p><p class="title">Manche ' + v.round + '</p><p class="note"><small>Regarde l\'écran : ça commence!</small></p>';
    } else {
      body = '<p class="big">🎉</p><p class="title">Tu es dans la partie!</p><p class="note">Regarde l\'écran : ça commence bientôt.<small>Garde cette page ouverte.</small></p>';
    }

    const shown = (v.phase || "") + "|" + (v.key || "") + "|" + (gone ? 1 : 0);
    app.innerHTML = '<div class="top"><button type="button" class="me" id="edit" aria-label="Changer mon nom ou mon avatar"><i>' + esc(me.avatar) + "</i><span>" + esc(me.name) + "</span></button>" +
      '<div class="score" title="Mon pointage">' + s.score + "</div></div>" +
      '<p class="net">' + (offline ? "Connexion perdue… nouvel essai" : "") + "</p>" +
      '<div class="body' + (shown !== lastShown ? " pop" : "") + '">' + body + "</div>";
    lastShown = shown;
    document.getElementById("edit").addEventListener("click", () => { screen = "join"; formError = ""; draw(); });
    app.querySelectorAll(".opt").forEach((b) => b.addEventListener("click", () => answer(+b.dataset.k)));
  }

  function draw() { if (screen === "join") drawJoin(); else drawGame(); }

  /* ── Départ ── */
  if (!P.available) {
    app.innerHTML = '<a class="home" href="../../">&larr; miApps</a><h1>Quiz de party <b>de Noël</b></h1><p class="lead">Le jeu avec les téléphones n\'est pas encore activé.</p>';
    return;
  }
  if (!room && me.joined) room = P.cleanCode(me.room);
  if (room && me.joined && me.room === room && me.name) { busy = false; draw(); join(); }   // on revient dans la même partie (page rechargée)
  else draw();
})();
