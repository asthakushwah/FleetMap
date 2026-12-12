/**
 * StatusBadge.jsx — Consistent vehicle status indicator using centralized theme tokens.
 */
import React from 'react'

export default function StatusBadge({ status, showLabel = true }) {
  const normalized = status?.toLowerCase() || 'offline'

  const configs = {
    active: {
      badge: 'badge-active',
      dot: 'bg-status-active',
      label: 'Active',
    },
    idle: {
      badge: 'badge-idle',
      dot: 'bg-status-warning',
      label: 'Idle',
    },
    offline: {
      badge: 'badge-offline',
      dot: 'bg-status-offline',
      label: 'Offline',
    },
  }

  const config = configs[normalized] || configs.offline

  return (
    <span className={config.badge}>
      <span className={`inline-block rounded-full h-1.5 w-1.5 ${config.dot}`} />
      {showLabel && <span>{config.label}</span>}
    </span>
  )
}
