/*
  Quiz de party de Noël 2026 : les catégories « de party », en plus des 100 questions de questions.js.

  Trois genres de cartes, reconnus par leur champ t :
    t: "qui"    « Qui parmi nous… » : q est la fin de la phrase. Tout le monde pointe à trois, sans point.
    t: "emoji"  énigme en émojis : k = "Pays" | "Film" | "Expression", e = les émojis, a = la réponse, x = le mot de la fin.
    t: "defi"   défi : q = le titre, d = la consigne, s = durée du chrono en secondes (facultatif),
                m = le matériel (facultatif). Un défi vaut 2 points.

  Les émojis choisis existent tous depuis 2019 ou avant, pour s'afficher même sur un vieil ordinateur
  (aucun drapeau : Windows ne les dessine pas).
*/
(function () {
  window.QUIZ_CATEGORIES.push(
    { id: "emoji", name: "Énigmes en émojis", icon: "🧩", color: "#8e5bd0" },
    { id: "qui", name: "Qui parmi nous…", icon: "👉", color: "#d6577a" },
    { id: "defi", name: "Défis", icon: "🎯", color: "#17a2a2" }
  );

  window.QUIZ_QUESTIONS.push(
    /* ── Énigmes en émojis : pays ── */
    { id: "emo01", c: "emoji", t: "emoji", k: "Pays", e: "🍁🏒🥞", a: "Le Canada", x: "Du sirop d'érable, du hockey et des crêpes : on est chez nous!" },
    { id: "emo02", c: "emoji", t: "emoji", k: "Pays", e: "🥖🧀🍷🥐", a: "La France", x: "Baguette, fromage, vin et croissant : le parfait cliché." },
    { id: "emo03", c: "emoji", t: "emoji", k: "Pays", e: "🍕🍝🛵", a: "L'Italie", x: "Une pizza, des pâtes et une balade en scooter. Mamma mia!" },
    { id: "emo04", c: "emoji", t: "emoji", k: "Pays", e: "🦘🐨🏄", a: "L'Australie", x: "Là-bas, Noël tombe en plein été : on le fête souvent à la plage." },
    { id: "emo05", c: "emoji", t: "emoji", k: "Pays", e: "🌮🌵🌶️", a: "Le Mexique", x: "La destination soleil préférée des Québécois frileux." },
    { id: "emo06", c: "emoji", t: "emoji", k: "Pays", e: "🍣🗻🌸", a: "Le Japon", x: "Des sushis, le mont Fuji et des cerisiers en fleurs." },
    { id: "emo07", c: "emoji", t: "emoji", k: "Pays", e: "🐫🔺🏜️", a: "L'Égypte", x: "Un chameau, des pyramides et beaucoup de sable." },
    { id: "emo08", c: "emoji", t: "emoji", k: "Pays", e: "☘️🍺🌈", a: "L'Irlande", x: "Un trèfle, une bonne pinte et un trésor au pied de l'arc-en-ciel." },
    { id: "emo09", c: "emoji", t: "emoji", k: "Pays", e: "🧀⛰️⌚🍫", a: "La Suisse", x: "Fromage, montagnes, montres et chocolat : difficile de se tromper." },
    { id: "emo10", c: "emoji", t: "emoji", k: "Pays", e: "🌷🚲🧀", a: "Les Pays-Bas", x: "Des tulipes, des vélos partout et du gouda." },

    /* ── Énigmes en émojis : films ── */
    { id: "emo11", c: "emoji", t: "emoji", k: "Film", e: "🏠👦🎄😱", a: "Maman, j'ai raté l'avion!", x: "Kevin McCallister défend sa maison depuis 1990." },
    { id: "emo12", c: "emoji", t: "emoji", k: "Film", e: "🚢🧊💔", a: "Titanic", x: "Et oui, il y avait de la place pour deux sur la porte." },
    { id: "emo13", c: "emoji", t: "emoji", k: "Film", e: "🦁👑", a: "Le Roi lion", x: "Hakuna matata!" },
    { id: "emo14", c: "emoji", t: "emoji", k: "Film", e: "❄️👸⛄", a: "La Reine des neiges", x: "« Libérée, délivrée »… vous l'avez dans la tête maintenant. De rien." },
    { id: "emo15", c: "emoji", t: "emoji", k: "Film", e: "🦖🏝️🚙", a: "Le Parc jurassique", x: "Le classique de Steven Spielberg, sorti en 1993." },
    { id: "emo16", c: "emoji", t: "emoji", k: "Film", e: "🧝🎅🗽", a: "Le lutin (Elf)", x: "Will Ferrell en lutin géant perdu à New York." },
    { id: "emo17", c: "emoji", t: "emoji", k: "Film", e: "💚😠🎄🎁", a: "Le Grincheux", x: "Celui qui voulait gâcher Noël, joué par Jim Carrey en 2000." },
    { id: "emo18", c: "emoji", t: "emoji", k: "Film", e: "🚂🎫🎅", a: "Le Boréal-Express", x: "Tous à bord pour le pôle Nord! Tom Hanks y joue plusieurs rôles." },
    { id: "emo19", c: "emoji", t: "emoji", k: "Film", e: "🏒🍺🧔🧔", a: "Les Boys", x: "La ligue de garage la plus célèbre du Québec, depuis 1997." },
    { id: "emo20", c: "emoji", t: "emoji", k: "Film", e: "⛄🏰⚔️🧒", a: "La Guerre des tuques", x: "« La guerre, la guerre, c'est pas une raison pour se faire mal! »" },

    /* ── Énigmes en émojis : expressions ── */
    { id: "emo21", c: "emoji", t: "emoji", k: "Expression", e: "🎁👅🐱", a: "Donner sa langue au chat", x: "Autrement dit : abandonner et demander la réponse." },
    { id: "emo22", c: "emoji", t: "emoji", k: "Expression", e: "🌧️🥤🧍", a: "Il pleut à boire debout", x: "Comme pendant l'été 2026 à Ottawa, le plus pluvieux de son histoire." },
    { id: "emo23", c: "emoji", t: "emoji", k: "Expression", e: "⏳🐔🦷", a: "Quand les poules auront des dents", x: "Autrement dit : jamais." },
    { id: "emo24", c: "emoji", t: "emoji", k: "Expression", e: "💸👀", a: "Coûter les yeux de la tête", x: "Comme l'épicerie du réveillon." },
    { id: "emo25", c: "emoji", t: "emoji", k: "Expression", e: "🥶🦆", a: "Un froid de canard", x: "L'expression viendrait de la chasse au canard, qui se pratique par temps glacial." },
    { id: "emo26", c: "emoji", t: "emoji", k: "Expression", e: "🤕⬇️🍎🍎", a: "Tomber dans les pommes", x: "Autrement dit : s'évanouir." },
    { id: "emo27", c: "emoji", t: "emoji", k: "Expression", e: "🍒🍨", a: "La cerise sur le sundae", x: "En France, on la met plutôt sur le gâteau." },
    { id: "emo28", c: "emoji", t: "emoji", k: "Expression", e: "🦶🦶👢", a: "Avoir les deux pieds dans la même bottine", x: "Se dit de quelqu'un de maladroit ou de pas très débrouillard." },
    { id: "emo29", c: "emoji", t: "emoji", k: "Expression", e: "🗣️🎩", a: "Parler à travers son chapeau", x: "Parler sans savoir de quoi on parle. Toute ressemblance avec un joueur ici présent…" },
    { id: "emo30", c: "emoji", t: "emoji", k: "Expression", e: "🚫👋🥔", a: "Lâche pas la patate!", x: "Autrement dit : n'abandonne pas!" },

    /* ── Qui parmi nous… ── */
    { id: "qui01", c: "qui", t: "qui", q: "se réveillerait quelque part sans savoir comment il est arrivé là?" },
    { id: "qui02", c: "qui", t: "qui", q: "irait le plus loin à Survivor Québec?" },
    { id: "qui03", c: "qui", t: "qui", q: "serait éliminé en premier à Occupation Double?" },
    { id: "qui04", c: "qui", t: "qui", q: "resterait pris dans un banc de neige avec ses pneus d'été en décembre?" },
    { id: "qui05", c: "qui", t: "qui", q: "pleurerait devant un film de Noël quétaine?" },
    { id: "qui06", c: "qui", t: "qui", q: "emballerait ses cadeaux le 24 décembre à 23 h?" },
    { id: "qui07", c: "qui", t: "qui", q: "survivrait le plus longtemps à une apocalypse de zombies?" },
    { id: "qui08", c: "qui", t: "qui", q: "mangerait le reste de la tourtière en cachette pendant la nuit?" },
    { id: "qui09", c: "qui", t: "qui", q: "deviendrait célèbre à cause d'une vidéo virale embarrassante?" },
    { id: "qui10", c: "qui", t: "qui", q: "redonnerait en cadeau un cadeau reçu l'an dernier?" },
    { id: "qui11", c: "qui", t: "qui", q: "s'endormirait en premier au réveillon?" },
    { id: "qui12", c: "qui", t: "qui", q: "se perdrait même avec un GPS?" },
    { id: "qui13", c: "qui", t: "qui", q: "chanterait au karaoké sans que personne le lui demande?" },
    { id: "qui14", c: "qui", t: "qui", q: "gagnerait Big Brother Célébrités grâce à ses stratégies douteuses?" },
    { id: "qui15", c: "qui", t: "qui", q: "dépenserait un gros lot de loterie en moins d'un an?" },
    { id: "qui16", c: "qui", t: "qui", q: "oublierait son propre anniversaire?" },
    { id: "qui17", c: "qui", t: "qui", q: "partirait vivre dans un chalet au fond du bois, sans Internet?" },
    { id: "qui18", c: "qui", t: "qui", q: "est sur la liste des vilains du père Noël cette année?" },
    { id: "qui19", c: "qui", t: "qui", q: "jaserait encore dans le portique une heure après avoir dit « bon, on va y aller »?" },
    { id: "qui20", c: "qui", t: "qui", q: "ferait jouer de la musique de Noël dès le 1er novembre?" },

    /* ── Défis ── */
    { id: "def01", c: "defi", t: "defi", q: "Le bonhomme aveugle", s: 60, m: "papier, crayons, tuques",
      d: "Un artiste par équipe, la tuque descendue sur les yeux. Vous avez 60 secondes pour dessiner le plus beau bonhomme de neige. Le groupe vote!" },
    { id: "def02", c: "defi", t: "defi", q: "Fredonne-moi Noël",
      d: "L'animateur chuchote un air de Noël à un joueur, qui le fredonne sans paroles. La première équipe à nommer la chanson l'emporte." },
    { id: "def03", c: "defi", t: "defi", q: "Mime d'hiver",
      d: "L'animateur choisit une corvée d'hiver : gratter le pare-brise, pelleter l'entrée, habiller un enfant en habit de neige… Un joueur la mime, et la première équipe à deviner gagne." },
    { id: "def04", c: "defi", t: "defi", q: "Le meilleur « Ho! Ho! Ho! »",
      d: "Un père Noël par équipe : offrez-nous votre plus beau « Ho! Ho! Ho! ». Le groupe vote à l'applaudimètre." },
    { id: "def05", c: "defi", t: "defi", q: "La chaîne de Noël",
      d: "À tour de rôle, chaque équipe nomme un mot lié à Noël. Trois secondes pour répondre, aucune répétition permise. La première équipe qui bloque perd!" },
    { id: "def06", c: "defi", t: "defi", q: "Emballage à deux mains", s: 90, m: "papier d'emballage, ruban adhésif, un objet à emballer par équipe",
      d: "Deux joueurs par équipe, chacun avec une main dans le dos : emballez un objet en 90 secondes. Le plus bel emballage gagne." },
    { id: "def07", c: "defi", t: "defi", q: "Chorale express", s: 30,
      d: "Chaque équipe a 30 secondes pour se préparer, puis chante le refrain de « Vive le vent ». La meilleure prestation (ou la plus drôle) gagne." },
    { id: "def08", c: "defi", t: "defi", q: "Le renne de la mauvaise main", s: 45, m: "papier, crayons",
      d: "Un artiste par équipe dessine un renne avec sa mauvaise main, en 45 secondes. Le groupe vote!" },
    { id: "def09", c: "defi", t: "defi", q: "Lancer de la tuque", m: "une tuque, une cible (un verre vide, un soulier…)",
      d: "Un joueur par équipe lance une tuque vers une cible posée à trois mètres. Trois essais chacun : le lancer le plus proche gagne." },
    { id: "def10", c: "defi", t: "defi", q: "Regard de glace",
      d: "Un joueur par équipe, face à face. Le premier qui rit ou qui détourne le regard perd. Les autres ont le droit de faire des grimaces!" },
    { id: "def11", c: "defi", t: "defi", q: "Joyeux Noëëëël",
      d: "Un chanteur par équipe tient la note sur « Joyeux Noëëëël » le plus longtemps possible, sans reprendre son souffle. Tous en même temps, c'est plus drôle." },
    { id: "def12", c: "defi", t: "defi", q: "Flocon express", s: 60, m: "papier (ciseaux facultatifs)",
      d: "Un joueur par équipe déchire ou découpe le plus beau flocon de neige dans une feuille de papier, en 60 secondes. Le groupe vote!" }
  );
})();
