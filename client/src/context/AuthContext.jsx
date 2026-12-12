import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { setAuthToken } from '../services/api'

const AuthContext = createContext(null)

const VALID_ROLES = new Set(['Admin', 'Operations Manager', 'Viewer'])
export const OAUTH_REDIRECT_STORAGE_KEY = 'fleetmap_oauth_redirect'

function mapSupabaseUser(supaUser) {
  if (!supaUser) return null
  const metadata = supaUser.user_metadata || {}
  const appMeta = supaUser.app_metadata || {}
  const email = supaUser.email || ''
  const rawRole = appMeta.role || metadata.role || 'Operations Manager'
  const role = VALID_ROLES.has(rawRole) ? rawRole : 'Operations Manager'

  return {
    id: supaUser.id,
    email,
    name: metadata.full_name || metadata.name || (email ? email.split('@')[0] : 'Fleet Operator'),
    role,
    avatarUrl: metadata.avatar_url || metadata.picture || null,
    authProvider: appMeta.provider || 'email',
  }
}

function getSafeRedirectPath(candidate) {
  if (typeof candidate === 'string' && candidate.startsWith('/') && !candidate.startsWith('//')) {
    return candidate
  }
  return '/dashboard'
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [initializing, setInitializing] = useState(true)
  const [passwordRecovery, setPasswordRecovery] = useState(false)

  const syncSession = useCallback((nextSession) => {
    setSession(nextSession || null)
    setAuthToken(nextSession?.access_token || null)
  }, [])

  useEffect(() => {
    let mounted = true

    async function bootstrapSession() {
      try {
        const { data, error } = await supabase.auth.getSession()
        if (!mounted) return
        if (error) {
          console.error('[Auth] Failed to restore Supabase session:', error.message)
          syncSession(null)
        } else {
          syncSession(data?.session || null)
        }
      } catch (err) {
        if (mounted) {
          console.error('[Auth] Unexpected session error:', err)
          syncSession(null)
        }
      } finally {
        if (mounted) {
          setInitializing(false)
        }
      }
    }

    bootstrapSession()

    const { data: authListener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecovery(true)
      } else if (event === 'SIGNED_OUT') {
        setPasswordRecovery(false)
      }
      syncSession(nextSession)
      setInitializing(false)
    })

    return () => {
      mounted = false
      authListener?.subscription?.unsubscribe()
    }
  }, [syncSession])

  useEffect(() => {
    let refreshing = false

    const handleUnauthorized = async () => {
      if (refreshing) return
      refreshing = true
      try {
        const { data, error } = await supabase.auth.refreshSession()
        if (error || !data?.session) {
          await supabase.auth.signOut()
          syncSession(null)
        } else {
          syncSession(data.session)
        }
      } catch {
        syncSession(null)
      } finally {
        refreshing = false
      }
    }

    window.addEventListener('fleetmap:unauthorized', handleUnauthorized)
    return () => window.removeEventListener('fleetmap:unauthorized', handleUnauthorized)
  }, [syncSession])

  const login = useCallback(async ({ email, password }) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    if (error) {
      throw new Error(error.message || 'Invalid email or password')
    }
    syncSession(data.session)
    return {
      user: mapSupabaseUser(data.user),
      session: data.session,
    }
  }, [syncSession])

  const register = useCallback(async ({ name, email, password }) => {
    const trimmedName = name.trim()
    const trimmedEmail = email.trim()

    const { data, error } = await supabase.auth.signUp({
      email: trimmedEmail,
      password,
      options: {
        data: {
          full_name: trimmedName,
          name: trimmedName,
          role: 'Operations Manager',
        },
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    })

    if (error) {
      throw new Error(error.message || 'Unable to create account')
    }

    // Supabase returns an empty identities array when email confirmation is on and the email already exists.
    if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      throw new Error('An account with this email already exists. Please sign in instead.')
    }

    if (data?.session) {
      syncSession(data.session)
    }

    return {
      user: mapSupabaseUser(data?.user),
      session: data?.session || null,
      needsEmailVerification: Boolean(data?.user && !data?.session),
    }
  }, [syncSession])

  const signInWithGoogle = useCallback(async (redirectPath = '/dashboard') => {
    const targetPath = getSafeRedirectPath(redirectPath)
    try {
      sessionStorage.setItem(OAUTH_REDIRECT_STORAGE_KEY, targetPath)
    } catch {
      // ignore storage errors
    }

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    })

    if (error) {
      throw new Error(error.message || 'Unable to connect to Google authentication')
    }
    return data
  }, [])

  const forgotPassword = useCallback(async (email) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error) {
      throw new Error(error.message || 'Unable to send password reset email')
    }
    return true
  }, [])

  const updatePassword = useCallback(async (password) => {
    const { data, error } = await supabase.auth.updateUser({ password })
    if (error) {
      throw new Error(error.message || 'Unable to update password')
    }
    setPasswordRecovery(false)
    return mapSupabaseUser(data?.user)
  }, [])

  const logout = useCallback(async () => {
    try {
      await supabase.auth.signOut()
    } finally {
      setPasswordRecovery(false)
      syncSession(null)
    }
  }, [syncSession])

  const user = useMemo(() => mapSupabaseUser(session?.user), [session?.user])
  const token = session?.access_token || null

  const value = useMemo(() => {
    const role = user?.role || null
    return {
      token,
      session,
      user,
      role,
      isAdmin: role === 'Admin',
      canManageOperations: role === 'Admin' || role === 'Operations Manager',
      isAuthenticated: Boolean(token && user),
      initializing,
      passwordRecovery,
      login,
      register,
      loginWithGoogle: signInWithGoogle,
      signUpWithGoogle: signInWithGoogle,
      forgotPassword,
      updatePassword,
      logout,
    }
  }, [
    token,
    session,
    user,
    initializing,
    passwordRecovery,
    login,
    register,
    signInWithGoogle,
    forgotPassword,
    updatePassword,
    logout,
  ])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
