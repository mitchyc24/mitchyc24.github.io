/* Shared by the TV and the phones. Plain, older-style JavaScript on purpose: the 2015 Chromecast runs an old Chrome. */
(function () {
  var C = window.MNT_CONFIG;
  var M = window.MNT = { MIN: 2, MAX: 10, ANSWER_SECS: 20, NICHE_SECS: 60, NS: 'urn:x-cast:minichetrivia' };

  M.COLORS = ['#FFD23F', '#4CC9F0', '#FF8A5B', '#8BE08B', '#C3A6FF', '#FF9EC7', '#5EEAD4', '#E3E35A', '#A9C4FF', '#F2C29B'];

  var T = {
    en: {
      tag: 'Your obsession. Everybody’s question.', join: 'Join the game', scan: 'Scan to join', or: 'or go to', code: 'Code', yourName: 'Your name',
      go: 'Join', startTv: 'Start a game on the TV', openTv: 'Open the TV screen in this browser', castHint: 'Tap the Cast button to put the game on your TV.',
      waitingPlayers: 'Waiting for players', needTwo: 'You need at least 2 players to start.', hostStarts: '{h} starts the game', host: 'Host', you: 'You',
      rounds: 'Rounds', round: 'Round {n} of {t}', roundsN: '{n} rounds', roundsN1: '1 round', language: 'Language', langName: 'English', start: 'Start the game', waitHost: 'Waiting for {h} to start.',
      hostNote: 'You’re the host, so you choose the settings.', whatNiche: 'What’s your niche?', nicheHelp: 'Any topic at all. The narrower, the better.', nicheEx: 'New York Rangers, sourdough, Roman roads…',
      lock: 'Lock it in', keep: 'Keep “{n}”', change: 'Change it', choosing: 'choosing…', locked: 'Locked in', nicheIs: 'Your niche: {n}', waitOthers: 'Waiting for the others.',
      writing: 'Writing the questions', writingSub: 'One for each niche', q: 'Question {n} of {t}', from: '{p}’s niche', swapped: 'That topic was swapped', answered: 'Answered', secs: 's',
      right: 'Correct!', wrong: 'Not this time', noAnswer: 'No answer', pts: '{n} pts', plus: '+{n}', speed: '{a} + {b} for speed', answerWas: 'The answer was {a}', nobody: 'Nobody got it', scores: 'Scores', finalScores: 'Final scores',
      wins: '{p} wins!', tie: 'It’s a tie: {p}', again: 'Play again', waitAgain: '{h} can start another game.', place: 'You finished {n} of {t}', lead: 'You’re {n} of {t}',
      noRoom: 'No game found with that code. Check the TV and try again.', full: 'This game is full (10 players).', lost: 'Lost the connection. Reconnecting…', tvGone: 'Can’t hear the TV. Check that it’s still on.', codeLen: 'The code is 4 letters.', nameNeed: 'Enter a name first.', nicheNeed: 'Type a topic first.',
      err: 'The questions couldn’t be written.', errDay: 'Today’s question limit has been reached. Try again tomorrow.', errRoom: 'This room has used all its questions. Restart the TV screen to get a new one.', retry: 'Try again', errTv: '{h} can try again from their phone.', starting: 'Setting up a room…', noServer: 'Can’t reach the game server. Retrying…', end: 'End game', endSure: 'End the game for everyone?', leave: 'Leave', skipped: 'No question could be written for: {n}', look: 'Look at the TV', time: 'Time’s up'
    },
    fr: {
      tag: 'Ta passion. La question de tout le monde.', join: 'Rejoindre la partie', scan: 'Balaie le code pour jouer', or: 'ou va à', code: 'Code', yourName: 'Ton nom',
      go: 'Rejoindre', startTv: 'Lancer une partie sur la télé', openTv: 'Ouvrir l’écran télé dans ce navigateur', castHint: 'Touche le bouton Cast pour afficher le jeu sur ta télé.',
      waitingPlayers: 'En attente des joueurs', needTwo: 'Il faut au moins 2 joueurs pour commencer.', hostStarts: '{h} lance la partie', host: 'Hôte', you: 'Toi',
      rounds: 'Manches', round: 'Manche {n} de {t}', roundsN: '{n} manches', roundsN1: '1 manche', language: 'Langue', langName: 'Français', start: 'Commencer la partie', waitHost: 'On attend que {h} lance la partie.',
      hostNote: 'Tu es l’hôte : c’est toi qui choisis les réglages.', whatNiche: 'C’est quoi, ta niche?', nicheHelp: 'N’importe quel sujet. Plus c’est pointu, mieux c’est.', nicheEx: 'Canadiens de Montréal, levain, voies romaines…',
      lock: 'Confirmer', keep: 'Garder « {n} »', change: 'Changer', choosing: 'réfléchit…', locked: 'Confirmé', nicheIs: 'Ta niche : {n}', waitOthers: 'On attend les autres.',
      writing: 'Rédaction des questions', writingSub: 'Une par niche', q: 'Question {n} de {t}', from: 'La niche de {p}', swapped: 'Ce sujet a été remplacé', answered: 'Réponses', secs: 's',
      right: 'Bonne réponse!', wrong: 'Pas cette fois', noAnswer: 'Pas de réponse', pts: '{n} pts', plus: '+{n}', speed: '{a} + {b} pour la vitesse', answerWas: 'La réponse était : {a}', nobody: 'Personne ne l’a eue', scores: 'Pointage', finalScores: 'Pointage final',
      wins: '{p} gagne!', tie: 'Égalité : {p}', again: 'Rejouer', waitAgain: '{h} peut lancer une autre partie.', place: 'Tu termines {n} sur {t}', lead: 'Tu es {n} sur {t}',
      noRoom: 'Aucune partie avec ce code. Vérifie la télé et réessaie.', full: 'Cette partie est complète (10 joueurs).', lost: 'Connexion perdue. Reconnexion…', tvGone: 'La télé ne répond pas. Vérifie qu’elle est encore allumée.', codeLen: 'Le code a 4 lettres.', nameNeed: 'Entre d’abord un nom.', nicheNeed: 'Entre d’abord un sujet.',
      err: 'Impossible de rédiger les questions.', errDay: 'La limite de questions du jour est atteinte. Réessaie demain.', errRoom: 'Cette salle a utilisé toutes ses questions. Relance l’écran télé pour en ouvrir une autre.', retry: 'Réessayer', errTv: '{h} peut réessayer sur son téléphone.', starting: 'Ouverture d’une salle…', noServer: 'Le serveur du jeu ne répond pas. Nouvel essai…', end: 'Terminer la partie', endSure: 'Terminer la partie pour tout le monde?', leave: 'Quitter', skipped: 'Aucune question n’a pu être rédigée pour : {n}', look: 'Regarde la télé', time: 'Temps écoulé'
    }
  };
  M.T = T;
  M.lang = 'en';
  M.setLang = function (l) { M.lang = l === 'fr' ? 'fr' : 'en'; document.documentElement.lang = M.lang; };
  M.t = function (k, v) {
    var s = T[M.lang][k];
    if (v) Object.keys(v).forEach(function (n) { s = s.split('{' + n + '}').join(v[n]); });
    return s;
  };
  M.rounds = function (n) { return n === 1 ? M.t('roundsN1') : M.t('roundsN', { n: n }); };

  /* h('div.card', {onclick: f}, child, 'text'): everything players type goes in as text, never as HTML. */
  M.h = function (sel, attrs) {
    var p = sel.split('.'), e = document.createElement(p[0] || 'div');
    if (p.length > 1) e.className = p.slice(1).join(' ');
    var i = 1;
    if (attrs && typeof attrs === 'object' && !attrs.nodeType && !Array.isArray(attrs)) {
      i = 2;
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k.slice(0, 2) === 'on') e[k] = v; else if (k === 'style') e.style.cssText = v; else if (k === 'value') e.value = v; else e.setAttribute(k, v === true ? '' : v);
      });
    }
    (function add(list) {
      for (var j = 0; j < list.length; j++) {
        var c = list[j];
        if (c === null || c === undefined || c === false) continue;
        if (Array.isArray(c)) add(c); else e.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
      }
    })(Array.prototype.slice.call(arguments, i));
    return e;
  };
  M.clean = function (s, n) { return String(s === null || s === undefined ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n); };
  M.rank = function (players) {
    var s = players.slice().sort(function (a, b) { return b.score - a.score; });
    s.forEach(function (p, i) { p.place = i && s[i - 1].score === p.score ? s[i - 1].place : i + 1; });
    return s;
  };

  M.api = function (body) {
    return fetch(C.supabaseUrl + '/functions/v1/trivia', {
      method: 'POST', headers: { 'Content-Type': 'application/json', apikey: C.supabaseKey }, body: JSON.stringify(body)
    }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'server'); return j; }); });
  };

  /* Small Supabase Realtime client (broadcast only), with reconnect. */
  M.connect = function (code, onEvent, onStatus) {
    var ws, ref = 0, beat, retry, tries = 0, joined = false, closed = false, lastSeen = 0;
    var topic = 'realtime:room-' + code;
    function raw(o) { try { if (ws && ws.readyState === 1) { ws.send(JSON.stringify(o)); return true; } } catch (e) { /* retry below */ } return false; }
    function down(s) {
      if (s !== ws) return;
      ws = null; joined = false; clearInterval(beat);
      try { s.close(); } catch (e) { /* already closed */ }
      if (closed) return;
      onStatus(false); clearTimeout(retry);
      retry = setTimeout(open, Math.min(8000, 500 * Math.pow(2, tries++)));
    }
    function open() {
      clearTimeout(retry);
      if (closed) return;
      var s = ws = new WebSocket(C.supabaseUrl.replace(/^http/, 'ws') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(C.supabaseKey) + '&vsn=1.0.0');
      var joinRef = String(++ref);
      lastSeen = Date.now();
      s.onopen = function () {
        raw({ topic: topic, event: 'phx_join', ref: joinRef, join_ref: joinRef, payload: { config: { broadcast: { ack: false, self: false }, presence: { key: '' }, postgres_changes: [], 'private': false } } });
        beat = setInterval(function () {
          if (Date.now() - lastSeen > 45000) return down(s);
          raw({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++ref) });
        }, 15000);
      };
      s.onmessage = function (ev) {
        if (s !== ws) return;
        lastSeen = Date.now();
        var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (m.event === 'phx_reply' && m.ref === joinRef) {
          if (m.payload && m.payload.status === 'ok') { joined = true; tries = 0; onStatus(true); } else down(s);
        } else if (m.topic === topic && (m.event === 'phx_close' || m.event === 'phx_error')) down(s);
        else if (m.topic === topic && m.event === 'broadcast' && m.payload) onEvent(m.payload.event, m.payload.payload || {});
      };
      s.onclose = s.onerror = function () { down(s); };
    }
    open();
    return {
      send: function (event, payload) { return joined && raw({ topic: topic, event: 'broadcast', ref: String(++ref), payload: { type: 'broadcast', event: event, payload: payload } }); },
      nudge: function () { if (!closed && (!ws || ws.readyState > 1)) { tries = 0; open(); } },
      close: function () { closed = true; clearTimeout(retry); clearInterval(beat); if (ws) ws.close(); }
    };
  };
})();
