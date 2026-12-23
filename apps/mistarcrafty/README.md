# miStarCrafty

A two-player strategy board game for phones, and a StarCraft parody: three factions, mineral water mining,
one action a turn, on a pool of maps with rocks, ramps and high ground. Play the AI, or host a game and
share a lobby code with a friend. Installs as a progressive web app.

Live at https://mitchyc24.github.io/apps/mistarcrafty/ as part of miApps. Storage keys and the cache are
prefixed `mistarcrafty`.

## Run it

There is no build step. From the repo root run `python3 -m http.server 8000` and open
http://localhost:8000/apps/mistarcrafty/. Installing and online play both need HTTPS or `localhost`.

## Files

| File | What it is |
| --- | --- |
| `index.html`, `css/app.css` | Screens and styling |
| `js/maps.js` | The map pool, drawn as text. Add a map here and it shows up everywhere |
| `js/engine.js` | Rules. Pure and deterministic: unit stats, costs, terrain rules and all constants are at the top |
| `js/ai.js`, `js/ai-worker.js` | Alpha-beta AI and the worker that runs it |
| `js/net.js` | Lobby-code multiplayer over WebRTC (PeerJS), plus a two-tab test link |
| `js/board.js` | The ground: terrain (tilted or top-down, turned in quarter turns), markers, labels, and which square a tap means |
| `js/zoom.js` | Pinch, wheel and button zoom with panning, as a CSS transform on the board inside its frame |
| `js/view-hd.js` | Animated 3D figures (three.js, fetched only when this view is used) |
| `js/view-lowpoly.js`, `js/sprites.js` | Low-poly figures: small 3D models projected once to flat-shaded SVG. Also used for icons |
| `js/app.js` | Interface and game flow |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline cache and install metadata. Bump `VERSION` in `sw.js` when you publish a change |
| `vendor/` | PeerJS 1.5.4 and three.js r160 (both MIT) |
| `fonts/` | Chakra Petch and IBM Plex Sans (SIL Open Font License) |

## Maps and terrain

A map in `js/maps.js` is two small text pictures of its south half (the north half is the same picture
turned 180 degrees): `land` for rocks, springs and starting pieces, and `high` for low ground, ramps and
high ground. The file's header lists the symbols. The rules that terrain adds are described at the top of
`js/engine.js` and under "Terrain" in the game's How to play.

## Names

The game was first called miSkirmish and lived in `apps/miskirmish/`. `apps.json` lists that path as an
alias, so old links redirect, and on first launch `js/app.js` moves the old saved game and settings over
and removes the old offline copy. Piece and faction ids in the code keep their first names (`swarm`,
`sentinel`, `hive`…) because saves and online play use them; display names are in `js/engine.js`.

## Online play

The host's phone is the server. A public PeerJS broker (`0.peerjs.com`) only introduces the two
phones; after that, moves travel directly between them. Each side runs the same rules engine and
exchanges actions; the host's copy of the game wins any disagreement. The lobby prefix in `js/net.js`
carries a number that changes with the rules, so an out-of-date copy cannot join a newer game.

Joining has two steps, and the screens say which one failed. First the broker finds the lobby
("Looking for lobby…"). Then the two phones try to reach each other directly ("Found lobby…
Connecting to your friend…"). The second step fails on networks that block direct links between
devices: many mobile carriers, guest Wi-Fi, offices. PeerJS's free relay is listed as a fallback in
`peerOptions()` in `js/net.js`, but it carries no promise of working. A relay of your own (TURN) is
the dependable fix; add it to `iceServers` there. Its credentials would be public in this repo, so
use short-lived ones.

Test switches, added to the address:

| Switch | What it does |
|---|---|
| `?ice=relay` | Allows relayed links only. If a game still connects, the relay works from that network. |
| `?broker=host:port` | Uses a PeerJS broker of your own (`npx peerjs --port 9000`) for testing without the public one. |

To test both sides on one computer without the broker, open two tabs:

    http://localhost:8000/apps/mistarcrafty/?net=local
    http://localhost:8000/apps/mistarcrafty/?net=local&slot=b

## Balance

Costs, ranges and maps were tuned from AI-versus-AI games, so treat them as a first pass.
