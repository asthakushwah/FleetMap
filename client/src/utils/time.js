/**
 * time.js — Date/time utility functions.
 *
 * We implement simple helpers rather than pulling in a heavy library
 * like date-fns. This keeps the bundle smaller and lets you understand
 * exactly what the code does.
 */

/**
 * Returns a human-readable "time ago" string.
 * e.g. "2 minutes ago", "just now", "3 hours ago"
 */
export function formatDistanceToNow(dateString) {
  if (!dateString) return '—'
  const date = new Date(dateString)
  const now = new Date()
  const diffMs = now - date
  const diffSec = Math.floor(diffMs / 1000)

  if (diffSec < 5) return 'just now'
  if (diffSec < 60) return `${diffSec}s ago`
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDay = Math.floor(diffHr / 24)
  return `${diffDay}d ago`
}

/**
 * Returns a formatted local date-time string.
 * e.g. "Oct 25, 2026 14:35"
 */
export function formatDateTime(dateString) {
  if (!dateString) return '—'
  return new Date(dateString).toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
