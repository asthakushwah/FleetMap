/**
 * Settings.jsx — Application configuration settings.
 */
import React from 'react'
import { Settings as SettingsIcon, Info, AlertTriangle } from 'lucide-react'

export default function Settings() {
  return (
    <div className="p-6 space-y-5 max-w-2xl">
      <div>
        <h2 className="text-xl font-bold text-white">Settings</h2>
        <p className="text-sm text-slate-400 mt-0.5">Application configuration</p>
      </div>

      {/* Info card */}
      <div className="card">
        <div className="flex items-start gap-3">
          <Info size={16} className="text-navy-400 mt-0.5 shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-white">FleetMap — Development Demo</h3>
            <p className="text-sm text-slate-400 mt-2">
              This application is running in demonstration mode with simulated vehicle GPS data.
              All vehicles move along pre-programmed routes centered on Bhopal, India.
            </p>
            <p className="text-sm text-slate-400 mt-2">
              Geofence entry and exit events are detected in real time by the backend using the Haversine
              formula and are persisted in MongoDB. Socket.IO delivers notifications to all connected clients.
            </p>
          </div>
        </div>
      </div>

      {/* Security note */}
      <div className="bg-amber-900/20 border border-amber-800/40 rounded-xl p-4">
        <div className="flex items-start gap-3">
          <AlertTriangle size={16} className="text-amber-400 mt-0.5 shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-amber-300">Security Notice</h3>
            <p className="text-sm text-amber-400/70 mt-1">
              This demo does not implement authentication. Before deploying to a public server,
              add JWT or session-based authentication, restrict CORS origins, and apply
              appropriate rate limiting and input validation.
            </p>
          </div>
        </div>
      </div>

      {/* Environment info */}
      <div className="card">
        <h3 className="text-sm font-semibold text-white mb-3">Environment</h3>
        <div className="space-y-2 text-xs font-mono">
          <div className="flex justify-between text-slate-400">
            <span>API URL</span>
            <span className="text-slate-300">{import.meta.env.VITE_API_URL || '/api (proxied)'}</span>
          </div>
          <div className="flex justify-between text-slate-400">
            <span>Mode</span>
            <span className="text-slate-300">{import.meta.env.MODE}</span>
          </div>
          <div className="flex justify-between text-slate-400">
            <span>Version</span>
            <span className="text-slate-300">1.0.0</span>
          </div>
        </div>
      </div>
    </div>
  )
}
