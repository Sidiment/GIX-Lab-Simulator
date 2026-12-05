// Startup glue: builds a fresh world from the database (data/sim/*.json).

import { buildGrid } from '../systems/layout.js';

const clone = (o) => JSON.parse(JSON.stringify(o));

export function createWorld(data) {
  const world = {
    rev: 1,
    seq: 1,
    inventory: clone(data.inventory),
    requests: clone(data.requests?.requests || []),
    lostFound: clone(data.requests?.lostFound || []),
    players: {},
    progress: { players: {}, lab: { month: '', count: 0 }, month: { month: '', points: {} }, mvps: [] },
    submissions: [],
    messages: [],
    labInfo: clone({ announcements: data.labInfo?.announcements || [], hours: data.labInfo?.hours || [], schedule: data.labInfo?.schedule || { columns: [], rows: [] } }),
    quests: {},
    log: [],
  };
  attachLayout(world, data);
  return world;
}

// v4: the layout can be edited in the app, so it is part of the saved world.
// A saved layout wins; otherwise the layout starts as a copy of the data file.
export function attachLayout(world, data) {
  const layout = world.layout && world.layout.furniture ? world.layout : clone(data.layout);
  Object.defineProperty(world, 'layout', { value: layout, enumerable: true, writable: true, configurable: true });
  Object.defineProperty(world, 'grid', { value: buildGrid(layout), enumerable: false, writable: true, configurable: true });
  if (!world.layoutRev) world.layoutRev = 1;
  return world;
}

export function rebuildGrid(world) {
  world.grid = buildGrid(world.layout);
  world.layoutRev = (world.layoutRev || 1) + 1;
}

export function nextId(world, prefix) {
  world.seq += 1;
  return `${prefix}-${world.seq.toString(36)}-${Math.floor(Math.random() * 1296).toString(36)}`;
}
