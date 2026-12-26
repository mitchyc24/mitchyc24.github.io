# miOrbit

A two-player orbital marble game. Installable PWA, no build step, works offline (bots and same-screen).

Live at https://mitchyc24.github.io/apps/miorbit/ as part of miApps. Storage keys and the cache are
prefixed `miorbit`.

## Run it

There is no build step. From the repo root run `python3 -m http.server 8000` and open
http://localhost:8000/apps/miorbit/. Installing and online play both need HTTPS or `localhost`.
When you change files, raise the number in `CACHE` in `sw.js`.

## Files

- `sim.js`: rules and physics. Every tunable number is in `C` at the top.
- `bot.js`: computer player.
- `net.js`: online link. WebRTC, introduced by the free public PeerJS broker.
- `game.js`: 3D scene, input, sound, screens.
- `vendor/`: PeerJS 1.5.4 and three.js r160 (both MIT).
- `fonts/`: Bowlby One and Outfit (SIL Open Font License).

## Online play

The host's browser runs the match, and the guest sends shots and receives the board 18 times a second.
There is no TURN relay, so two strict networks may fail to connect. To add a relay or your own broker,
set `window.MI_PEER` to a PeerJS options object before `game.js` loads.
