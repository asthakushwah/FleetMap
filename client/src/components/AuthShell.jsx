/**
 * AuthShell.jsx — Clean Midnight Cockpit Auth Layout, PasswordInput & Google OAuth button.
 */
import React, { useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Eye, EyeOff, Lock } from 'lucide-react'

export function GoogleLogo() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </svg>
  )
}

export function GoogleAuthButton({ label, onClick, disabled = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="w-full flex items-center justify-center gap-2.5 px-3.5 py-2.5 rounded-md bg-[#162233] hover:bg-[#1C2B40] border border-[#293C56] text-xs font-medium text-[#F3F7FC] transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#27D9F2]/50"
    >
      <GoogleLogo />
      <span>{label}</span>
    </button>
  )
}

export function PasswordInput({
  id,
  value,
  onChange,
  placeholder = '••••••••',
  autoComplete = 'current-password',
  required = true,
  disabled = false,
}) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <Lock
        size={14}
        className="absolute left-3 top-1/2 -translate-y-1/2 text-[#91A2B7] pointer-events-none"
      />
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        required={required}
        autoComplete={autoComplete}
        disabled={disabled}
        value={value}
        onChange={onChange}
        className="auth-input pl-9 pr-10"
        placeholder={placeholder}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        disabled={disabled}
        aria-label={visible ? 'Hide password' : 'Show password'}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-[#91A2B7] hover:text-[#F3F7FC] transition-colors"
      >
        {visible ? <EyeOff size={14} /> : <Eye size={14} />}
      </button>
    </div>
  )
}

export default function AuthShell({ title, subtitle, children, footer }) {
  const shouldReduce = useReducedMotion()

  return (
    <div className="min-h-screen bg-[#080D16] text-[#F3F7FC] flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-hidden">
      {/* Subtle architectural coordinate grid with smooth edge fade (no bright glow) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(30, 46, 69, 0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(30, 46, 69, 0.35) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
          maskImage: 'radial-gradient(ellipse 75% 68% at 50% 45%, #000 18%, transparent 100%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 75% 68% at 50% 45%, #000 18%, transparent 100%)',
        }}
      />

      <motion.div
        initial={shouldReduce ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className="w-full max-w-[420px] space-y-5 relative z-10"
      >
        <div className="flex items-center justify-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-[#101927] border border-[#24354C]">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect
                x="2"
                y="2"
                width="20"
                height="20"
                rx="5"
                stroke="#27D9F2"
                strokeOpacity="0.4"
                strokeWidth="1.5"
              />
              <path
                d="M12 5.5L17.5 17.5L12 14.5L6.5 17.5L12 5.5Z"
                stroke="#27D9F2"
                strokeWidth="1.75"
                strokeLinejoin="round"
                fill="rgba(39,217,242,0.14)"
              />
              <circle cx="12" cy="11.5" r="1.4" fill="#B7F34A" />
            </svg>
          </div>
          <div>
            <div className="text-lg font-semibold tracking-tight text-[#F3F7FC] leading-tight">
              FleetMap
            </div>
            <div className="text-xs text-[#91A2B7] mt-0.5">
              Fleet Operations &amp; Geospatial Intelligence
            </div>
          </div>
        </div>

        <div className="bg-[#101927] border border-[#1E2D42] rounded-xl p-6 space-y-5 shadow-popover">
          <div>
            <h1 className="text-base font-semibold text-[#F3F7FC] tracking-tight">{title}</h1>
            {subtitle && <p className="text-xs text-[#91A2B7] mt-1 leading-relaxed">{subtitle}</p>}
          </div>

          {children}
        </div>

        {footer && <div className="text-center text-xs text-[#91A2B7]">{footer}</div>}
      </motion.div>
    </div>
  )
}
