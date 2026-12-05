# Lab Inventory, Claude build v4

A multiplayer pixel map of the GIX maker space where everyone keeps the lab's inventory up to date together.
Walk around, find items, fix their status, restock, post and answer requests, return lost things, earn points and badges, and fill the shared monthly lab goal.

This folder is Claude's build. It does not touch the prototype files, the GPT version, or claude/v1, v2 and v3.

## New in v4 (from Toby's v3 feedback)

- Map editor for lab staff (press `B`, or More → Edit map). Drag on open floor to draw a box; the panel shows its size in tiles and pixels (16 px tiles). Pick a type that fits, or make a new type with that size. Click an object to select it, drag to move, `D` to copy, `Delete` to remove (a shelf that still holds items cannot be removed). A box over a wall or another object turns red.
- Types work like prefabs: every object has a type (label, size, what it opens: shelf / request board / lost and found / nothing, blocks walking or not, shelf names, description, picture). Edit a type and every object of that type changes.
- Pictures: paste an image (Ctrl/Cmd+V) or upload one. It is shrunk to at most 4× the object's size and stored with the type.
- AI picture description: each type shows a ready-to-copy prompt with the exact pixel size, the 3/4 view, the style rules and the game's colour palette, so pictures made with an AI image tool match the rest of the map.
- Freshness: every item says when it was last checked and by whom. "✓ Still here" confirms it (1 point, with a cooldown). Items not checked for 30 days get a ⏰ chip and appear under "Needs a check" on the restock list.
- Everyone sees map changes live. Only lab staff can edit the map (`data/sim/game.json` → permissions).

## Earlier changes (v3)

### v3 (from Toby's v2 feedback)

- Everyone helps record the lab: open a shelf, tap "Add an item here". It shows as "Waiting for approval" until student lab staff or lab staff approve it (they can fix the name or count first). Approved items earn points.
- Monthly MVP: the thank-you board shows this month's helpers; when a month ends, the top helper is announced on the notice board.
- Every button shows its keyboard shortcut; press `?` for the full list. Walking is arrow keys only, so letters are free for shortcuts.
- Messages (`M`): a public lab chat and private messages. Click a person on the map to message them. Private messages are only sent to the two people (whoever runs the server can still read the save file). Lab staff can remove public messages.
- Notice board (`N`): lab staff post and pin announcements, and edit opening hours and the staff schedule.
- Separate codes: student lab staff use `gix-assist`, lab staff use `gix-staff` (in `data/sim/config.json`, change both before sharing).
- Newcomers spawn spread out along the hallway.

## Earlier changes (v2)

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

With friends: run the server on one computer and share the network address it prints. If UW Wi-Fi blocks devices from reaching each other, use a phone hotspot, or run `npx cloudflared tunnel --url http://localhost:8080` for a temporary public link.

You need Node.js 18 or newer. There are no packages to install.

```
cd "claude/v4"
node server/server.js
```

Open http://localhost:8080. The server also prints its network address (for example http://10.0.0.12:8080). Anyone on the same Wi-Fi can open that address and they will see each other move in real time.

Progress is saved to `save/world.json` every second and on Ctrl+C. Delete that file to reset the lab to the sample data.

No server? Open the folder with any static web server (for example `python3 -m http.server`). The game then runs offline in one browser and saves to that browser only.

## Play

- Type in the search box (or press `/`) to find an item. Pick a result and its shelf opens.
- Click any shelf, rack or bench to see what is inside.
- "Ask for something" posts a request everyone sees. "Restock list" shows what is running low.
- Walking is optional: arrow keys, or click the floor.

Join with a name and a role. Your identity stays in that browser. Student lab staff and lab staff each enter their own code from `data/sim/config.json` (defaults `gix-assist` and `gix-staff`; change them before sharing). Roles and their permissions are in `data/sim/game.json`.

## Sample data

Items, stock counts, tutorials and the two sample requests are made up so the game has something in it. Replace `data/sim/inventory.json` with the real list when it is ready. Only the maker space (CNC rooms, wood shop, lab staff room, electronics room) is laid out in detail; the grey rooms are placeholders until there is a floor plan.

## How the code is organised

Follows the plan doc (Jonas Tyroller's architecture): data first, isolated systems, small glue, fixed order, simulation separate from view.

```
data/sim/     the database: layout, inventory, game rules, config, tutorials, strings, requests, lab-info (notices, hours, schedule)
data/view/    theme colours and pixel sprite recipes
src/sim/systems/   layout, inventory, search, movement, requests, lostfound, quests, progress, history, players, persistence, submissions, messages, board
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
