// Board system: lab announcements, opening hours and the staff schedule.
// Reusable: knows nothing about roles; the glue checks who may write.

const clean = (s, n) => String(s == null ? '' : s).trim().slice(0, n);

export function announce(info, { id, author, title, text, pinned = false, auto = false, now }) {
  const tt = clean(title, 80), body = clean(text, 1000);
  if (!tt && !body) throw new Error('empty-announcement');
  const a = { id, author, title: tt, text: body, pinned: !!pinned, auto: !!auto, at: now };
  info.announcements.unshift(a);
  return a;
}

export function removeAnnouncement(info, id) {
  const i = info.announcements.findIndex((a) => a.id === id);
  if (i < 0) throw new Error('unknown-announcement');
  return info.announcements.splice(i, 1)[0];
}

export function setPinned(info, id, pinned) {
  const a = info.announcements.find((x) => x.id === id);
  if (!a) throw new Error('unknown-announcement');
  a.pinned = !!pinned;
  return a;
}

// rows: [{ label, value }] — free text so the lab can write "9:00–18:00" or "Closed".
export function setHours(info, rows, now, by) {
  if (!Array.isArray(rows) || rows.length > 14) throw new Error('bad-table');
  info.hours = rows.map((r) => ({ label: clean(r.label, 30), value: clean(r.value, 60) })).filter((r) => r.label);
  info.hoursUpdated = { at: now, by };
  return info.hours;
}

// schedule: { columns: [..day names], rows: [{ label: time, cells: [..names] }] }
export function setSchedule(info, schedule, now, by) {
  const cols = (schedule && schedule.columns) || [];
  const rows = (schedule && schedule.rows) || [];
  if (cols.length > 7 || rows.length > 16) throw new Error('bad-table');
  info.schedule = {
    columns: cols.map((c) => clean(c, 12)),
    rows: rows.map((r) => ({ label: clean(r.label, 20), cells: cols.map((_, i) => clean((r.cells || [])[i], 40)) })),
  };
  info.scheduleUpdated = { at: now, by };
  return info.schedule;
}

export function sorted(info) {
  return [...info.announcements].sort((a, b) => (b.pinned - a.pinned) || (a.at < b.at ? 1 : -1));
}
