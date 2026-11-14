// The list's filter, kept in the address bar as ?status=... so a reload or a shared link opens the same view.

export const STATUSES = [
  { value: 'todo', label: 'To do' },
  { value: 'doing', label: 'Doing' },
  { value: 'done', label: 'Done' },
];

/** The status in the current URL, or '' for "all" (also for a value task-api would reject). */
export function readStatus() {
  const value = new URLSearchParams(window.location.search).get('status') ?? '';
  return STATUSES.some((status) => status.value === value) ? value : '';
}

/** Puts the status in the URL as a new history entry, so Back returns to the previous filter. */
export function writeStatus(value) {
  const params = new URLSearchParams(window.location.search);
  if (value) params.set('status', value);
  else params.delete('status');
  const search = params.toString();
  window.history.pushState(null, '', `${window.location.pathname}${search ? `?${search}` : ''}${window.location.hash}`);
}
