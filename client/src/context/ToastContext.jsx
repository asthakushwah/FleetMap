/**
 * ToastContext.jsx
 *
 * Global toast notification system. Components call useToast() to
 * show alerts. Toasts auto-dismiss after a configurable duration.
 *
 * The toast list lives here instead of in each component so that
 * Socket.IO event handlers (running in context) can trigger them
 * without prop-drilling.
 */
import React, { createContext, useContext, useState, useCallback } from 'react'
import { X, CheckCircle, AlertTriangle, Info, XCircle } from 'lucide-react'

const ToastContext = createContext(null)

let toastId = 0

const ICONS = {
  enter: CheckCircle,
  exit: XCircle,
  warn: AlertTriangle,
  info: Info,
}

const TOAST_CLASSES = {
  enter: 'toast toast-enter',
  exit: 'toast toast-exit',
  warn: 'toast toast-warn',
  info: 'toast toast-info',
}

function Toast({ toast, onRemove }) {
  const Icon = ICONS[toast.type] || Info
  return (
    <div className={TOAST_CLASSES[toast.type] || TOAST_CLASSES.info}>
      <Icon size={18} className="mt-0.5 shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-white leading-tight">{toast.title}</p>
        {toast.message && (
          <p className="text-xs text-slate-300 mt-0.5 leading-snug">{toast.message}</p>
        )}
      </div>
      <button
        onClick={() => onRemove(toast.id)}
        className="shrink-0 text-slate-400 hover:text-white transition-colors"
      >
        <X size={14} />
      </button>
    </div>
  )
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const addToast = useCallback(({ title, message, type = 'info', duration = 5000 }) => {
    const id = ++toastId
    setToasts((prev) => [...prev, { id, title, message, type }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, duration)
    return id
  }, [])

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  return (
    <ToastContext.Provider value={{ addToast, removeToast }}>
      {children}
      <div className="toast-container">
        {toasts.map((t) => (
          <Toast key={t.id} toast={t} onRemove={removeToast} />
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside ToastProvider')
  return ctx
}
