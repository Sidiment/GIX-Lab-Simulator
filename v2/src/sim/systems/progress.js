// Progress system: points, counters, badges and the shared lab goal.
// Reusable: every number comes from the rules object (data/sim/game.json).

function playerProgress(progress, id) {
  if (!progress.players[id]) progress.players[id] = { points: 0, counters: {}, badges: [], last: {} };
  return progress.players[id];
}

export function monthKey(now) {
  return String(now).slice(0, 7);
}

// Returns { points, newBadges, counted } — points 0 when the action is on cooldown.
export function award(progress, playerId, action, targetKey, rules, now) {
  const p = playerProgress(progress, playerId);
  const base = rules.points[action] || 0;
  const coolKey = `${action}:${targetKey}`;
  if (rules.cooldownActions.includes(action) && p.last[coolKey]) {
    const mins = (Date.parse(now) - Date.parse(p.last[coolKey])) / 60000;
    if (mins < rules.cooldownMinutes) return { points: 0, newBadges: [], counted: false };
  }
  p.last[coolKey] = now;
  p.points += base;
  p.counters[action] = (p.counters[action] || 0) + 1;
  for (const [group, actions] of Object.entries(rules.counterGroups || {}))
    if (actions.includes(action)) p.counters[group] = (p.counters[group] || 0) + 1;

  const newBadges = [];
  for (const b of rules.badges) {
    if (!p.badges.includes(b.id) && (p.counters[b.counter] || 0) >= b.atLeast) {
      p.badges.push(b.id);
      newBadges.push(b);
    }
  }

  const month = monthKey(now);
  if (progress.lab.month !== month) progress.lab = { month, count: 0 };
  if (rules.labGoal.countsActions.includes(action)) progress.lab.count += 1;
  return { points: base, newBadges, counted: true };
}

export function leaderboard(progress, limit = 10) {
  return Object.entries(progress.players)
    .map(([id, p]) => ({ id, points: p.points, badges: p.badges.length }))
    .sort((a, b) => b.points - a.points)
    .slice(0, limit);
}

export function getPlayer(progress, id) {
  return progress.players[id] || { points: 0, counters: {}, badges: [], last: {} };
}
