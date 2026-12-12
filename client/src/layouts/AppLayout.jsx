/**
 * AppLayout.jsx — Refined Enterprise SaaS Shell with Motion indicators, RBAC profile & User Access modal.
 */
import React, { useState, useEffect, useRef, useMemo } from 'react'
import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  LayoutDashboard,
  Map as MapIcon,
  History,
  Truck,
  Shield,
  Bell,
  Menu,
  X,
  Compass,
  Search,
  ChevronRight,
  ChevronLeft,
  User,
  Users,
  CheckCheck,
  ArrowUpRight,
  ArrowDownRight,
  AlertTriangle,
  WifiOff,
  BellRing,
  BellOff,
  MapPin,
  LogOut,
  Plus,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useEventStream } from '../context/EventStreamContext'
import { useVehicles } from '../context/VehicleContext'
import { useNotifications } from '../context/NotificationContext'
import { useToast } from '../context/ToastContext'
import { authService } from '../services/authService'
import StatusBadge from '../components/StatusBadge'
import { PageTransition } from '../components/MotionPrimitives'
import PortalModal from '../components/PortalModal'
import { formatDistanceToNow } from '../utils/time'

const NAV_ITEMS = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Overview' },
  { to: '/map',       icon: MapIcon,         label: 'Fleet Map' },
  { to: '/history',   icon: History,         label: 'Route History' },
  { to: '/vehicles',  icon: Truck,           label: 'Vehicles' },
  { to: '/geofences', icon: Shield,          label: 'Geofences' },
  { to: '/alerts',    icon: Bell,            label: 'Alerts' },
]

function getAlertIcon(eventType) {
  if (eventType === 'geofence_enter') return { Icon: ArrowUpRight, cls: 'bg-brand-soft text-brand' }
  if (eventType === 'geofence_exit') return { Icon: ArrowDownRight, cls: 'bg-status-warning/15 text-status-warning-text' }
  if (eventType === 'vehicle_offline') return { Icon: WifiOff, cls: 'bg-status-critical/15 text-status-critical-text' }
  return { Icon: AlertTriangle, cls: 'bg-status-warning/15 text-status-warning-text' }
}

function FleetMapLogo({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" stroke="#27D9F2" strokeOpacity="0.4" strokeWidth="1.5" />
      <path d="M12 5.5L17.5 17.5L12 14.5L6.5 17.5L12 5.5Z" stroke="#27D9F2" strokeWidth="1.75" strokeLinejoin="round" fill="rgba(39,217,242,0.16)" />
      <circle cx="12" cy="11.5" r="1.4" fill="#B7F34A" />
    </svg>
  )
}

