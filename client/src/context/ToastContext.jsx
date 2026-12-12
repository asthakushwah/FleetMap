/**
 * ToastContext.jsx — Sonner-powered toast notifications with deduplication & cockpit theme.
 */
import React, { createContext, useContext, useCallback, useRef } from 'react'
import { Toaster, toast } from 'sonner'
import { ArrowUpRight, AlertTriangle, Info, XCircle, CheckCircle2 } from 'lucide-react'

const ToastContext = createContext(null)

const ICONS = {
  success:  <CheckCircle2 size={16} className="text-[#B7F34A] shrink-0" />,
  enter:    <ArrowUpRight size={16} className="text-[#27D9F2] shrink-0" />,
  exit:     <AlertTriangle size={16} className="text-[#FBBF24] shrink-0" />,
  warn:     <AlertTriangle size={16} className="text-[#FBBF24] shrink-0" />,
  critical: <XCircle size={16} className="text-[#F87171] shrink-0" />,
  error:    <XCircle size={16} className="text-[#F87171] shrink-0" />,
  info:     <Info size={16} className="text-[#27D9F2] shrink-0" />,
}

const BORDER_ACCENT = {
  success:  'border-l-[3px] border-l-[#B7F34A]',
  enter:    'border-l-[3px] border-l-[#27D9F2]',
  exit:     'border-l-[3px] border-l-[#F59E0B]',
  warn:     'border-l-[3px] border-l-[#F59E0B]',
  critical: 'border-l-[3px] border-l-[#EF4444]',
  error:    'border-l-[3px] border-l-[#EF4444]',
  info:     'border-l-[3px] border-l-[#27D9F2]',
}

export function ToastProvider({ children }) {
  const recentKeysRef = useRef(new Map())

  const addToast = useCallback(({ title, message = '', type = 'info', duration = 4200 }) => {
    const dedupeKey = `${type}|${title}|${message}`
    const now = Date.now()
    const prev = recentKeysRef.current.get(dedupeKey)

    if (prev && now - prev.ts < 3500) {
      recentKeysRef.current.set(dedupeKey, { id: prev.id, ts: now })
      return prev.id
    }

    const opts = {
      id: dedupeKey,
      description: message || undefined,
      duration,
      icon: ICONS[type] || ICONS.info,
      className: `!bg-[#101927] !border !border-[#293C56] !text-[#F3F7FC] !rounded-lg !shadow-popover ${
        BORDER_ACCENT[type] || BORDER_ACCENT.info
      }`,
      descriptionClassName: '!text-[#91A2B7] !text-[11px]',
    }

    const id = toast(title, opts)
    recentKeysRef.current.set(dedupeKey, { id, ts: now })
    return id
  }, [])

  const removeToast = useCallback((id) => {
    toast.dismiss(id)
  }, [])

  return (
    <ToastContext.Provider value={{ addToast, removeToast }}>
      {children}
      <Toaster
        theme="dark"
        position="top-right"
        offset={{ top: 58, right: 16 }}
        visibleToasts={4}
        closeButton
        toastOptions={{
          style: {
            background: '#101927',
            border: '1px solid #293C56',
            color: '#F3F7FC',
          },
        }}
      />
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside ToastProvider')
  return ctx
}
