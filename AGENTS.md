# AGENTS.md

Instructions for anyone, human or coding agent, who adds or changes an app in this repo.

## What this repo is

**miApps**: a collection of small, independent web apps published by GitHub Pages at
https://mitchyc24.github.io/. The root is a 3D living room that reads `apps.json` and gives each app an artefact
somewhere in it: on a shelf, a wall, the piano, a counter.

- There is no build step. Every file is served exactly as it is in the repo.
- Every app is plain HTML, CSS and JavaScript in its own folder.
- `apps.json` is the registry: if an app isn't listed there, the hub doesn't know it exists.

```
index.html, station.html, hub/, 404.html, manifest.webmanifest   the hub (leave alone unless the task is about the hub)
hub/room.js, hub/room.css, hub/room/                the living room on the landing page (see "The landing page")
hub/links.json                                      sites hosted elsewhere that also get an artefact in the room
hub/subjects.json                                   the subjects on the command station's 3D rack
apps.json                                           the registry
apps/<id>/                                          one folder per app; index.html is its entry
apps/_template/                                     starter to copy for a new app (not listed on the hub)
host/                                               Observatory, the one app that lives outside apps/ (see "Pinned paths")
.github/scripts/check_apps.py                       registry checker, run by CI on every push and PR
```

## Rules

1. **Stay in your folder.** A new app, or a change to one, touches only `apps/<id>/` and that app's entry in
   `apps.json`. Never delete, move, rename or rewrite another app, the hub or `host/` unless the task asks for
   exactly that. Never "replace the repository content" with a new app: this repo used to lose every
   previous app that way.
2. **No build step.** Ship files a browser can run as they are. ES modules (`<script type="module">`) are fine.
   Put third-party libraries in `apps/<id>/vendor/`, or load them from a CDN URL pinned to an exact version
   (`https://cdn.jsdelivr.net/npm/lib@1.2.3/...`). No npm install, bundlers, TypeScript or JSX that need compiling.
3. **Use relative URLs** inside an app (`./style.css`, `js/app.js`, `../../` for the hub). A leading `/` points
   at the site root, not at the app.
4. **Share the origin politely.** Every app is served from `mitchyc24.github.io`, so all of them share one
   localStorage, IndexedDB and Cache Storage.
   - Prefix every localStorage and sessionStorage key with `<id>.` (for example `stride-roulette.settings`).
   - Name IndexedDB databases and Cache Storage caches `<id>` or `<id>-something`.
   - A service worker must live in the app's folder and be registered with `scope: "./"`. Never register one at
     the site root, because it would control every app.
   - Existing apps that predate this rule keep their keys (Stride Roulette uses `sr.`). Don't migrate them unasked.
5. **Mobile first.** Include `<meta name="viewport" content="width=device-width, initial-scale=1">`, a real
   `<title>`, tap targets of 44px or more, and light and dark colour schemes. No horizontal scroll at 360px wide.
6. **Link home.** Give the app a way back to the hub, `<a href="../../">miApps</a>`, unless it is a TV or kiosk
   screen.
7. **Keep secrets out.** Everything here is public. An app that needs an API key asks the user for it and keeps
   it in their browser, the way Stride Roulette does.
8. **Check before you commit:** `python3 .github/scripts/check_apps.py` must print `OK`.

## Adding an app

1. Pick an `id`: lowercase words joined by hyphens (`tide-clock`). It is the folder name, the registry key and
   the storage prefix, so don't change it later.
2. `cp -r apps/_template apps/<id>` and build the app there. Set `APP_ID` in the template's script to the id.
3. Add an entry to the `apps` array in `apps.json` (fields below). New entries can go anywhere, because the hub
   sorts by `updated`.
4. Run the checker, then preview: `python3 -m http.server 8000` from the repo root, open
   http://localhost:8000/, find the card, open the app, and try it at phone width.
5. Commit on a branch and open a PR titled `Add <Name>`. If an issue asked for it, put `Closes #<n>` in the body.

