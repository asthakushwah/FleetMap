/**
 * ForgotPassword.jsx — Password reset request page.
 */
import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { Mail, ArrowLeft, ArrowRight, CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import AuthShell from '../components/AuthShell'

export default function ForgotPassword() {
  const { forgotPassword } = useAuth()
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [submitted, setSubmitted] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    const cleanEmail = email.trim()
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Please enter a valid email address.')
      return
    }
    setError(null)
    setLoading(true)
    try {
      await forgotPassword(cleanEmail)
      setSubmitted(true)
    } catch (err) {
      setError(err.message || 'Unable to process password reset request.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your work email and we will issue a secure password reset link."
      footer={
        <Link to="/login" className="inline-flex items-center gap-1.5 text-brand hover:underline font-medium">
          <ArrowLeft size={13} />
          <span>Back to Sign In</span>
        </Link>
      }
    >
      {submitted ? (
        <div className="space-y-4">
          <div className="p-3.5 rounded-lg bg-status-active/10 border border-status-active/30 flex items-start gap-2.5 text-xs text-ink-primary">
            <CheckCircle2 size={16} className="text-status-active-text shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">Reset instructions sent</p>
              <p className="text-ink-secondary leading-relaxed">
                If an account exists for <strong className="text-ink-primary">{email}</strong>, a
                password reset link has been emailed to you.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {error && (
            <div className="p-3 rounded-lg bg-status-critical/10 border border-status-critical/30 flex items-start gap-2.5 text-xs text-status-critical-text">
              <AlertTriangle size={15} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label htmlFor="forgot-email" className="label">
              Work Email
            </label>
            <div className="relative">
              <Mail
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
              />
              <input
                id="forgot-email"
                type="email"
                required
                autoComplete="email"
                disabled={loading}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="auth-input pl-9"
                placeholder="name@company.com"
              />
            </div>
          </div>

          <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
            {loading ? (
              <>
                <RefreshCw size={14} className="animate-spin" />
                <span>Issuing reset link...</span>
              </>
            ) : (
              <>
                <span>Send Reset Link</span>
                <ArrowRight size={14} />
              </>
            )}
          </button>
        </form>
      )}
    </AuthShell>
  )
}
