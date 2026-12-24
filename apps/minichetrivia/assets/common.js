/* Shared by the TV and the phones. Plain, older-style JavaScript on purpose: the 2015 Chromecast runs an old Chrome. */
(function () {
  var C = window.MNT_CONFIG;
  var M = window.MNT = { V: 5 /* raise with every release, with the ?v= in both pages */, MAX: 10, PICKS: [30, 45, 60, 90, 120, 180, 240, 300, 420, 600], ANSWERS: [10, 15, 20, 30, 45, 60, 90], ANSWER_SECS: 20, BONUS: 20, NS: 'urn:x-cast:minichetrivia' };

  M.COLORS = ['#FFC83D', '#45CBE3', '#FF8A5B', '#84D68F', '#FF93C6', '#BFA8FF', '#D9E04E', '#70E3CC', '#A9C8FF', '#F0C79B']; /* mango, lagoon, papaya, palm, bougainvillea, jacaranda, lime, sea glass, sky, sand */

  /* The backdrop. view crops the picture: the whole island on the TV, Teide and the palms on a phone. */
  var SCENE = '<svg viewBox="VB" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><g class="star"><circle cx="231" cy="390" r="1.3"/><circle cx="1117" cy="315" r="1.3"/><circle cx="463" cy="77" r="2.4"/><circle cx="855" cy="117" r="1.3"/><circle cx="295" cy="210" r="1.3"/><circle cx="268" cy="320" r="1.3"/><circle cx="412" cy="24" r="2.4"/><circle cx="491" cy="45" r="1.0"/><circle cx="860" cy="171" r="1.3"/><circle cx="361" cy="269" r="1.8"/><circle cx="1254" cy="129" r="2.4"/><circle cx="269" cy="112" r="1.0"/><circle cx="582" cy="334" r="1.8"/><circle cx="161" cy="276" r="1.8"/><circle cx="253" cy="304" r="2.4"/><circle cx="343" cy="113" r="1.8"/><circle cx="141" cy="26" r="2.4"/><circle cx="999" cy="201" r="1.3"/><circle cx="773" cy="141" r="2.4"/><circle cx="1032" cy="349" r="1.3"/><circle cx="471" cy="98" r="1.8"/><circle cx="1202" cy="107" r="2.4"/><circle cx="63" cy="123" r="1.3"/><circle cx="125" cy="175" r="1.8"/><circle cx="816" cy="64" r="2.4"/><circle cx="305" cy="382" r="2.4"/><circle cx="1066" cy="115" r="2.4"/><circle cx="1164" cy="228" r="1.3"/><circle cx="854" cy="134" r="2.4"/><circle cx="602" cy="249" r="1.3"/><circle cx="483" cy="27" r="1.0"/><circle cx="891" cy="218" r="1.8"/><circle cx="900" cy="80" r="1.0"/><circle cx="932" cy="197" r="1.8"/><circle cx="174" cy="122" r="2.4"/><circle cx="402" cy="295" r="1.0"/><circle cx="1267" cy="77" r="1.0"/><circle cx="606" cy="271" r="2.4"/><circle cx="147" cy="88" r="1.3"/><circle cx="349" cy="276" r="1.0"/><circle cx="923" cy="269" r="1.8"/><circle cx="1036" cy="256" r="2.4"/><circle cx="821" cy="214" r="1.0"/><circle cx="675" cy="133" r="1.8"/><circle cx="1178" cy="304" r="1.8"/><circle cx="1075" cy="55" r="1.8"/><circle cx="192" cy="339" r="2.4"/><circle cx="595" cy="210" r="2.4"/><circle cx="279" cy="386" r="1.0"/><circle cx="819" cy="134" r="1.0"/><circle cx="272" cy="165" r="2.4"/><circle cx="415" cy="21" r="1.3"/><circle cx="1262" cy="305" r="2.4"/><circle cx="63" cy="247" r="1.0"/><circle cx="495" cy="46" r="1.0"/><circle cx="837" cy="28" r="1.0"/><circle cx="547" cy="257" r="1.8"/><circle cx="668" cy="211" r="1.8"/><circle cx="424" cy="27" r="1.8"/><circle cx="1179" cy="399" r="1.3"/><circle cx="50" cy="179" r="1.0"/><circle cx="244" cy="200" r="1.0"/><circle cx="128" cy="319" r="1.3"/><circle cx="1164" cy="91" r="1.8"/><circle cx="924" cy="216" r="2.4"/><circle cx="1057" cy="103" r="1.3"/><circle cx="735" cy="208" r="1.8"/><circle cx="418" cy="208" r="1.0"/><circle cx="561" cy="265" r="1.3"/><circle cx="762" cy="171" r="1.8"/></g><circle class="sun" r="62"/><path class="mt" d="M90 612C260 580 380 545 452 498L512 486C600 446 662 384 700 334L714 322 742 326 758 344C802 402 852 440 898 454L938 446C1010 482 1130 570 1290 612Z"/><path class="cap" d="M700 334L714 322 742 326 758 344 778 369 762 364 750 380 738 358 726 372 714 356 698 368 680 358Z"/><path class="cloud" d="M150 572C190 548 240 552 270 560C300 530 370 528 400 552C440 532 500 536 520 556C570 534 640 538 664 560C710 540 780 540 806 558C850 536 920 540 944 560C990 544 1050 548 1070 562C1110 552 1150 558 1170 574C900 590 420 590 150 572Z"/><path class="sea" d="M-1000 606H2280V720H-1000Z"/><g transform="translate(0 640)"><path class="foam drift" d="M0 0q40 -9 80 0t80 0q40 -9 80 0t80 0q40 -9 80 0t80 0q40 -9 80 0t80 0q40 -9 80 0t80 0q40 -9 80 0t80 0q40 -9 80 0t80 0q40 -9 80 0t80 0q40 -9 80 0t80 0q40 -9 80 0t80 0V4H0Z" opacity=".55"/></g><path class="foam" d="M-1000 674C-300 668 100 678 380 672S900 662 1280 670L2280 672V684H-1000Z"/><path class="sand" d="M-1000 682C-300 676 100 686 380 680S900 670 1280 678L2280 680V760H-1000Z"/><g class="leaf"><g transform="translate(118 690)"><path d="M-12 0C-8 -30 -10 -44 -34 -66L-26 -70C-12 -58 -6 -52 -3 -44L-4 -76H4L5 -46C10 -54 18 -60 30 -72L38 -66C14 -44 10 -26 14 0Z"/><path d="M-74 -70C-70 -98 -40 -112 0 -112S72 -98 76 -70C60 -62 50 -72 38 -64C24 -74 12 -64 0 -72C-12 -64 -24 -74 -36 -64C-50 -74 -62 -62 -74 -70Z"/></g><g transform="translate(1196 694) scale(1)"><path d="M-6 0Q-3 -60 -18 -120h8Q9 -60 8 0Z"/><path transform="translate(-14 -120)" d="M0 0Q50 -19 92 31Q48 5 0 0ZM0 0Q40 -54 73 -9Q38 -31 0 0ZM0 0Q19 -71 35 -34Q18 -52 0 0ZM0 0Q-3 -75 -6 -40Q-3 -56 0 0ZM0 0Q-25 -70 -45 -31Q-23 -50 0 0ZM0 0Q-43 -50 -78 -4Q-41 -27 0 0ZM0 0Q-51 -14 -92 35Q-48 10 0 0Z"/></g><g transform="translate(1112 700) scale(0.8)"><path d="M-6 0Q2 -42 6 -84h8Q14 -42 8 0Z"/><path transform="translate(10 -84)" d="M0 0Q50 -19 92 31Q48 5 0 0ZM0 0Q40 -54 73 -9Q38 -31 0 0ZM0 0Q19 -71 35 -34Q18 -52 0 0ZM0 0Q-3 -75 -6 -40Q-3 -56 0 0ZM0 0Q-25 -70 -45 -31Q-23 -50 0 0ZM0 0Q-43 -50 -78 -4Q-41 -27 0 0ZM0 0Q-51 -14 -92 35Q-48 10 0 0Z"/></g></g></svg>';
  M.scene = function (view) { var d = document.createElement('div'); d.id = 'scene'; d.innerHTML = SCENE.replace('VB', view); document.body.insertBefore(d, document.body.firstChild); };
  /* The day goes by as the game does: day, golden hour, sunset, then stars for the final scores. */
  M.sky = function (phase, round, rounds) {
    if (phase === 'final') return 'night';
    if (!round || phase === 'lobby') return 'day';
    var t = rounds > 1 ? (round - 1) / (rounds - 1) : .5;
    return t < .34 ? 'day' : t < .75 ? 'gold' : 'dusk';
  };

  var T = {
    en: {
      tag: 'Tenerife edition: your obsession, everybody’s question.', join: 'Join the game', scan: 'Scan to join', or: 'or go to', code: 'Code', yourName: 'Your name',
      go: 'Join', startTv: 'Start a game on the TV', openTv: 'Open the TV screen in this browser', castHint: 'Tap the Cast button to put the game on your TV.',
      waitingPlayers: 'Waiting for players', needN: 'You need at least {n} players to start.', hostStarts: '{h} starts the game', host: 'Host', you: 'You',
      rounds: 'Rounds', round: 'Round {n} of {t}', mode: 'Game mode', classic: 'Classic', pairs: 'Pairs', classicHow: 'Everyone names a niche. Everyone answers every question.', pairsHow: 'Pick a topic for each player that only you two would know. If only you two get it right, you both earn 100 extra.',
      estimate: '{q} questions a round, up to {m} minutes in all.', pickPairs: 'What do only you two know?', pickHelp: 'Pick a topic for each player. Shared interests work best.', pickHidden: 'Your topics stay secret until the answers come out.', pickAll: 'Add a topic for {p}.', forP: 'You and {p}',
      whoPair: 'Which two share this one?', pairWas: '{a} picked this for {b}', pairHit: 'Only they knew it! +100 each', pairMine: '{a} + {b} for speed + 100 for your pair', writingPairs: 'One for every pair, both ways', writingMore: 'Writing more questions', switchLang: 'Passer au français', settings: 'Settings', difficulty: 'Difficulty', diffN: 'Difficulty {n}/10', diff1: 'Very easy: almost everyone knows', diff2: 'Easy: you don’t need to follow the topic', diff3: 'Medium: fans know, others can work it out', diff4: 'Hard: keen fans know, others are guessing', diff5: 'Expert: even big fans will struggle', done: 'Done', pickTime: 'Time to choose topics', answerTime: 'Time to answer', pickAuto: 'Set automatically for the number of players', bonusNote: 'A right answer earns up to 20 extra points for speed, whatever the time limit.', defaults: 'Back to the usual settings', less: 'Less: {x}', more: 'More: {x}', toPick: '{d} to choose', toAnswer: '{d} to answer', tvOld: 'The TV is running an older version of the game, so Pairs and other new features won’t work.', tvStop: 'Stop the TV and start again', tvHow: 'Stop casting, then cast again. If the old screen comes back, unplug the Chromecast for 10 seconds.', castAgain: 'The TV has been stopped. Tap the Cast icon to start the new version.', phoneOld: 'This page is out of date.', refresh: 'Refresh', refreshOn: 'Refresh the page on: {n}', tvLang: 'Language on the TV', roundsN: '{n} rounds', roundsN1: '1 round', language: 'Language', langName: 'English', start: 'Start the game', waitHost: 'Waiting for {h} to start.',
      hostNote: 'You’re the host, so you choose the settings.', whatNiche: 'What’s your niche?', nicheHelp: 'Any topic at all. The narrower, the better.', nicheEx: 'Mount Teide, surf wax…',
      lock: 'Lock it in', keep: 'Keep “{n}”', change: 'Change it', choosing: 'choosing…', locked: 'Locked in', nicheIs: 'Your niche: {n}', waitOthers: 'Waiting for the others.',
      writing: 'Writing the questions', writingSub: 'One for each niche', q: 'Question {n} of {t}', from: '{p}’s niche', swapped: 'That topic was swapped', answered: 'Answered', secs: 's',
      right: 'Correct!', wrong: 'Not this time', noAnswer: 'No answer', pts: '{n} pts', plus: '+{n}', speed: '{a} + {b} for speed', answerWas: 'The answer was {a}', nobody: 'Nobody got it', scores: 'Scores', finalScores: 'Final scores',
      wins: '{p} wins!', tie: 'It’s a tie: {p}', again: 'Play again', waitAgain: '{h} can start another game.', place: 'You finished {n} of {t}', lead: 'You’re {n} of {t}',
      noRoom: 'No game found with that code. Check the TV and try again.', full: 'This game is full (10 players).', lost: 'Lost the connection. Reconnecting…', tvGone: 'Can’t hear the TV. Check that it’s still on.', codeLen: 'The code is 4 letters.', nameNeed: 'Enter a name first.', nicheNeed: 'Type a topic first.',
      err: 'The questions couldn’t be written.', errDay: 'Today’s question limit has been reached. Try again tomorrow.', errRoom: 'This room has used all its questions. Restart the TV screen to get a new one.', retry: 'Try again', errTv: '{h} can try again from their phone.', starting: 'Setting up a room…', noServer: 'Can’t reach the game server. Retrying…', end: 'End game', endSure: 'End the game for everyone?', leave: 'Leave', skipped: 'No question could be written for: {n}', look: 'Look at the TV', time: 'Time’s up'
    },
    fr: {
      tag: 'Édition Tenerife : ta passion, la question de tout le monde.', join: 'Rejoindre la partie', scan: 'Balaie le code pour jouer', or: 'ou va à', code: 'Code', yourName: 'Ton nom',
      go: 'Rejoindre', startTv: 'Lancer une partie sur la télé', openTv: 'Ouvrir l’écran télé dans ce navigateur', castHint: 'Touche le bouton Cast pour afficher le jeu sur ta télé.',
      waitingPlayers: 'En attente des joueurs', needN: 'Il faut au moins {n} joueurs pour commencer.', hostStarts: '{h} lance la partie', host: 'Hôte', you: 'Toi',
      rounds: 'Manches', round: 'Manche {n} de {t}', mode: 'Mode de jeu', classic: 'Classique', pairs: 'Duos', classicHow: 'Chacun nomme une niche. Tout le monde répond à toutes les questions.', pairsHow: 'Choisis pour chaque joueur un sujet que vous seuls connaissez. Si vous êtes les deux seuls à avoir la bonne réponse, vous gagnez chacun 100 points de plus.',
      estimate: '{q} questions par manche, jusqu’à {m} minutes en tout.', pickPairs: 'Que savez-vous, juste vous deux?', pickHelp: 'Choisis un sujet pour chaque joueur. Les passions communes marchent le mieux.', pickHidden: 'Tes sujets restent secrets jusqu’aux réponses.', pickAll: 'Ajoute un sujet pour {p}.', forP: 'Toi et {p}',
      whoPair: 'Quel duo partage ce sujet?', pairWas: '{a} l’a choisi pour {b}', pairHit: 'Eux seuls le savaient! +100 chacun', pairMine: '{a} + {b} pour la vitesse + 100 pour ton duo', writingPairs: 'Une par duo, dans les deux sens', writingMore: 'Rédaction d’autres questions', switchLang: 'Switch to English', settings: 'Réglages', difficulty: 'Difficulté', diffN: 'Difficulté {n}/10', diff1: 'Très facile : presque tout le monde le sait', diff2: 'Facile : pas besoin de suivre le sujet', diff3: 'Moyen : les amateurs le savent, les autres peuvent déduire', diff4: 'Difficile : les vrais fans le savent, les autres devinent', diff5: 'Expert : même les grands fans vont hésiter', done: 'Terminé', pickTime: 'Temps pour choisir les sujets', answerTime: 'Temps pour répondre', pickAuto: 'Réglé automatiquement selon le nombre de joueurs', bonusNote: 'Une bonne réponse rapporte jusqu’à 20 points de plus pour la vitesse, peu importe la limite.', defaults: 'Revenir aux réglages habituels', less: 'Moins : {x}', more: 'Plus : {x}', toPick: '{d} pour choisir', toAnswer: '{d} pour répondre', tvOld: 'La télé affiche une ancienne version du jeu : les Duos et les autres nouveautés ne marcheront pas.', tvStop: 'Arrêter la télé et recommencer', tvHow: 'Arrête la diffusion, puis relance-la. Si l’ancien écran revient, débranche le Chromecast 10 secondes.', castAgain: 'La télé est arrêtée. Touche l’icône Cast pour lancer la nouvelle version.', phoneOld: 'Cette page n’est pas à jour.', refresh: 'Actualiser', refreshOn: 'Actualise la page sur : {n}', tvLang: 'Langue sur la télé', roundsN: '{n} manches', roundsN1: '1 manche', language: 'Langue', langName: 'Français', start: 'Commencer la partie', waitHost: 'On attend que {h} lance la partie.',
      hostNote: 'Tu es l’hôte : c’est toi qui choisis les réglages.', whatNiche: 'C’est quoi, ta niche?', nicheHelp: 'N’importe quel sujet. Plus c’est pointu, mieux c’est.', nicheEx: 'Le Teide, la cire de surf…',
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
  M.min = function (mode) { return mode === 'pairs' ? 3 : 2; };
  M.perRound = function (mode, n) { return mode === 'pairs' ? n * (n - 1) : n; };
  M.pickSecs = function (mode, n) { return mode === 'pairs' ? Math.max(120, 20 * (n - 1)) : 60; }; /* unless the host sets it */
  M.DIFF = { classic: 5, pairs: 7 }; /* usual difficulty, out of 10 */
  M.dur = function (s) { var m = Math.floor(s / 60), r = s % 60; return (m ? m + ' min' : '') + (m && r ? ' ' : '') + (r ? r + ' s' : ''); };
  M.estimate = function (mode, n, rounds, pick, answer) { /* the longest it can take: every timer runs out */
    n = Math.max(n, M.min(mode)); var q = M.perRound(mode, n);
    return M.t('estimate', { q: q, m: Math.ceil((rounds * (pick + 6 + q * (answer + 8.4)) + (rounds - 1) * 6.5) / 60) });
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
