// Every call from React to the Express API goes through this one function.
// It sends JSON, includes the login cookie, adds the CSRF header, and turns error responses into exceptions
// that carry the HTTP status and the per-field messages, so forms can show them beside each field.

export class ApiError extends Error {
  constructor(status, message, fields = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin', // send the HttpOnly login cookie
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'KhoonKiAwaz', // the server refuses data changes without it (CSRF guard)
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.');
  }

  if (res.status === 204) return null; // No Content
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    throw new ApiError(res.status, data?.error || `Request failed (HTTP ${res.status}).`, data?.fields || {});
  }
  return data;
}

// Small date helpers used across pages (shown in the viewer's own timezone).
export function fmtWhen(date) {
  const d = new Date(date);
  const day = d.toDateString();
  const now = new Date();
  const tomorrow = new Date(now.getTime() + 86400000);
  const yesterday = new Date(now.getTime() - 86400000);
  const label = day === now.toDateString() ? 'Today'
    : day === tomorrow.toDateString() ? 'Tomorrow'
    : day === yesterday.toDateString() ? 'Yesterday'
    : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  return `${label}, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
}

export const fmtDate = (date) => (date ? new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "14:30" -> "2:30 PM" */
export function fmtTime(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
