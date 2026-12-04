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

// The layout is never saved with the world; it is re-attached from the data files.
export function attachLayout(world, data) {
  Object.defineProperty(world, 'layout', { value: data.layout, enumerable: false, writable: true });
  Object.defineProperty(world, 'grid', { value: buildGrid(data.layout), enumerable: false, writable: true });
  return world;
}

export function nextId(world, prefix) {
  world.seq += 1;
  return `${prefix}-${world.seq.toString(36)}-${Math.floor(Math.random() * 1296).toString(36)}`;
}
