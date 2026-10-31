/**
 * AppLayout.jsx — Shared shell: sidebar + top bar + content area.
 *
 * React Router's <Outlet /> renders the currently active page inside
 * the content area. This means navigation never re-mounts the sidebar.
 *
 * The sidebar is fixed-width on desktop. On mobile it slides in/out.
 */
import React, { useState } from 'react'
import { Outlet, NavLink, useLocation } from 'react-router-dom'
import {
  LayoutDashboard,
  Truck,
  Map,
  Shield,
  Bell,
  Settings,
  Menu,
  X,
  MapPin,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { useSocket } from '../context/SocketContext'
import { useVehicles } from '../context/VehicleContext'
import GeofenceEventListener from '../components/GeofenceEventListener'

const NAV_ITEMS = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/vehicles',  icon: Truck,           label: 'Vehicles'  },
  { to: '/map',       icon: Map,             label: 'Live Map'  },
  { to: '/geofences', icon: Shield,          label: 'Geofences' },
  { to: '/alerts',    icon: Bell,            label: 'Alerts & Events' },
  { to: '/settings',  icon: Settings,        label: 'Settings'  },
]

function SidebarContent({ onClose }) {
  const { vehicles } = useVehicles()
  const activeCount = vehicles.filter((v) => v.status === 'active').length

  return (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className="flex items-center justify-between px-5 py-5 border-b border-border">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 bg-navy-600 rounded-lg flex items-center justify-center">
            <MapPin size={16} className="text-white" />
          </div>
          <div>
            <span className="text-white font-bold text-base tracking-tight">FleetMap</span>
            <p className="text-slate-500 text-xs -mt-0.5">Fleet Intelligence</p>
          </div>
        </div>
        {onClose && (
          <button onClick={onClose} className="text-slate-400 hover:text-white lg:hidden">
            <X size={18} />
          </button>
        )}
      </div>

      {/* Active fleet pill */}
      <div className="px-4 pt-4 pb-2">
        <div className="bg-emerald-900/20 border border-emerald-800/30 rounded-lg px-3 py-2 flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-emerald-400 pulse-dot" />
          <span className="text-xs text-emerald-400 font-medium">
            {activeCount} vehicle{activeCount !== 1 ? 's' : ''} active
          </span>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 py-2 overflow-y-auto">
        <p className="px-6 py-2 text-xs font-semibold text-slate-600 uppercase tracking-widest">
          Navigation
        </p>
        {NAV_ITEMS.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            onClick={onClose}
            className={({ isActive }) =>
              `nav-item ${isActive ? 'active' : ''}`
            }
          >
            <Icon size={16} />
            {label}
          </NavLink>
        ))}
      </nav>

      {/* Footer */}
      <div className="px-4 py-4 border-t border-border">
        <p className="text-xs text-slate-600 text-center">
          FleetMap v1.0 · Simulated Data
        </p>
      </div>
    </div>
  )
}

export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { isConnected } = useSocket()
  const location = useLocation()

  // Derive page title from path
  const pageTitle = NAV_ITEMS.find((n) => location.pathname.startsWith(n.to))?.label || 'FleetMap'

  return (
    <div className="flex h-screen bg-[#0b1121] overflow-hidden">
      {/* GeofenceEventListener — subscribes to Socket.IO and shows toasts */}
      <GeofenceEventListener />

      {/* Desktop sidebar */}
      <aside className="sidebar hidden lg:flex">
        <SidebarContent />
      </aside>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="absolute left-0 top-0 h-full w-60 bg-sidebar border-r border-border flex flex-col">
            <SidebarContent onClose={() => setSidebarOpen(false)} />
          </aside>
        </div>
      )}

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 lg:ml-60">
        {/* Top bar */}
        <header className="h-14 flex items-center justify-between px-5 border-b border-border bg-sidebar/50 backdrop-blur-sm shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden text-slate-400 hover:text-white"
            >
              <Menu size={20} />
            </button>
            <h1 className="text-sm font-semibold text-white">{pageTitle}</h1>
          </div>

          {/* Connection status */}
          <div className="flex items-center gap-2">
            {isConnected ? (
              <div className="flex items-center gap-1.5 text-xs text-emerald-400">
                <Wifi size={13} />
                <span className="hidden sm:inline">Live</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <WifiOff size={13} />
                <span className="hidden sm:inline">Offline</span>
              </div>
            )}
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
