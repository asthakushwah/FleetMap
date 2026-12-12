/**
 * ResetPassword.jsx — Complete password reset using a single-use token.
 */
import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, AlertTriangle, RefreshCw } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import AuthShell, { PasswordInput } from '../components/AuthShell'

export default function ResetPassword() {
  const { updatePassword, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const { addToast } = useToast()

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(() => {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const searchParams = new URLSearchParams(window.location.search)
    return (
      hashParams.get('error_description') ||
      searchParams.get('error_description') ||
      null
    )
  })

  async function handleSubmit(e) {
    e.preventDefault()
    if (!isAuthenticated) {
      setError('Password recovery session is missing or expired. Please request a new reset link.')
      return
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.')
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setError(null)
    setLoading(true)
    try {
      await updatePassword(password)
      addToast({
        type: 'success',
        title: 'Password Updated',
        message: 'Your password has been updated successfully.',
      })
      navigate('/dashboard', { replace: true })
    } catch (err) {
      setError(err.message || 'Unable to reset password. Request a new link.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="Set a new password"
      subtitle="Choose a strong password of at least 8 characters."
      footer={
        <Link to="/login" className="inline-flex items-center gap-1.5 text-brand hover:underline font-medium">
          <ArrowLeft size={13} />
          <span>Back to Sign In</span>
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && (
          <div className="p-3 rounded-lg bg-status-critical/10 border border-status-critical/30 flex items-start gap-2.5 text-xs text-status-critical-text">
            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label htmlFor="reset-password" className="label">
            New Password
          </label>
          <PasswordInput
            id="reset-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            placeholder="Minimum 8 characters"
            disabled={loading}
          />
        </div>

        <div>
          <label htmlFor="reset-confirm" className="label">
            Confirm New Password
          </label>
          <PasswordInput
            id="reset-confirm"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            placeholder="Re-enter password"
            disabled={loading}
          />
        </div>

        <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
          {loading ? (
            <>
              <RefreshCw size={14} className="animate-spin" />
              <span>Updating password...</span>
            </>
          ) : (
            <>
              <span>Update Password</span>
              <ArrowRight size={14} />
            </>
          )}
        </button>
      </form>
    </AuthShell>
  )
}
