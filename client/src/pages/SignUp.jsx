/**
 * SignUp.jsx — Account Registration + Google OAuth Sign-Up page for FleetMap.
 */
import React, { useState, useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { User, Mail, AlertTriangle, ArrowRight, RefreshCw, Check, CheckCircle2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import AuthShell, { GoogleAuthButton, PasswordInput } from '../components/AuthShell'

export default function SignUp() {
  const { register, signUpWithGoogle } = useAuth()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [oauthRedirecting, setOauthRedirecting] = useState(false)
  const [error, setError] = useState(() => searchParams.get('oauth_error') || null)
  const [isDuplicate, setIsDuplicate] = useState(false)
  const [verificationEmail, setVerificationEmail] = useState(null)

  useEffect(() => {
    if (searchParams.get('oauth_error')) {
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const hasMinLen = password.length >= 8
  const passwordsMatch = password.length > 0 && password === confirmPassword

  async function handleSubmit(e) {
    e.preventDefault()
    setError(null)
    setIsDuplicate(false)

    const cleanName = name.trim()
    const cleanEmail = email.trim()

    if (cleanName.length < 2) {
      setError('Full name must be at least 2 characters.')
      return
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.')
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

    setLoading(true)
    try {
      const result = await register({
        name: cleanName,
        email: cleanEmail,
        password,
        confirmPassword,
      })
      if (result?.needsEmailVerification) {
        setVerificationEmail(cleanEmail)
        return
      }
      navigate('/dashboard', { replace: true })
    } catch (err) {
      const msg = err.message || 'Unable to create account. Please try again.'
      if (msg.toLowerCase().includes('already')) {
        setIsDuplicate(true)
      }
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  async function handleGoogleSignUp() {
    setError(null)
    setOauthRedirecting(true)
    try {
      await signUpWithGoogle('/dashboard')
    } catch (err) {
      setError(err.message || 'Unable to connect to Google authentication.')
      setOauthRedirecting(false)
    }
  }

  return (
    <AuthShell
      title="Create your FleetMap account"
      subtitle="Set up operator access for real-time fleet tracking and geofence alerts."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="text-brand hover:underline font-medium">
            Sign in
          </Link>
        </>
      }
    >
      {verificationEmail ? (
        <div className="space-y-4">
          <div className="p-3.5 rounded-lg bg-status-active/10 border border-status-active/30 flex items-start gap-2.5 text-xs text-ink-primary">
            <CheckCircle2 size={16} className="text-status-active-text shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">Verify your email to activate your account</p>
              <p className="text-ink-secondary leading-relaxed">
                We sent a confirmation link to <strong className="text-ink-primary">{verificationEmail}</strong>.
                Open that link to sign in to FleetMap.
              </p>
            </div>
          </div>
          <Link to="/login" className="btn-primary w-full text-xs">
            <span>Go to Sign In</span>
            <ArrowRight size={13} />
          </Link>
        </div>
      ) : (
        <>
          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-status-critical/10 border border-status-critical/30 flex items-start gap-2.5 text-xs text-status-critical-text"
            >
              <AlertTriangle size={15} className="shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p>{error}</p>
                {isDuplicate && (
                  <Link to="/login" className="inline-block text-brand hover:underline font-medium">
                    Go to Sign In →
                  </Link>
                )}
              </div>
            </div>
          )}

          <GoogleAuthButton
            label={oauthRedirecting ? 'Redirecting to Google...' : 'Sign up with Google'}
            onClick={handleGoogleSignUp}
            disabled={loading || oauthRedirecting}
          />

          <div className="relative flex items-center py-0.5">
            <div className="flex-1 border-t border-edge" />
            <span className="px-3 text-[11px] uppercase tracking-wider text-ink-muted">
              or register with email
            </span>
            <div className="flex-1 border-t border-edge" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
        <div>
          <label htmlFor="signup-name" className="label">
            Full Name
          </label>
          <div className="relative">
            <User
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
            />
            <input
              id="signup-name"
              type="text"
              required
              autoComplete="name"
              disabled={loading || oauthRedirecting}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="auth-input pl-9"
              placeholder="Alex Rivera"
            />
          </div>
        </div>

        <div>
          <label htmlFor="signup-email" className="label">
            Work Email
          </label>
          <div className="relative">
            <Mail
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
            />
            <input
              id="signup-email"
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
          <label htmlFor="signup-password" className="label">
            Password
          </label>
          <PasswordInput
            id="signup-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            placeholder="Minimum 8 characters"
            disabled={loading || oauthRedirecting}
          />
        </div>

        <div>
          <label htmlFor="signup-confirm" className="label">
            Confirm Password
          </label>
          <PasswordInput
            id="signup-confirm"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            placeholder="Re-enter password"
            disabled={loading || oauthRedirecting}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px]">
          <span
            className={`inline-flex items-center gap-1 ${
              hasMinLen ? 'text-status-active-text' : 'text-ink-muted'
            }`}
          >
            <Check size={12} />
            <span>8+ characters</span>
          </span>
          <span
            className={`inline-flex items-center gap-1 ${
              passwordsMatch ? 'text-status-active-text' : 'text-ink-muted'
            }`}
          >
            <Check size={12} />
            <span>Passwords match</span>
          </span>
        </div>

        <button
          type="submit"
          disabled={loading || oauthRedirecting}
          className="btn-primary w-full py-2.5"
        >
          {loading ? (
            <>
              <RefreshCw size={14} className="animate-spin" />
              <span>Creating account...</span>
            </>
          ) : (
            <>
              <span>Create Account</span>
              <ArrowRight size={14} />
            </>
          )}
        </button>
      </form>
        </>
      )}
    </AuthShell>
  )
}
