/*
  Quiz de party de Noël 2026 : le lien entre la partie en ligne, les écrans et les téléphones des joueurs.

  La partie vit dans une base de données Supabase (backend.js, backend/schema.sql), pas dans le navigateur qui
  l'affiche. Une « salle » a un code de quatre lettres, que les joueurs rejoignent avec leur téléphone, et une
  clé secrète, que seuls connaissent les navigateurs de l'animateur (l'écran, une télécommande).

    quiz_…(…)      les fonctions de la base : c'est par elles que tout s'écrit et se lit
    canal « temps réel » de la salle : de simples signaux pour réagir vite
      view   animateur → téléphones   ce qu'il faut afficher maintenant
      ping   téléphone → animateur    « quelque chose a changé » (un joueur est entré, une réponse est arrivée)
      game   animateur → animateurs   « la partie a avancé » (un autre appareil l'anime aussi)
      bye    animateur → téléphones   la partie est terminée
  Si le temps réel flanche, chacun relit la base toutes les quelques secondes : la partie continue, un peu en retard.

  Supabase et le générateur de codes QR viennent d'un CDN, à une version précise, et ne sont chargés que si
  l'on joue avec les téléphones.
*/
(function () {
  "use strict";

  const SUPABASE = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js";
  const QRCODE = "https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js";
  const CFG = window.QUIZ_BACKEND || {};
  const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ";   // sans I ni O, qu'on confond avec 1 et 0
  const AVATARS = ["🎅", "🤶", "🧝", "🦌", "⛄", "🎄", "🎁", "🔔", "⭐", "🍪", "🧦", "🧣", "🧤", "🛷", "🐧", "🦊", "🦉", "🐻", "🐱", "🐶", "🦄", "🍬", "🥧", "☕"];
  const COLORS = ["#d6373c", "#1f9d5b", "#2f7fd1", "#e09a1f", "#9b59d0", "#17a2a2", "#c2386b", "#5c940d", "#d9480f", "#5f6fd6", "#8a6142", "#0b7285"];

  const loading = {};
  function load(url) {
    if (!loading[url]) {
      loading[url] = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = url; s.crossOrigin = "anonymous";
        s.onload = resolve;
        s.onerror = () => { delete loading[url]; s.remove(); reject(new Error("Chargement impossible : " + url)); };
        document.head.appendChild(s);
      });
    }
    return loading[url];
  }

  function secret(bytes) {
    const a = new Uint8Array(bytes);
    crypto.getRandomValues(a);
    return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  function newCode() {
    let c = "";
    for (let i = 0; i < 4; i++) c += LETTERS[Math.floor(Math.random() * LETTERS.length)];
    return c;
  }
  const cleanCode = (s) => String(s || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
  const cleanName = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, 16);
  const cleanAvatar = (s) => (AVATARS.includes(s) ? s : AVATARS[0]);

  /* Le code QR de « text », en SVG qui prend toute la place offerte. */
  function qr(text) {
    return load(QRCODE).then(() => {
      const q = window.qrcode(0, "M");
      q.addData(text); q.make();
      return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    });
  }

  let sb = null;
  function client() {
    if (!CFG.url || !CFG.key) return Promise.reject(new Error("Aucune base de données configurée (backend.js)."));
    return load(SUPABASE).then(() => {
      if (!sb) sb = window.supabase.createClient(CFG.url, CFG.key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
      return sb;
    });
  }
  /* Appelle une fonction de la base ; la promesse échoue si le réseau ou la base refuse. */
  function rpc(name, args) {
    return client().then((c) => c.rpc(name, args)).then((res) => {
      if (res.error) throw new Error(res.error.message || "Erreur de la base de données");
      return res.data;
    });
  }

  /*
    Le canal de signaux de la salle. handlers : { view(payload), ping(payload), game(payload), bye(payload) }.
    Retourne { send(événement, contenu), close() } ; tout y est « au mieux » : rien de grave si un signal se perd.
  */
  function channel(code, handlers) {
    let ch = null, closed = false;
    client().then((c) => {
      if (closed) return;
      ch = c.channel("quiz-noel-2026:" + code, { config: { broadcast: { self: false } } });
      Object.keys(handlers).forEach((ev) => ch.on("broadcast", { event: ev }, (m) => { if (!closed) handlers[ev](m.payload || {}); }));
      ch.subscribe();
    }).catch(() => { /* pas de temps réel : la relecture périodique prend le relais */ });
    return {
      send(event, payload) { if (ch && !closed) { try { const p = ch.send({ type: "broadcast", event, payload: payload || {} }); if (p && p.catch) p.catch(() => {}); } catch (e) { /* au mieux */ } } },
      close() { closed = true; if (ch && sb) { try { sb.removeChannel(ch); } catch (e) { /* déjà fermé */ } } ch = null; }
    };
  }

  window.QuizPhones = {
    AVATARS, COLORS,
    available: !!(CFG.url && CFG.key),
    secret, newCode, cleanCode, cleanName, cleanAvatar, qr, rpc, channel
  };
})();
