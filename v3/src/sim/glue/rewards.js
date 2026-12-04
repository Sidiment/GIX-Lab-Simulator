// Rewards glue: turns completed actions into points, badges and lab-goal progress,
// and into events the view can celebrate. Project-specific, not meant for reuse.

import { award } from '../systems/progress.js';
import { announce } from '../systems/board.js';
import { nextId } from './world.js';

// A month ended: post the MVP on the notice board for everyone.
function onMvp(world, mvp, now, events) {
  const p = world.players[mvp.playerId];
  const name = p ? p.name : 'Someone';
  announce(world.labInfo, { id: nextId(world, 'ann'), author: 'system', title: `Lab MVP for ${mvp.month}: ${name}`, text: `${name} earned ${mvp.points} points last month by keeping the lab up to date. Thank you!`, pinned: false, auto: true, now });
  events.push({ kind: 'mvp', player: mvp.playerId, month: mvp.month, points: mvp.points });
}

export function reward(world, data, playerId, action, targetKey, now, events, label) {
  const result = award(world.progress, playerId, action, targetKey, data.game, now);
  if (result.points > 0) events.push({ kind: 'points', player: playerId, points: result.points, action, label });
  for (const b of result.newBadges) events.push({ kind: 'badge', player: playerId, badge: b.id, name: b.name });
  if (result.mvp) onMvp(world, result.mvp, now, events);
  return result;
}
