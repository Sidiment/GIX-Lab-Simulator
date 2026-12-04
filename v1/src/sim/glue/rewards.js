// Rewards glue: turns completed actions into points, badges and lab-goal progress,
// and into events the view can celebrate. Project-specific, not meant for reuse.

import { award } from '../systems/progress.js';

export function reward(world, data, playerId, action, targetKey, now, events, label) {
  const result = award(world.progress, playerId, action, targetKey, data.game, now);
  if (result.points > 0) events.push({ kind: 'points', player: playerId, points: result.points, action, label });
  for (const b of result.newBadges) events.push({ kind: 'badge', player: playerId, badge: b.id, name: b.name });
  return result;
}
