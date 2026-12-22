# miStarCrafty

A two-player strategy board game for phones: three factions, mineral water mining, one action a turn.
Play the AI, or host a game and share a lobby code with a friend. Installs as a progressive web app.

Live at https://mitchyc24.github.io/apps/miskirmish/ as part of miApps. Storage keys and the cache are prefixed `miskirmish`.

## Run it

There is no build step. From the repo root run `python3 -m http.server 8000` and open
http://localhost:8000/apps/miskirmish/. Installing and online play both need HTTPS or `localhost`.

A StarCraft parody. The folder, storage keys and piece ids in the code keep their original names
(`miskirmish`, `swarm`, `sentinel`…) so saves and links keep working; display names are in `js/engine.js`.

## Files

| File | What it is |
| --- | --- |
| `index.html`, `css/app.css` | Screens and styling |
| `js/engine.js` | Rules. Pure and deterministic: unit stats, costs, the map and all constants are at the top |
| `js/ai.js`, `js/ai-worker.js` | Alpha-beta AI and the worker that runs it |
| `js/net.js` | Lobby-code multiplayer over WebRTC (PeerJS), plus a two-tab test link |
| `js/sprites.js` | Low-poly figures: small 3D models projected to flat-shaded SVG for the fixed isometric view |
| `js/app.js` | Interface and game flow |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline cache and install metadata. Bump `VERSION` in `sw.js` when you publish a change |
| `vendor/peerjs.min.js` | PeerJS 1.5.4 (MIT) |
| `fonts/` | Chakra Petch and IBM Plex Sans (SIL Open Font License) |

## Online play

The host's phone is the server. A public PeerJS broker (`0.peerjs.com`) only introduces the two
phones; after that, moves travel directly between them. Each side runs the same rules engine and
exchanges actions; the host's copy of the game wins any disagreement.

To test both sides on one computer without the broker, open two tabs:

    http://localhost:8000/apps/miskirmish/?net=local
    http://localhost:8000/apps/miskirmish/?net=local&slot=b

## Balance

Costs and ranges were tuned from AI-versus-AI games, so treat them as a first pass.
