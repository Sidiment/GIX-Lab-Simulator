// Local host glue: runs the simulation inside this browser when no server is running.
// Same interface as the remote host, so the rest of the app does not care which one it gets.

import { createWorld, attachLayout } from '../sim/glue/world.js';
import { applyCommand } from '../sim/glue/commands.js';
import { serialize, deserialize, publicSnapshot } from '../sim/systems/persistence.js';
import { publicView } from '../sim/systems/players.js';
import { visibleTo } from '../sim/systems/messages.js';

const SAVE_KEY = 'lab-world-v4';

export function createLocalHost(data) {
  let world = createWorld(data);
  try {
    const saved = localStorage.getItem(SAVE_KEY);
    if (saved) { deserialize(world, saved); attachLayout(world, data); }
  } catch (e) { console.warn('Could not load saved world', e); }

  const queue = [];
  let listeners = { snapshot: () => {}, events: () => {}, presence: () => {} };
  let dirty = true;
  let viewer = null;

  return {
    mode: 'local',
    connect(handlers) { listeners = { ...listeners, ...handlers }; dirty = true; },
    send(cmd) { queue.push(cmd); return Promise.resolve(); },
    setViewer(identity) { viewer = identity ? identity.id : null; dirty = true; },
    // Called once per frame by the update loop, so commands apply in a known order.
    tick() {
      const all = [];
      let errors = [];
      while (queue.length) {
        const cmd = queue.shift();
        const res = applyCommand(world, data, cmd);
        if (!res.ok) errors.push({ cmd, error: res.error });
        all.push(...res.events);
        if (res.changed) dirty = true;
      }
      if (all.length) listeners.events(all.filter((e) => !e.onlyFor || e.onlyFor.includes(viewer)));
      for (const e of errors) listeners.events([{ kind: 'error', player: e.cmd.player, error: e.error, command: e.cmd.type }]);
      if (dirty) {
        dirty = false;
        listeners.snapshot(publicSnapshot(world, publicView, viewer, visibleTo));
        try { localStorage.setItem(SAVE_KEY, serialize(world)); } catch (e) { /* storage full or blocked */ }
      }
      const others = {};
      for (const p of Object.values(world.players)) others[p.id] = { x: p.x, y: p.y, dir: p.dir, lastSeen: p.lastSeen };
      listeners.presence(others);
    },
    reset() { localStorage.removeItem(SAVE_KEY); world = createWorld(data); dirty = true; },
  };
}
