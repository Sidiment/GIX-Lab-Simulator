# Lab Inventory, Claude build v1

A multiplayer pixel map of the GIX maker space where everyone keeps the lab's inventory up to date together.
Walk around, find items, fix their status, restock, post and answer requests, return lost things, earn points and badges, and fill the shared monthly lab goal.

This folder is Claude's build. It does not touch the prototype files or the GPT version.

## Run it

You need Node.js 18 or newer. There are no packages to install.

```
cd "claude/v1"
node server/server.js
```

Open http://localhost:8080. The server also prints its network address (for example http://10.0.0.12:8080). Anyone on the same Wi-Fi can open that address and they will see each other move in real time.

Progress is saved to `save/world.json` every second and on Ctrl+C. Delete that file to reset the lab to the sample data.

No server? Open the folder with any static web server (for example `python3 -m http.server`). The game then runs offline in one browser and saves to that browser only.

## Play

- WASD or arrow keys to walk, click a spot to walk there.
- E (or click) next to a shelf, rack or bench opens what is inside.
- `/` searches every item. Pick a result and a find quest guides you there (+5 points when you arrive).
- In an item panel: change status, move it to another slot, restock (student lab staff only), read its tutorial or data sheet, or ask about it.
- Top bar: Requests, Missions (things that need restocking or fixing), Lost and found, Leaderboard, undo, sound, help.

Join with just a name and a colour. Your identity stays in that browser. Student lab staff and lab staff enter the staff code from `data/sim/config.json` (default `gix-staff`, change it before sharing).

## Sample data

Items, stock counts, tutorials and the two sample requests are made up so the game has something in it. Replace `data/sim/inventory.json` with the real list when it is ready. Only the maker space (CNC rooms, wood shop, lab staff room, electronics room) is laid out in detail; the grey rooms are placeholders until there is a floor plan.

## How the code is organised

Follows the plan doc (Jonas Tyroller's architecture): data first, isolated systems, small glue, fixed order, simulation separate from view.

```
data/sim/     the database: layout, inventory, game rules, config, tutorials, strings, requests
data/view/    theme colours and pixel sprite recipes
src/sim/systems/   layout, inventory, search, movement, requests, lostfound, quests, progress, history, players, persistence
src/sim/glue/      world (one state object), commands (the one place actions are applied, in a fixed order), rewards
src/view/systems/  map, avatars, effects, HUD, search bar, item panel, boards, join screen, toasts, quest tracker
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
