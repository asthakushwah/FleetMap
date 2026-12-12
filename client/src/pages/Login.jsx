/**
 * Login.jsx — Email/Password + Google OAuth Sign-In page for FleetMap.
 */
import React, { useState, useEffect } from 'react'
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import { Mail, AlertTriangle, ArrowRight, RefreshCw } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import AuthShell, { GoogleAuthButton, PasswordInput } from '../components/AuthShell'

export default function Login() {
  const { login, loginWithGoogle } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const from = location.state?.from?.pathname || '/dashboard'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [oauthRedirecting, setOauthRedirecting] = useState(false)
  const [error, setError] = useState(() => searchParams.get('oauth_error') || null)

  useEffect(() => {
    if (searchParams.get('oauth_error')) {
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams])

  async function handleSubmit(e) {
    e.preventDefault()
    const cleanEmail = email.trim()
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Please enter a valid work email address.')
      return
    }
    if (!password) {
      setError('Please enter your password.')
      return
    }

    setError(null)
    setLoading(true)
    try {
      await login({ email: cleanEmail, password })
      navigate(from, { replace: true })
    } catch (err) {
      setError(err.message || 'Unable to sign in. Please verify your credentials.')
    } finally {
      setLoading(false)
    }
  }

  async function handleGoogleLogin() {
    setError(null)
    setOauthRedirecting(true)
    try {
      await loginWithGoogle(from)
    } catch (err) {
      setError(err.message || 'Unable to start Google authentication.')
      setOauthRedirecting(false)
    }
  }

  return (
    <AuthShell
      title="Sign in to FleetMap"
      subtitle="Access vehicle tracking, geofences, and operational telemetry."
      footer={
        <>
          Don&apos;t have an account?{' '}
          <Link to="/signup" className="text-brand hover:underline font-medium">
            Create an account
          </Link>
        </>
      }
    >
      {error && (
        <div
          role="alert"
          className="p-3 rounded-lg bg-status-critical/10 border border-status-critical/30 flex items-start gap-2.5 text-xs text-status-critical-text"
        >
          <AlertTriangle size={15} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <GoogleAuthButton
        label={oauthRedirecting ? 'Redirecting to Google...' : 'Continue with Google'}
        onClick={handleGoogleLogin}
        disabled={loading || oauthRedirecting}
      />

      <div className="relative flex items-center py-0.5">
        <div className="flex-1 border-t border-edge" />
        <span className="px-3 text-[11px] uppercase tracking-wider text-ink-muted">
          or sign in with email
        </span>
        <div className="flex-1 border-t border-edge" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="login-email" className="label">
            Work Email
          </label>
          <div className="relative">
            <Mail
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
            />
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              disabled={loading || oauthRedirecting}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="auth-input pl-9"
              placeholder="name@company.com"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="login-password" className="label mb-0">
              Password
            </label>
            <Link
              to="/forgot-password"
              className="text-[11px] text-brand hover:underline font-medium"
            >
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="login-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            disabled={loading || oauthRedirecting}
          />
        </div>

        <button
          type="submit"
          disabled={loading || oauthRedirecting}
          className="btn-primary w-full py-2.5"
        >
          {loading ? (
            <>
              <RefreshCw size={14} className="animate-spin" />
              <span>Signing in...</span>
            </>
          ) : (
            <>
              <span>Sign In</span>
              <ArrowRight size={14} />
            </>
          )}
        </button>
      </form>
    </AuthShell>
  )
}
