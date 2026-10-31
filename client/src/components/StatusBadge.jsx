/**
 * StatusBadge.jsx — Reusable vehicle status indicator.
 */
import React from 'react'

export default function StatusBadge({ status }) {
  const classes = {
    active:  'badge-active',
    idle:    'badge-idle',
    offline: 'badge-offline',
  }
  const dots = {
    active:  'bg-emerald-400',
    idle:    'bg-amber-400',
    offline: 'bg-slate-500',
  }
  return (
    <span className={classes[status] || classes.offline}>
      <span className={`w-1.5 h-1.5 rounded-full ${dots[status] || dots.offline} ${status === 'active' ? 'pulse-dot' : ''}`} />
      {status}
    </span>
  )
}
