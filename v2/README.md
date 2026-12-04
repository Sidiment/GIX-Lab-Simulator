# Lab Inventory, Claude build v2

A multiplayer pixel map of the GIX maker space where everyone keeps the lab's inventory up to date together.
Walk around, find items, fix their status, restock, post and answer requests, return lost things, earn points and badges, and fill the shared monthly lab goal.

This folder is Claude's build. It does not touch the prototype files, the GPT version, or claude/v1.

## What changed from v1 (from Toby's feedback)

- Simple first. The screen has three main actions: the search box (find an item), "Ask for something", and the "Restock list". Lost and found, the thank-you board, undo, sound and the guide sit in one "More" menu.
- No game pop-ups. Points, badges and find-it quests no longer pop up. Points still count quietly on the thank-you board.
- Obvious interaction. Hovering a shelf outlines it and says "Click to see what is inside". Clicking a shelf or a search result opens it right away, from anywhere; the map glides to it. Walking is optional.
- First-time guide: three numbered cards (find, ask, tell us when it runs low), shown once.
- Plain buttons on each item: Running low, Can't find it, Broken, It's fine now. Moving an item and asking about it are folded under one line.
- Three roles, each with a visible name tag and its own permissions. Everyone sees the same information.
  - Student (dark tag): find, report, move items, ask and help, lost and found.
  - Student lab staff (blue ◆ tag): all of that, plus restock.
  - Lab staff (red ★ tag): all of that, plus close or delete any request.
- A search with no match offers "Ask for ..." in one click.

## Run it

You need Node.js 18 or newer. There are no packages to install.

```
cd v2
node server/server.js
```

Open http://localhost:8080. The server also prints its network address (for example http://10.0.0.12:8080). Anyone on the same Wi-Fi can open that address and they will see each other move in real time.

Progress is saved to `save/world.json` every second and on Ctrl+C. Delete that file to reset the lab to the sample data.

No server? Open the folder with any static web server (for example `python3 -m http.server`). The game then runs offline in one browser and saves to that browser only.

## Play

- Type in the search box (or press `/`) to find an item. Pick a result and its shelf opens.
- Click any shelf, rack or bench to see what is inside.
- "Ask for something" posts a request everyone sees. "Restock list" shows what is running low.
- Walking is optional: arrow keys or WASD, or click the floor.

Join with a name and a role. Your identity stays in that browser. Student lab staff and lab staff enter the staff code from `data/sim/config.json` (default `gix-staff`, change it before sharing). Roles and their permissions are in `data/sim/game.json`.

## Sample data

Items, stock counts, tutorials and the two sample requests are made up so the game has something in it. Replace `data/sim/inventory.json` with the real list when it is ready. Only the maker space (CNC rooms, wood shop, lab staff room, electronics room) is laid out in detail; the grey rooms are placeholders until there is a floor plan.

## How the code is organised

Follows the plan doc (Jonas Tyroller's architecture): data first, isolated systems, small glue, fixed order, simulation separate from view.

```
data/sim/     the database: layout, inventory, game rules, config, tutorials, strings, requests
data/view/    theme colours and pixel sprite recipes
src/sim/systems/   layout, inventory, search, movement, requests, lostfound, quests, progress, history, players, persistence
src/sim/glue/      world (one state object), commands (the one place actions are applied, in a fixed order), rewards
src/view/systems/  map, avatars, effects, HUD, search bar, item panel, boards, guide, join screen, toasts
src/view/glue/     input
src/net/           server connection, offline host
src/app.js         the fixed frame loop: input, movement, send, host tick, camera, draw, panels
server/server.js   serves the page, runs the same simulation, broadcasts the world
tools/             data validator, simulation smoke test, sprite builder
```

Rules: the simulation never imports the view, systems never import each other, and every change to the world goes through `src/sim/glue/commands.js`.

## Checks

```
node tools/validate_data.mjs   # references, overlaps, walls, every object reachable
node tools/smoke_test.mjs      # simulation rules
python3 tools/build_sprites.py # regenerate data/view/sprites.json
```
