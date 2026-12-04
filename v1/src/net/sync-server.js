// Sync glue on the server: keeps the list of connected browsers and pushes
// snapshots, events and presence to them over Server-Sent Events.

export function createSync() {
  const clients = new Set();

  function sendTo(res, event, payload) {
    res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
  }

  return {
    add(res, firstSnapshot) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      res.write('retry: 2000\n\n');
      clients.add(res);
      sendTo(res, 'snapshot', firstSnapshot);
      res.on('close', () => clients.delete(res));
    },
    broadcast(event, payload) {
      for (const res of clients) sendTo(res, event, payload);
    },
    count() { return clients.size; },
  };
}