When the work comes from a **New app request** issue, map the form onto the registry: *App name* becomes `name`,
*One-line pitch* becomes `tagline`, *Where will you use it?* becomes `platforms`, and *Category* becomes
`category`. Use the emoji and colours from *Look and feel* if it gives any. *Where does its data live?* picks
the storage approach:

| Answer | Do this |
|---|---|
| Saved in this browser | localStorage for small settings, IndexedDB for records, prefixed with the id (rule 4) |
| Files from my device | File System Access API with an `<input type="file">` / download fallback for Safari and Firefox |
| Fetched live from public APIs | `fetch` from the browser; pick keyless, CORS-enabled APIs |
| Built on a schedule by GitHub Actions | see "Data built by GitHub Actions" below |

## Changing an app

Edit only inside its folder. Bump `updated` in its `apps.json` entry to today's date. If the change affects how
the app is described (what it does, where it runs, its status), update `tagline`, `platforms` or `status` too.

Renaming or moving an app: move the folder, update `path`, and add the old path to `aliases` so the hub's
404 page redirects old links and home-screen shortcuts. Keep the `id` unless the task says otherwise.

## Registry fields (`apps.json`)

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Lowercase words joined by hyphens, unique. The folder name under `apps/`. |
| `name` | yes | Display name. |
| `tagline` | yes | One or two sentences for the card. Say what it does, not how it was built. |
| `path` | yes | Folder relative to the site root, with a trailing slash: `apps/<id>/`. |
| `entry` | no | File in `path` to open instead of `index.html` (Observatory opens `remote.html`, its controls). |
| `action` | no | Label for the card's main action. Defaults to "Open". |
| `icon` | yes | An emoji, or the path of an image relative to the site root (`apps/<id>/icon.svg`). |
| `color` | no | Hex colour for the icon tile, usually the app's accent: `#D7262E`. |
| `category` | yes | The hub's filter chips come from this. Reuse an existing category when one fits. |
| `tags` | no | Extra words the hub's search should match. |
| `platforms` | no | Any of `phone`, `tablet`, `desktop`, `tv`. |
| `status` | yes | `stable`, `beta`, `prototype` or `archived` (archived apps move to the bottom of the hub). |
| `added` | yes | Date it joined the collection, `YYYY-MM-DD`. |
| `updated` | no | Date of the last meaningful change, `YYYY-MM-DD`. The hub sorts by this. |
| `links` | no | Extra buttons on the card: `[{ "label": "Preview", "href": "host/?dev" }]`. `href` is relative to the site root. |
| `aliases` | no | Old paths that should redirect to this app, relative to the site root: `["stride-roulette.html"]`. |

## Pinned paths

- `host/` is **Observatory**. Its address, `https://mitchyc24.github.io/host/`, is registered as the receiver URL
  of Cast app `FB21C379` in the Google Cast SDK Developer Console, so it stays where it is. Moving it means
  changing that URL in the console first.
- The receiver at `host/` also shows other miApps on the TV, over the same Cast app (see "Other miApps on the TV" in
  `host/README.md`). To make an app castable, add it to `TV_APPS` in `host/index.html` and give it a TV mode and a
  sender, the way `apps/quiz-noel-2026/` does (`?tv` and `cast.js`).
- `host/data/data.json` is rebuilt every 15 minutes by `.github/workflows/dashboard-data.yml`. The committed copy
  is a sample; never commit live data.
- The hub is `index.html`, `station.html`, `hub/`, `404.html` and `manifest.webmanifest`.

## The landing page

The root is a first-person living room (`index.html`, `hub/room.js`, `hub/room.css` and the modules in
`hub/room/`): a panelled room with a fireplace and built-in shelves, patio doors onto a deck you can walk out on,
and a lake and hills beyond. Everything is built in code from three.js primitives and canvas textures, so there
are no model or texture files to ship (the one exception is the globe, which borrows `host/assets/earth_day_2k.jpg`).
three.js is loaded from a pinned CDN URL; when WebGL or the CDN is unavailable the page falls back to its
directory, which lists the same things.