function getInitials(name) {
  if (!name) return 'FM'
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

function UserAccessModal({ onClose }) {
  const { addToast } = useToast()
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('Operations Manager')
  const [creating, setCreating] = useState(false)

  const loadUsers = async () => {
    try {
      setLoading(true)
      const res = await authService.listUsers()
      setUsers(res.data.data || [])
    } catch (err) {
      addToast({ type: 'warn', title: 'Error', message: err.response?.data?.message || err.message })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadUsers()
  }, [])

  const handleCreate = async (e) => {
    e.preventDefault()
    setCreating(true)
    try {
      await authService.createUser({ name, email, password, role })
      addToast({ type: 'info', title: 'User Created', message: `${name} (${role})` })
      setName('')
      setEmail('')
      setPassword('')
      await loadUsers()
    } catch (err) {
      addToast({ type: 'warn', title: 'Create Failed', message: err.response?.data?.message || err.message })
    } finally {
      setCreating(false)
    }
  }

  const handleRoleChange = async (userId, nextRole) => {
    try {
      await authService.updateUserRole(userId, nextRole)
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role: nextRole } : u)))
      addToast({ type: 'info', title: 'Role Updated', message: `Updated to ${nextRole}` })
    } catch (err) {
      addToast({ type: 'warn', title: 'Update Failed', message: err.response?.data?.message || err.message })
    }
  }

  return (
    <PortalModal onClose={onClose} maxWidthClass="max-w-2xl" ariaLabelledBy="user-access-title">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-edge bg-topbar shrink-0">
        <div className="flex items-center gap-2">
          <Users size={15} className="text-brand" />
          <h3 id="user-access-title" className="text-sm font-semibold text-ink-primary">
            Role & Access Management
          </h3>
        </div>
        <button onClick={onClose} className="text-ink-muted hover:text-ink-primary p-1 rounded-md">
          <X size={16} />
        </button>
      </div>

      <div className="p-5 space-y-5 overflow-y-auto flex-1">
          <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 p-3.5 rounded-lg bg-inset border border-edge">
            <input
              required
              placeholder="Full Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input text-xs"
            />
            <input
              required
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input text-xs"
            />
            <input
              required
              type="password"
              minLength={6}
              placeholder="Password (6+ chars)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input text-xs"
            />
            <div className="flex gap-2">
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="input text-xs flex-1"
              >
                <option value="Admin">Admin</option>
                <option value="Operations Manager">Operations Manager</option>
                <option value="Viewer">Viewer</option>
              </select>
              <button type="submit" disabled={creating} className="btn-primary px-2.5 shrink-0" title="Add user">
                <Plus size={14} />
              </button>
            </div>
          </form>

          <div className="border border-edge rounded-lg overflow-hidden">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-edge bg-table-head text-[11px] uppercase tracking-wider text-ink-secondary font-semibold">
                  <th className="py-2.5 px-3.5">Operator</th>
                  <th className="py-2.5 px-3.5">Email</th>
                  <th className="py-2.5 px-3.5 text-right">Role</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-ink-muted">
                      Loading users...
                    </td>
                  </tr>
                ) : (
                  users.map((u) => (
                    <tr key={u.id} className="table-row">
                      <td className="py-2.5 px-3.5 font-medium text-ink-primary">{u.name}</td>
                      <td className="py-2.5 px-3.5 font-mono text-ink-secondary">{u.email}</td>
                      <td className="py-2.5 px-3.5 text-right">
                        <select
                          value={u.role}
                          onChange={(e) => handleRoleChange(u.id, e.target.value)}
                          className="input w-auto py-1 px-2 text-xs inline-block"
                        >
                          <option value="Admin">Admin</option>
                          <option value="Operations Manager">Operations Manager</option>
                          <option value="Viewer">Viewer</option>
                        </select>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
    </PortalModal>
  )
}

export default function AppLayout() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  const [notifOpen, setNotifOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [sidebarProfileOpen, setSidebarProfileOpen] = useState(false)
  const [usersModalOpen, setUsersModalOpen] = useState(false)

  const [searchQuery, setSearchQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)

  const notifRef = useRef(null)
  const profileRef = useRef(null)
  const sidebarProfileRef = useRef(null)
  const searchRef = useRef(null)
  const searchInputRef = useRef(null)

  const location = useLocation()
  const navigate = useNavigate()
  const { user, role, isAdmin, canManageOperations, logout } = useAuth()
  const { isConnected } = useEventStream()
  const { vehicles, selectVehicle } = useVehicles()
  const {
    notifications,
    unreadCount,
    unresolvedCount,
    acknowledgeAlert,
    markAllAsRead,
    toastEnabled,
    toggleToastEnabled,
  } = useNotifications()

  useEffect(() => {
    function handleClickOutside(e) {
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false)
      if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false)
      if (sidebarProfileRef.current && !sidebarProfileRef.current.contains(e.target)) {
        setSidebarProfileOpen(false)
      }
      if (searchRef.current && !searchRef.current.contains(e.target)) setSearchOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  useEffect(() => {
    function handleKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchInputRef.current?.focus()
        setSearchOpen(true)
      } else if (e.key === 'Escape') {
        setSearchOpen(false)
        setNotifOpen(false)
        setProfileOpen(false)
        setSidebarProfileOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const pageInfo = useMemo(() => {
    const path = location.pathname
    if (path.startsWith('/vehicles/')) {
      return { section: 'Vehicles', title: 'Vehicle Details' }
    }
    const map = {
      '/dashboard': { section: 'Operations', title: 'Overview' },
      '/map':       { section: 'Operations', title: 'Fleet Map' },
      '/history':   { section: 'Operations', title: 'Route History & Playback' },
      '/vehicles':  { section: 'Fleet',      title: 'Vehicles' },
      '/geofences': { section: 'Safety',     title: 'Geofences' },
      '/alerts':    { section: 'Monitoring', title: 'Alerts' },
    }
    return map[path] || { section: 'Operations', title: 'Overview' }
  }, [location.pathname])

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return vehicles.slice(0, 5)
    return vehicles
      .filter(
        (v) =>
          v.name?.toLowerCase().includes(q) ||
          v.vehicleId?.toLowerCase().includes(q) ||
          v.registrationNumber?.toLowerCase().includes(q)
      )
      .slice(0, 6)
  }, [vehicles, searchQuery])

  const activeCount = useMemo(
    () => vehicles.filter((v) => v.status === 'active').length,
    [vehicles]
  )

  const handleTrackVehicle = (v) => {
    const id = v._id || v.id
    selectVehicle(id)
    setSearchOpen(false)
    setSearchQuery('')
    navigate('/map')
  }

  const handleOpenVehicle = (v) => {
    const id = v._id || v.id
    setSearchOpen(false)
    setSearchQuery('')
    navigate(`/vehicles/${id}`)
  }

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const renderSidebarBody = (isMobile = false) => {
    const collapsed = !isMobile && sidebarCollapsed
    return (
      <div className="flex flex-col h-full bg-sidebar text-ink-secondary select-none">
        <div
          className={`h-12 flex items-center ${
            collapsed ? 'justify-center px-2' : 'justify-between px-3.5'
          } border-b border-edge shrink-0`}
        >
          <NavLink
            to="/dashboard"
            onClick={() => isMobile && setMobileOpen(false)}
            className="flex items-center gap-2.5 min-w-0"
          >
            <div className="flex items-center justify-center w-7 h-7 rounded-md bg-inset border border-edge-strong shrink-0">
              <FleetMapLogo size={17} />
            </div>
            {!collapsed && (
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className="text-[13px] font-semibold text-ink-primary tracking-tight">
                  FleetMap
                </span>
                <span className="text-[10px] font-mono uppercase tracking-wider text-brand">
                  OPS
                </span>
              </div>
            )}
          </NavLink>

          {isMobile ? (
            <button
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-lg text-ink-muted hover:text-ink-primary hover:bg-card"
              aria-label="Close navigation"
            >
              <X size={16} />
            </button>
          ) : (
            !collapsed && (
              <button
                onClick={() => setSidebarCollapsed(true)}
                className="p-1 rounded-md text-ink-muted hover:text-ink-primary hover:bg-card transition-colors"
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
              >
                <ChevronLeft size={16} />
              </button>
            )
          )}
        </div>

        <nav className={`flex-1 px-2 py-3 space-y-0.5 ${collapsed ? 'overflow-visible' : 'overflow-y-auto'}`}>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const badgeCount = item.to === '/alerts' ? unresolvedCount : 0
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => isMobile && setMobileOpen(false)}
                aria-label={item.label}
                className={({ isActive }) =>
                  `group relative flex items-center ${
                    collapsed ? 'justify-center px-2' : 'justify-between px-2.5'
                  } py-2 rounded-md text-[13px] font-medium transition-colors ${
                    isActive
                      ? 'text-ink-primary'
                      : 'text-ink-muted hover:text-ink-primary hover:bg-card-hover/55'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId={isMobile ? 'activeNavMobile' : 'activeNavDesktop'}
                        transition={{ duration: 0.16, ease: 'easeOut' }}
                        className="absolute inset-0 rounded-md bg-card-hover/90 border border-edge pointer-events-none"
                      >
                        <span className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r bg-brand" />
                      </motion.span>
                    )}
                    <div className="relative flex items-center gap-2.5 min-w-0 transition-transform duration-150 group-hover:translate-x-0.5">
                      <Icon
                        size={15}
                        className={`shrink-0 ${
                          isActive ? 'text-brand' : 'text-ink-muted group-hover:text-ink-secondary'
                        }`}
                      />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </div>
                    {!collapsed && badgeCount > 0 && (
                      <span className="relative px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded bg-status-critical/15 text-status-critical-text tabular-nums">
                        {badgeCount > 99 ? '99+' : badgeCount}
                      </span>
                    )}
                    {collapsed && badgeCount > 0 && (
                      <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-status-critical" />
                    )}
                    {collapsed && (
                      <span className="pointer-events-none absolute left-full ml-2.5 px-2.5 py-1 rounded-md bg-card border border-edge-strong text-[11px] font-medium text-ink-primary whitespace-nowrap opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 shadow-popover fm-modal-popover">
                        {item.label}
                        {badgeCount > 0 ? ` (${badgeCount})` : ''}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            )
          })}

          {collapsed && !isMobile && (
            <button
              onClick={() => setSidebarCollapsed(false)}
              className="w-full mt-3 flex items-center justify-center py-2 rounded-lg text-ink-muted hover:text-ink-primary hover:bg-card transition-colors"
              title="Expand sidebar"
              aria-label="Expand sidebar"
            >
              <ChevronRight size={16} />
            </button>
          )}
        </nav>

        <div className="p-2.5 border-t border-edge relative" ref={sidebarProfileRef}>
          {sidebarProfileOpen && (
            <div
              className={`absolute bottom-full mb-2 ${
                collapsed ? 'left-2 w-60' : 'left-2.5 right-2.5'
              } bg-card border border-edge-strong rounded-lg shadow-popover p-2 fm-modal-popover text-xs`}
            >
              <div className="px-2.5 py-2 border-b border-edge">
                <div className="font-semibold text-ink-primary">{user?.name || 'Operator'}</div>
                <div className="text-[11px] text-ink-muted">{user?.email}</div>
              </div>
              <div className="py-1.5 space-y-0.5">
                <button
                  onClick={toggleToastEnabled}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-ink-secondary hover:bg-card-hover hover:text-ink-primary transition-colors"
                >
                  <span className="flex items-center gap-2">
                    {toastEnabled ? (
                      <BellRing size={13} className="text-brand" />
                    ) : (
                      <BellOff size={13} className="text-ink-muted" />
                    )}
                    <span>Popup Alert Toasts</span>
                  </span>
                  <span
                    className={`text-[10px] font-semibold ${
                      toastEnabled ? 'text-status-active-text' : 'text-ink-muted'
                    }`}
                  >
                    {toastEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>
                <div className="px-2.5 py-1.5 flex items-center justify-between text-ink-muted">
                  <span>Active Fleet</span>
                  <span className="font-mono text-ink-primary tabular-nums">
                    {activeCount}/{vehicles.length}
                  </span>
                </div>
                {isAdmin && (
                  <button
                    onClick={() => {
                      setSidebarProfileOpen(false)
                      setUsersModalOpen(true)
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-ink-secondary hover:bg-card-hover hover:text-ink-primary transition-colors"
                  >
                    <Users size={13} className="text-brand" />
                    <span>Manage Users & Roles</span>
                  </button>
                )}
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-status-critical-text hover:bg-status-critical/10 transition-colors"
                >
                  <LogOut size={13} />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}

          <button
            onClick={() => setSidebarProfileOpen((v) => !v)}
            className={`w-full flex items-center ${
              collapsed ? 'justify-center p-2' : 'justify-between px-2.5 py-2'
            } rounded-lg hover:bg-card transition-colors text-left`}
            title="Account & Profile"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-md bg-card border border-edge-strong flex items-center justify-center text-xs font-semibold text-ink-primary shrink-0">
                {getInitials(user?.name)}
              </div>
              {!collapsed && (
                <div className="min-w-0">
                  <div className="text-xs font-medium text-ink-primary truncate">{user?.name}</div>
                  <div className="text-[11px] text-ink-muted truncate">{role}</div>
                </div>
              )}
            </div>
            {!collapsed && <ChevronRight size={14} className="text-ink-muted shrink-0" />}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen bg-canvas text-ink-primary overflow-hidden">
      <AnimatePresence>
        {usersModalOpen && <UserAccessModal onClose={() => setUsersModalOpen(false)} />}
      </AnimatePresence>

      <aside
        className={`hidden lg:flex lg:flex-col shrink-0 border-r border-edge bg-sidebar transition-[width] duration-200 relative z-40 ${
          sidebarCollapsed ? 'lg:w-16' : 'lg:w-60'
        }`}
      >
        {renderSidebarBody(false)}
      </aside>

      {mobileOpen && (
        <div className="fm-modal-backdrop flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-[2px]" onClick={() => setMobileOpen(false)} />
          <div className="fm-modal-dialog flex flex-col w-64 max-w-xs border-r border-edge bg-sidebar shadow-popover">
            {renderSidebarBody(true)}
          </div>
        </div>
      )}

      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        <header className="h-12 bg-topbar border-b border-edge px-4 md:px-6 flex items-center justify-between gap-4 shrink-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="p-1.5 rounded-lg text-ink-muted hover:text-ink-primary hover:bg-card lg:hidden"
              aria-label="Open navigation"
            >
              <Menu size={18} />
            </button>

            <div className="flex items-center gap-1.5 text-xs min-w-0">
              <span className="text-ink-muted hidden sm:inline">FleetMap</span>
              <ChevronRight size={13} className="text-ink-muted hidden sm:inline shrink-0" />
              <span className="text-ink-secondary hidden md:inline">{pageInfo.section}</span>
              <ChevronRight size={13} className="text-ink-muted hidden md:inline shrink-0" />
              <h1 className="text-sm font-semibold text-ink-primary truncate">
                {pageInfo.title}
              </h1>
            </div>
          </div>

          <div className="hidden md:block relative w-64 lg:w-80" ref={searchRef}>
            <Search
              size={14}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setSearchOpen(true)
              }}
              placeholder="Search vehicles (ID, name, plate)..."
              className="input pl-8 pr-12 py-1.5 text-xs"
            />
            <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-mono text-ink-muted px-1 py-0.5 rounded border border-edge bg-card">
              ⌘K
            </span>

            {searchOpen && (
              <div className="absolute left-0 right-0 mt-1.5 bg-card border border-edge-strong rounded-lg shadow-popover overflow-hidden fm-modal-popover">
                <div className="px-3 py-1.5 border-b border-edge flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  <span>{searchQuery ? 'Matching Vehicles' : 'Quick Jump'}</span>
                  <span className="font-mono">{searchResults.length}</span>
                </div>
                {searchResults.length === 0 ? (
                  <div className="p-4 text-center text-xs text-ink-muted">
                    No matching vehicles found.
                  </div>
                ) : (
                  <div className="divide-y divide-edge/70 max-h-72 overflow-y-auto">
                    {searchResults.map((v) => (
                      <div
                        key={v._id || v.id}
                        className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-card-hover transition-colors"
                      >
                        <button
                          onClick={() => handleOpenVehicle(v)}
                          className="flex-1 text-left min-w-0"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-ink-primary truncate">
                              {v.name}
                            </span>
                            <span className="text-[10px] font-mono text-ink-secondary">
                              {v.vehicleId}
                            </span>
                          </div>
                          <div className="text-[11px] text-ink-muted font-mono truncate">
                            {v.registrationNumber}
                          </div>
                        </button>
                        <div className="flex items-center gap-2 shrink-0">
                          <StatusBadge status={v.status} />
                          <button
                            onClick={() => handleTrackVehicle(v)}
                            className="p-1 rounded text-ink-muted hover:text-brand hover:bg-inset"
                            title="Locate on Map"
                          >
                            <MapPin size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div
              className="inline-flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium text-ink-muted"
              title={isConnected ? 'Telemetry stream connected' : 'Telemetry stream reconnecting'}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isConnected ? 'bg-status-active' : 'bg-status-critical'
                }`}
              />
              <span className="hidden sm:inline font-mono">
                {isConnected ? 'Connected' : 'Reconnecting'}
              </span>
            </div>

            <div className="relative" ref={notifRef}>
              <button
                onClick={() => {
                  setNotifOpen((prev) => !prev)
                  setProfileOpen(false)
                }}
                className="relative p-1.5 rounded-md text-ink-secondary hover:text-ink-primary hover:bg-card transition-colors"
                aria-label="Notifications"
                title="Alerts & Notifications"
              >
                <Bell size={15} />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-brand text-brand-ink text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-2 w-80 sm:w-96 bg-card border border-edge-strong rounded-xl shadow-popover overflow-hidden fm-modal-popover"
                  >
                    <div className="px-4 py-2.5 border-b border-edge flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-ink-primary">Alerts</span>
                        {unresolvedCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-brand-soft text-brand">
                            {unresolvedCount} unresolved
                          </span>
                        )}
                      </div>
                      {unreadCount > 0 && canManageOperations && (
                        <button
                          onClick={markAllAsRead}
                          className="text-[11px] text-brand hover:underline font-medium inline-flex items-center gap-1"
                        >
                          <CheckCheck size={12} />
                          <span>Acknowledge all</span>
                        </button>
                      )}
                    </div>

                    <div className="max-h-80 overflow-y-auto divide-y divide-edge/70">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-xs text-ink-muted">
                          No alerts recorded.
                        </div>
                      ) : (
                        notifications.slice(0, 8).map((n) => {
                          const isNew = n.status === 'New'
                          const { Icon, cls } = getAlertIcon(n.eventType)
                          return (
                            <div
                              key={n._id}
                              className={`px-4 py-2.5 flex items-start gap-2.5 hover:bg-card-hover transition-colors ${
                                isNew ? 'bg-brand-soft/40' : ''
                              }`}
                            >
                              <span className={`mt-0.5 p-1 rounded-md shrink-0 ${cls}`}>
                                <Icon size={13} />
                              </span>
                              <button
                                onClick={() => {
                                  if (isNew && canManageOperations) acknowledgeAlert(n._id)
                                  setNotifOpen(false)
                                  navigate('/alerts')
                                }}
                                className="flex-1 text-left min-w-0"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-medium text-ink-primary truncate">
                                    {n.title || n.vehicleName}
                                  </span>
                                  <span className="text-[10px] text-ink-muted font-mono shrink-0">
                                    {formatDistanceToNow(n.timestamp)}
                                  </span>
                                </div>
                                <p className="text-[11px] text-ink-secondary mt-0.5 truncate">
                                  {n.description}
                                </p>
                              </button>
                              {isNew && (
                                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-brand shrink-0" />
                              )}
                            </div>
                          )
                        })
                      )}
                    </div>

                    <div className="px-4 py-2 border-t border-edge bg-table-head text-center">
                      <button
                        onClick={() => {
                          setNotifOpen(false)
                          navigate('/alerts')
                        }}
                        className="text-xs text-ink-secondary hover:text-ink-primary font-medium inline-flex items-center gap-1"
                      >
                        <span>Open Alert Management</span>
                        <ChevronRight size={13} />
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="relative" ref={profileRef}>
              <button
                onClick={() => {
                  setProfileOpen((prev) => !prev)
                  setNotifOpen(false)
                }}
                className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-lg bg-card border border-edge hover:border-edge-strong transition-colors"
                aria-label="User profile menu"
              >
                <div className="w-6 h-6 rounded-md bg-brand-soft border border-brand-border flex items-center justify-center text-[11px] font-semibold text-brand">
                  {getInitials(user?.name)}
                </div>
                <span className="hidden sm:inline text-xs font-medium text-ink-secondary">
                  {user?.name || 'Operator'}
                </span>
              </button>

              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 6 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-2 w-64 bg-card border border-edge-strong rounded-xl shadow-popover overflow-hidden fm-modal-popover text-xs"
                  >
                    <div className="px-3.5 py-3 border-b border-edge">
                      <div className="font-semibold text-ink-primary">{user?.name}</div>
                      <div className="text-[11px] text-ink-muted mt-0.5">{user?.email}</div>
                      <div className="mt-2 flex items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold px-2 py-0.5 rounded bg-brand-soft border border-brand-border text-brand">
                          {role}
                        </span>
                        {!canManageOperations && (
                          <span className="text-[10px] text-ink-muted">Read-only</span>
                        )}
                      </div>
                    </div>

                    <div className="p-1.5 space-y-0.5">
                      <button
                        onClick={toggleToastEnabled}
                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-ink-secondary hover:bg-card-hover hover:text-ink-primary transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          {toastEnabled ? (
                            <BellRing size={13} className="text-brand" />
                          ) : (
                            <BellOff size={13} className="text-ink-muted" />
                          )}
                          <span>Alert Popups</span>
                        </span>
                        <span
                          className={`text-[10px] font-semibold ${
                            toastEnabled ? 'text-status-active-text' : 'text-ink-muted'
                          }`}
                        >
                          {toastEnabled ? 'Enabled' : 'Muted'}
                        </span>
                      </button>

                      <button
                        onClick={() => {
                          setSidebarCollapsed((c) => !c)
                          setProfileOpen(false)
                        }}
                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-ink-secondary hover:bg-card-hover hover:text-ink-primary transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          <User size={13} className="text-ink-muted" />
                          <span>Compact Sidebar</span>
                        </span>
                        <span className="text-[10px] font-mono text-ink-secondary">
                          {sidebarCollapsed ? 'ON' : 'OFF'}
                        </span>
                      </button>

                      {isAdmin && (
                        <button
                          onClick={() => {
                            setProfileOpen(false)
                            setUsersModalOpen(true)
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-ink-secondary hover:bg-card-hover hover:text-ink-primary transition-colors"
                        >
                          <Users size={13} className="text-brand" />
                          <span>Manage Users & Roles</span>
                        </button>
                      )}

                      <button
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-status-critical-text hover:bg-status-critical/10 transition-colors"
                      >
                        <LogOut size={13} />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto bg-canvas">
          <PageTransition key={location.pathname}>
            <Outlet />
          </PageTransition>
        </main>
      </div>
    </div>
  )
}
