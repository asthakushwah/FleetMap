/**
 * AuthCallback.jsx — Completes Supabase OAuth / email verification callback and redirects to app.
 */
import React, { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { RefreshCw, AlertTriangle } from 'lucide-react'
import { OAUTH_REDIRECT_STORAGE_KEY, useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import AuthShell from '../components/AuthShell'

function consumeRedirectTarget() {
  try {
    const stored = sessionStorage.getItem(OAUTH_REDIRECT_STORAGE_KEY)
    sessionStorage.removeItem(OAUTH_REDIRECT_STORAGE_KEY)
    if (stored && stored.startsWith('/') && !stored.startsWith('//')) {
      return stored
    }
  } catch {
    // ignore storage errors
  }
  return '/dashboard'
}

export default function AuthCallback() {
  const { isAuthenticated, initializing } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState(() => {
    const searchParams = new URLSearchParams(window.location.search)
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    return (
      searchParams.get('error_description') ||
      hashParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error') ||
      null
    )
  })

  useEffect(() => {
    if (error) return

    if (isAuthenticated) {
      navigate(consumeRedirectTarget(), { replace: true })
      return
    }

    if (initializing) return

    let cancelled = false
    const searchParams = new URLSearchParams(window.location.search)
    const code = searchParams.get('code')

    async function resolveSession() {
      try {
        if (code) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code)
          if (exchangeError) {
            if (!cancelled) {
              setError(exchangeError.message || 'Unable to verify authentication code.')
            }
            return
          }
        }

        const { data, error: sessionError } = await supabase.auth.getSession()
        if (cancelled) return

        if (sessionError) {
          setError(sessionError.message || 'Unable to verify authentication session.')
          return
        }

        if (data?.session) {
          navigate(consumeRedirectTarget(), { replace: true })
          return
        }

        setError('Authentication callback did not receive a valid session.')
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Unable to complete Google authentication.')
        }
      }
    }

    resolveSession()

    return () => {
      cancelled = true
    }
  }, [error, isAuthenticated, initializing, navigate])

  return (
    <AuthShell
      title={error ? 'Authentication Error' : 'Completing Sign-In'}
      subtitle={error ? 'We could not complete your sign-in.' : 'Verifying operator session...'}
    >
      {error ? (
        <div className="space-y-4">
          <div className="p-3 rounded-lg bg-status-critical/10 border border-status-critical/30 flex items-start gap-2.5 text-xs text-status-critical-text">
            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          <Link to="/login" className="btn-primary w-full text-xs">
            Return to Sign In
          </Link>
        </div>
      ) : (
        <div className="py-8 flex flex-col items-center justify-center gap-3 text-xs text-ink-secondary">
          <RefreshCw size={20} className="animate-spin text-brand" />
          <span>Securing your session...</span>
        </div>
      )}
    </AuthShell>
  )
}
