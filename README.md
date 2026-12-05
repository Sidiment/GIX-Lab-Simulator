# GIX Lab Simulator

A multiplayer pixel map of the GIX maker space where everyone keeps the lab's inventory up to date together.

**Play it:** https://sidiment.github.io/GIX-Lab-Simulator/

## Versions

Each version lives in its own folder and stays playable at its own link. The root page opens the latest one.

| Version | Folder | Link |
|---|---|---|
| v4 (latest): map editor for lab staff | [`v4/`](v4/) | https://sidiment.github.io/GIX-Lab-Simulator/v4/ |
| v3 | [`v3/`](v3/) | https://sidiment.github.io/GIX-Lab-Simulator/v3/ |
| v2 | [`v2/`](v2/) | https://sidiment.github.io/GIX-Lab-Simulator/v2/ |
| v1 | [`v1/`](v1/) | https://sidiment.github.io/GIX-Lab-Simulator/v1/ |

To publish a new version, add its folder (for example `v2/`) and point `index.html` at it.

## Online vs. multiplayer

The GitHub Pages link runs in **single-player mode**: the game runs in your browser and saves to that browser only, so other people's changes don't show up.
Real-time multiplayer needs the small Node server in each version folder:

```
cd v4
node server/server.js   # then open http://localhost:8080
```

Anyone on the same Wi-Fi can open the network address the server prints. See [`v4/README.md`](v4/README.md) for controls and details.

## Feedback

Open an [issue](https://github.com/Sidiment/GIX-Lab-Simulator/issues) with what you tried, what you expected, and a screenshot if you can.
