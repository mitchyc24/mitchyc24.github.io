/*
  Quiz de party de Noël 2026 : la diffusion sur un Chromecast, côté téléphone (ou ordinateur).

  Le quiz n'a pas d'app Cast à lui : il emprunte celle d'Observatory (FB21C379), dont le récepteur,
  mitchyc24.github.io/host/, sait afficher d'autres miApps par-dessus la Terre (voir « TV APPS » dans host/index.html).
  Sur la télé, le quiz tourne en mode télé (index.html?tv) : c'est lui qui anime la partie, joue la musique et
  tient le pointage. Ce téléphone devient la télécommande.

  Canal urn:x-cast:io.github.mitchyc24.miapps, en JSON :
    téléphone → télé   {type: "hello"} | {type: "open", app} | {type: "close"} | {type: "msg", app, data}
    télé → téléphone   {type: "app", app}  (l'app à l'écran, ou null) | {type: "msg", app, data}
  Ce que contient « data » (la partie, les commandes) est décrit dans app.js, à « Télé (Chromecast) ».

  Le SDK Cast n'existe que dans Chrome (Android, ordinateur) : ailleurs, l'état reste « none » et le quiz se joue
  comme avant, sur l'écran qui l'affiche.
*/
(function () {
  "use strict";

  const CAST_APP = "FB21C379";
  const NS = "urn:x-cast:io.github.mitchyc24.miapps";
  const ID = "quiz-noel-2026";
  const SDK = "https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1";

  const subs = [];
  let ctx = null, session = null, wanted = false;
  const api = {
    state: "pending",        // pending | none | idle | connecting | on
    noDevices: false,        // Chrome a cherché et ne voit aucun Chromecast sur ce réseau
    device: "",              // le nom de la télé, une fois connecté
    app: null,               // l'app que la télé affiche (null : Observatory)
    on(fn) { subs.push(fn); },
    request, stop, close, send
  };
  window.QuizCast = api;

  function emit(kind, data) { subs.forEach((fn) => { try { fn(kind, data); } catch (e) { console.warn("cast", e); } }); }
  function setState(s) { if (api.state !== s) { api.state = s; emit("state"); } }
  function raw(m) {
    if (!session) return;
    try { const p = session.sendMessage(NS, m); if (p && p.catch) p.catch((e) => console.warn("cast send", e)); } catch (e) { console.warn("cast send", e); }
  }
  function open() { raw({ type: "open", app: ID }); }

  /* Envoie un message au quiz qui tourne sur la télé (et l'y ouvre d'abord au besoin). */
  function send(data) {
    if (!session) return false;
    if (api.app !== ID) open();
    raw({ type: "msg", app: ID, data });
    return true;
  }
  /* Ouvre le sélecteur de Chrome ; une fois connecté, le quiz s'affiche sur la télé. */
  function request() {
    if (!ctx) return;
    wanted = true;
    ctx.requestSession().catch((err) => { wanted = false; if (err !== "cancel") console.warn("cast request", err); });
  }
  /* Arrête la diffusion (la télé revient à son écran d'accueil). */
  function stop() { if (ctx) ctx.endCurrentSession(true); }
  /* Rend la télé à Observatory, sans couper la diffusion. */
  function close() { raw({ type: "close" }); }

  function attach(s) {
    if (!s || s === session) return;
    session = s;
    try { api.device = s.getCastDevice().friendlyName || "la télé"; } catch (e) { api.device = "la télé"; }
    s.addMessageListener(NS, (ns, text) => {
      let m; try { m = typeof text === "string" ? JSON.parse(text) : text; } catch (e) { return; }
      if (!m) return;
      if (m.type === "app") { api.app = m.app || null; emit("app"); }
      else if (m.type === "msg" && m.app === ID && m.data) emit("msg", m.data);
    });
    setState("on");
    raw({ type: "hello" });
    if (wanted) { wanted = false; open(); }
  }
  function detach() {
    session = null; api.app = null; api.device = "";
    setState("idle");
  }

  if (/[?&]tv(?:&|$)/.test(location.search)) { api.state = "none"; return; }   // la télé elle-même

  window.__onGCastApiAvailable = (ok) => {
    if (!ok || !window.cast || !cast.framework) { setState("none"); return; }
    ctx = cast.framework.CastContext.getInstance();
    ctx.setOptions({ receiverApplicationId: CAST_APP, autoJoinPolicy: chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED });
    ctx.addEventListener(cast.framework.CastContextEventType.SESSION_STATE_CHANGED, (e) => {
      const S = cast.framework.SessionState;
      if (e.sessionState === S.SESSION_STARTED || e.sessionState === S.SESSION_RESUMED) attach(ctx.getCurrentSession());
      else if (e.sessionState === S.SESSION_STARTING) setState("connecting");
      else if (e.sessionState === S.SESSION_ENDED || e.sessionState === S.SESSION_START_FAILED) detach();
    });
    ctx.addEventListener(cast.framework.CastContextEventType.CAST_STATE_CHANGED, (e) => {
      api.noDevices = e.castState === cast.framework.CastState.NO_DEVICES_AVAILABLE;
      emit("state");
    });
    api.noDevices = ctx.getCastState() === cast.framework.CastState.NO_DEVICES_AVAILABLE;
    setState("idle");
    const current = ctx.getCurrentSession();
    if (current) attach(current);
  };
  const s = document.createElement("script");
  s.src = SDK;
  s.onerror = () => setState("none");
  document.head.appendChild(s);
  setTimeout(() => { if (api.state === "pending") setState("none"); }, 8000);
})();
