// Remote host glue: talks to server/server.js. Commands go up as POSTs;
// the world comes back over one Server-Sent Events stream.

export async function probeServer() {
  try {
    const r = await fetch('api/hello', { cache: 'no-store' });
    if (!r.ok) return false;
    const j = await r.json();
    return j && j.app === 'lab-inventory';
  } catch { return false; }
}

export function createRemoteHost() {
  let listeners = { snapshot: () => {}, events: () => {}, presence: () => {}, status: () => {} };
  let source = null;
  let viewer = null; // { id, key } once signed in, so private messages reach this page

  function open() {
    if (source) source.close();
    const q = viewer ? `?player=${encodeURIComponent(viewer.id)}&key=${encodeURIComponent(viewer.key)}` : '';
    source = new EventSource('api/stream' + q);
    source.addEventListener('snapshot', (e) => listeners.snapshot(JSON.parse(e.data)));
    source.addEventListener('events', (e) => listeners.events(JSON.parse(e.data)));
    source.addEventListener('presence', (e) => listeners.presence(JSON.parse(e.data)));
    source.onopen = () => listeners.status('online');
    source.onerror = () => listeners.status('reconnecting');
  }

  return {
    mode: 'remote',
    connect(handlers) { listeners = { ...listeners, ...handlers }; if (!source) open(); },
    // Re-open the stream as this player (after joining).
    setViewer(identity) {
      const next = identity ? { id: identity.id, key: identity.key } : null;
      if (JSON.stringify(next) === JSON.stringify(viewer)) return;
      viewer = next; open();
    },
    async send(cmd) {
      try {
        const r = await fetch('api/cmd', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) });
        const j = await r.json();
        if (!j.ok) listeners.events([{ kind: 'error', player: cmd.player, error: j.error, command: cmd.type }]);
        return j;
      } catch {
        listeners.events([{ kind: 'error', player: cmd.player, error: 'offline', command: cmd.type }]);
        return { ok: false, error: 'offline' };
      }
    },
    tick() {},
  };
}
