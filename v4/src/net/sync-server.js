// Sync glue on the server: keeps the list of connected browsers and pushes
// snapshots, events and presence to them over Server-Sent Events.
// Each browser has a viewer (the signed-in player, or null) so private things
// only go to the people they belong to.

export function createSync() {
  const clients = new Map(); // res -> { viewer }

  function sendTo(res, event, payload) {
    res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
  }

  return {
    add(res, viewer, firstSnapshot) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      res.write('retry: 2000\n\n');
      clients.set(res, { viewer, layoutRev: firstSnapshot.layoutRev });
      sendTo(res, 'snapshot', firstSnapshot);
      res.on('close', () => clients.delete(res));
    },
    // Same payload for everyone.
    broadcast(event, payload) {
      for (const res of clients.keys()) sendTo(res, event, payload);
    },
    // A payload built for each viewer.
    broadcastEach(event, build) {
      for (const [res, c] of clients) sendTo(res, event, build(c.viewer, c));
    },
    // Events marked onlyFor reach only those players.
    broadcastEvents(events) {
      for (const [res, c] of clients) {
        const mine = events.filter((e) => !e.onlyFor || (c.viewer && e.onlyFor.includes(c.viewer)));
        if (mine.length) sendTo(res, 'events', mine.map(({ onlyFor, ...rest }) => rest));
      }
    },
    count() { return clients.size; },
  };
}
