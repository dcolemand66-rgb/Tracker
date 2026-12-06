// Shared helpers for the to-do list (Tasks screen, banner, menu badge).
// Tasks are { id, text, dueDate: 'YYYY-MM-DD' | '', reminderTime: 'HH:MM' | '',
// notes, done, priority, addedAt, doneAt, reminderNotificationId } - the same
// shape the Calendar already uses, so both always agree.

export function dateKey(d) {
  const x = d || new Date();
  return (
    x.getFullYear() +
    '-' +
    String(x.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(x.getDate()).padStart(2, '0')
  );
}

export function addDays(key, n) {
  const d = new Date(key + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

export function daysBetween(fromKey, toKey) {
  const a = new Date(fromKey + 'T00:00:00');
  const b = new Date(toKey + 'T00:00:00');
  return Math.round((b - a) / 86400000);
}

// { overdue, today, open } for open (not done) tasks.
export function taskCounts(items) {
  const today = dateKey();
  let overdue = 0;
  let due = 0;
  let open = 0;
  (items || []).forEach((t) => {
    if (t.done) return;
    open++;
    if (t.dueDate && t.dueDate < today) overdue++;
    else if (t.dueDate === today) due++;
  });
  return { overdue, today: due, open };
}

export function fmtTime12(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '');
  if (!m) return '';
  const h = parseInt(m[1], 10);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return h12 + ':' + m[2] + ' ' + period;
}

export function timeToDate(hhmm) {
  const d = new Date();
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '');
  if (m) d.setHours(parseInt(m[1], 10), parseInt(m[2], 10), 0, 0);
  else d.setHours(9, 0, 0, 0);
  return d;
}

export function dateToTime(d) {
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

// { text, tone: 'bad' | 'gold' | 'dim' } for a due date.
export function dueInfo(key) {
  if (!key) return null;
  const today = dateKey();
  const diff = daysBetween(today, key);
  if (diff < 0) return { text: 'Overdue · ' + Math.abs(diff) + (Math.abs(diff) === 1 ? ' day' : ' days'), tone: 'bad' };
  if (diff === 0) return { text: 'Today', tone: 'gold' };
  if (diff === 1) return { text: 'Tomorrow', tone: 'gold' };
  const d = new Date(key + 'T00:00:00');
  return {
    text: d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
    tone: 'dim',
  };
}

// Important first, then earliest due, then earliest reminder, then oldest.
export function sortTasks(list) {
  return [...list].sort((a, b) => {
    if (!!b.priority !== !!a.priority) return b.priority ? 1 : -1;
    const ad = a.dueDate || '9999';
    const bd = b.dueDate || '9999';
    if (ad !== bd) return ad.localeCompare(bd);
    const at = a.reminderTime || '99:99';
    const bt = b.reminderTime || '99:99';
    if (at !== bt) return at.localeCompare(bt);
    return (a.addedAt || 0) - (b.addedAt || 0);
  });
}