| File | What it holds |
|---|---|
| `hub/room.js` | Page chrome: welcome card, directory, details panel. Loads the registry, `hub/links.json` and the scene. |
| `hub/room/scene.js` | Renderer, lighting, the camera and its controls, the name tags over artefacts. |
| `hub/room/kit.js` | Shared materials and textures, room dimensions, and the batcher that merges static parts into few meshes. |
| `hub/room/house.js` | Walls, windows, patio doors, ceiling, fireplace, built-in shelves, deck. |
| `hub/room/outdoors.js` | Sky, terrain, lake, mountains, trees, garden. |
| `hub/room/furniture.js` | Sofas, piano, bar counter, desk, lamps, plants, books; also the list of things you cannot walk through. |
| `hub/room/artefacts.js` | One builder per artefact, and where each one sits. |
| `hub/room/ambience.js` | Fire, sun shafts, dust. |

**Artefacts.** The room makes one for every non-archived entry in `apps.json`, one for the command station, and
one for every entry in `hub/links.json`. An id with a builder in `builders` (in `hub/room/artefacts.js`) gets its
own object: Observatory is the floor globe, Stride Roulette the metronome on the piano. Anything else gets a
framed card showing its icon on a spare shelf of the built-ins, so **a new app appears in the room without
touching the hub**. To give an app a proper object, add a builder keyed by its id: build the model with the kit
(`box`, `cyl`, `lathe`, `at`…; use `k.mesh` and `k.anim` for parts that move), then call `register(item, …)` with
the clickable volume, where its name tag floats, and where the visitor stands to look at it. If it stands on the
floor, add its footprint to `k.obstacles`.

**Links** (`hub/links.json`) are sites hosted somewhere else. Each has an `id` (unique across apps and links),
`name`, `tagline` and an `https://` `href`, plus optional `icon`, `color`, `category` and `action` (the button
label). They open in a new tab. Apps hosted in this repo belong in `apps.json`, not here.

`/?at=<id>` opens the room already standing in front of that artefact, and `/?view=x,z,yaw,pitch` starts the
camera at a given spot (metres and radians; useful for screenshots when you change the room).

The command station artefact (the screen over the credenza) opens `station.html`, which retains the original
hub's three parts:

- **The rack** (`hub/rack.js`, `hub/subjects.json`): a 3D shelf with one model per subject. Each subject in
  `subjects.json` has an `id`, `name`, `blurb`, `icon` (emoji for the no-WebGL fallback), `color` and `model`
  (`globe`, `dish`, `metronome`, `pin`, `console` or `gears`; add a builder to `MODELS` in `rack.js` for a new
  one). It either lists `apps` (ids from `apps.json`, shown in a panel when the subject is picked), optional
  `links` (`[{ "label", "href", "note" }]` for things that are not apps), or a `target` (`#station`, `#tools`)
  to jump to a section. When a new app belongs to a subject, add its id to that subject's `apps`. three.js is
  loaded from a pinned CDN URL; without it the subjects show as a plain grid.
- **The command station** (`hub/station.js`): live public information. It reads `host/data/data.json` (the file
  built for Observatory) and calls keyless public APIs from the browser. Its storage keys start with `miapps.`.
- **Tools & apps** (`hub/hub.js`): the card grid from `apps.json`.

## Data built by GitHub Actions

If an app needs data that a browser can't fetch itself (the source needs a key, has no CORS, or is slow), add a
script under `.github/scripts/` and a step to `.github/workflows/dashboard-data.yml` that writes into
`apps/<id>/data/` before the Pages upload. Keep a small sample file committed so the app works locally, and make
the step tolerate failure so one broken source can't block the whole site's deploy. Observatory's
`build_data.py` is the worked example.

## Deploying

Pushing to `main` deploys the whole site through `.github/workflows/dashboard-data.yml` (Pages source: GitHub
Actions). The same workflow runs every 15 minutes, so a merged change is live within a few minutes either way.
