export const STATUSES = [
  { key: 'todo', label: 'To Do' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'waiting', label: 'Waiting On' },
  { key: 'review', label: 'In Review' },
  { key: 'done', label: 'Done' },
];
export const HEALTH = {
  on_track: { label: 'On track', cls: 'ok' },
  due_soon: { label: 'Due soon', cls: 'warn' },
  overdue: { label: 'Overdue', cls: 'bad' },
  blocked: { label: 'Blocked', cls: 'bad' },
  done: { label: 'Done', cls: 'ok' },
};
export const FEASIBILITY = {
  feasible: { label: 'Feasible', cls: 'ok' },
  at_risk: { label: 'At risk', cls: 'warn' },
  unlikely: { label: 'Unlikely to finish on time', cls: 'bad' },
  unknown: { label: 'No deadline set', cls: 'muted' },
};
export function formatDate(s) {
  if (!s) return '';
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
export function formatDateTime(s) {
  if (!s) return '';
  return new Date(s.replace(' ', 'T')).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}
export const hours = (h) => `${Math.round(h * 10) / 10}h`;
export const initials = (name = '') => name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
