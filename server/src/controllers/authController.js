/**
 * authController.js — Registration, Login, Forgot/Reset Password,
 * Google OAuth 2.0 Authorization Code flow, and Admin user management.
 */
const crypto = require('crypto')
const { z } = require('zod')
const { signToken, verifyToken } = require('../utils/jwt')
const authService = require('../services/authService')

const loginSchema = z.object({
  email:    z.string().trim().email('Valid email address is required'),
  password: z.string().min(1, 'Password is required'),
})

const registerSchema = z
  .object({
    name:            z.string().trim().min(2, 'Full name must be at least 2 characters').max(80),
    email:           z.string().trim().email('Valid email address is required'),
    password:        z.string().min(8, 'Password must be at least 8 characters').max(128),
    confirmPassword: z.string().optional(),
  })
  .refine((data) => !data.confirmPassword || data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Valid email address is required'),
})

const resetPasswordSchema = z
  .object({
    token:           z.string().min(16, 'Valid reset token is required'),
    password:        z.string().min(8, 'New password must be at least 8 characters').max(128),
    confirmPassword: z.string().optional(),
  })
  .refine((data) => !data.confirmPassword || data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })

const createUserSchema = z.object({
  name:     z.string().trim().min(2, 'Name must be at least 2 characters'),
  email:    z.string().trim().email('Valid email is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  role:     z.enum(['Admin', 'Operations Manager', 'Viewer']).default('Viewer'),
})

function getPrimaryClientUrl() {
  const raw = process.env.CLIENT_URL || 'http://localhost:5173'
  return raw.split(',')[0].trim().replace(/\/$/, '')
}

function getSafeRedirectPath(candidate) {
  if (typeof candidate === 'string' && candidate.startsWith('/') && !candidate.startsWith('//')) {
    return candidate
  }
  return '/dashboard'
}

function getGoogleCallbackUrl(req) {
  if (process.env.GOOGLE_CALLBACK_URL) {
    return process.env.GOOGLE_CALLBACK_URL.trim()
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http'
  const host = req.get('host') || `localhost:${process.env.PORT || 3001}`
  return `${proto}://${host}/api/auth/google/callback`
}

function isGoogleConfigured() {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_ID.trim() &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.GOOGLE_CLIENT_SECRET.trim()
  )
}

function issueSessionJwt(user) {
  return signToken({
    sub:          user.id,
    email:        user.email,
    name:         user.name,
    role:         user.role,
    authProvider: user.authProvider || 'local',
    avatarUrl:    user.avatarUrl || null,
  })
}

exports.getProviders = (req, res) => {
  res.json({
    success: true,
    data: {
      googleEnabled: isGoogleConfigured(),
      passwordResetEnabled: true,
    },
  })
}

exports.register = async (req, res, next) => {
  try {
    const parsed = registerSchema.parse(req.body)
    const user = await authService.createUser({
      name:         parsed.name,
      email:        parsed.email,
      password:     parsed.password,
      role:         'Operations Manager',
      authProvider: 'local',
    })
    const token = issueSessionJwt(user)
    res.status(201).json({
      success: true,
      data: { token, user },
    })
  } catch (err) {
    if (err.name === 'ZodError') {
      return res.status(400).json({ success: false, message: err.errors[0]?.message || err.errors })
    }
    next(err)
  }
}

exports.login = async (req, res, next) => {
  try {
    const parsed = loginSchema.parse(req.body)
    const result = await authService.authenticate(parsed.email, parsed.password)

    if (result.status === 'oauth_only') {
      return res.status(401).json({
        success: false,
        message: 'This account uses Google Sign-In. Please continue with Google or reset your password.',
      })
    }

    if (result.status !== 'ok' || !result.user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      })
    }

    const token = issueSessionJwt(result.user)
    res.json({
      success: true,
      data: { token, user: result.user },
    })
  } catch (err) {
    if (err.name === 'ZodError') {
      return res.status(400).json({ success: false, message: err.errors[0]?.message || err.errors })
    }
    next(err)
  }
}

exports.forgotPassword = async (req, res, next) => {
  try {
    const parsed = forgotPasswordSchema.parse(req.body)
    const created = await authService.createPasswordResetToken(parsed.email)
    const clientUrl = getPrimaryClientUrl()

    if (created) {
      const resetLink = `${clientUrl}/reset-password?token=${encodeURIComponent(created.rawToken)}`
      if (process.env.NODE_ENV !== 'production') {
        console.log(`[Auth] Password reset link for ${created.email}: ${resetLink}`)
      }
      return res.json({
        success: true,
        message:
          'If an account exists for that email address, password reset instructions have been issued.',
        ...(process.env.NODE_ENV !== 'production' && !process.env.SMTP_HOST
          ? { devResetUrl: `/reset-password?token=${encodeURIComponent(created.rawToken)}` }
          : {}),
      })
    }

    res.json({
      success: true,
      message:
        'If an account exists for that email address, password reset instructions have been issued.',
    })
  } catch (err) {
    if (err.name === 'ZodError') {
      return res.status(400).json({ success: false, message: err.errors[0]?.message || err.errors })
    }
    next(err)
  }
}

exports.resetPassword = async (req, res, next) => {
  try {
    const parsed = resetPasswordSchema.parse(req.body)
    await authService.resetPasswordWithToken(parsed.token, parsed.password)
    res.json({
      success: true,
      message: 'Your password has been updated. You can now sign in with your new password.',
    })
  } catch (err) {
    if (err.name === 'ZodError') {
      return res.status(400).json({ success: false, message: err.errors[0]?.message || err.errors })
    }
    next(err)
  }
}

exports.googleStart = (req, res) => {
  const mode = req.query.mode === 'signup' ? 'signup' : 'login'
  const redirect = getSafeRedirectPath(req.query.redirect)
  const clientUrl = getPrimaryClientUrl()

  if (!isGoogleConfigured()) {
    const errMsg =
      'Google OAuth is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in server/.env.'
    return res.redirect(`${clientUrl}/${mode}?oauth_error=${encodeURIComponent(errMsg)}`)
  }

  const stateToken = signToken(
    {
      purpose: 'google_oauth',
      nonce:   crypto.randomBytes(12).toString('hex'),
      mode,
      redirect,
    },
    600
  )

  const params = new URLSearchParams({
    client_id:     process.env.GOOGLE_CLIENT_ID.trim(),
    redirect_uri:  getGoogleCallbackUrl(req),
    response_type: 'code',
    scope:         'openid email profile',
    access_type:   'online',
    prompt:        'select_account',
    state:         stateToken,
  })

  return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`)
}

exports.googleCallback = async (req, res) => {
  const clientUrl = getPrimaryClientUrl()
  const { code, state, error: oauthErr } = req.query

  const statePayload = state ? verifyToken(String(state)) : null
  const mode = statePayload?.mode === 'signup' ? 'signup' : 'login'
  const redirectPath = getSafeRedirectPath(statePayload?.redirect)

  const failRedirect = (msg) =>
    res.redirect(`${clientUrl}/${mode}?oauth_error=${encodeURIComponent(msg)}`)

  if (oauthErr) {
    return failRedirect('Google authentication was cancelled or denied.')
  }

  if (!statePayload || statePayload.purpose !== 'google_oauth') {
    return failRedirect('Invalid or expired OAuth state parameter. Please try again.')
  }

  if (!code) {
    return failRedirect('Missing Google authorization code.')
  }

  if (!isGoogleConfigured()) {
    return failRedirect('Google OAuth server credentials are not configured.')
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code:          String(code),
        client_id:     process.env.GOOGLE_CLIENT_ID.trim(),
        client_secret: process.env.GOOGLE_CLIENT_SECRET.trim(),
        redirect_uri:  getGoogleCallbackUrl(req),
        grant_type:    'authorization_code',
      }),
    })

    const tokenJson = await tokenRes.json()
    if (!tokenRes.ok || !tokenJson.access_token) {
      return failRedirect(tokenJson.error_description || 'Failed to exchange Google OAuth code.')
    }

    const userInfoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    })
    const profile = await userInfoRes.json()

    if (!userInfoRes.ok || !profile.email || profile.email_verified !== true) {
      return failRedirect('Google account did not return a verified email address.')
    }

    const user = await authService.upsertGoogleUser({
      googleId:  profile.sub,
      email:     profile.email,
      name:      profile.name,
      avatarUrl: profile.picture || null,
    })

    const sessionJwt = issueSessionJwt(user)
    return res.redirect(
      `${clientUrl}/auth/callback#token=${encodeURIComponent(sessionJwt)}&redirect=${encodeURIComponent(redirectPath)}`
    )
  } catch (err) {
    console.error('[Google OAuth] Callback error:', err.message)
    return failRedirect('Unable to complete Google authentication. Please try again.')
  }
}

exports.logout = (req, res) => {
  res.json({ success: true, message: 'Signed out cleanly' })
}

exports.me = async (req, res) => {
  res.json({
    success: true,
    data: { user: req.user },
  })
}

exports.listUsers = async (req, res, next) => {
  try {
    const users = await authService.listUsers()
    res.json({ success: true, data: users })
  } catch (err) {
    next(err)
  }
}

exports.createUser = async (req, res, next) => {
  try {
    const parsed = createUserSchema.parse(req.body)
    const user = await authService.createUser(parsed)
    res.status(201).json({ success: true, data: user })
  } catch (err) {
    if (err.name === 'ZodError') {
      return res.status(400).json({ success: false, message: err.errors[0]?.message || err.errors })
    }
    next(err)
  }
}

exports.updateRole = async (req, res, next) => {
  try {
    const { role } = z.object({
      role: z.enum(['Admin', 'Operations Manager', 'Viewer']),
    }).parse(req.body)

    const updated = await authService.updateUserRole(req.params.id, role)
    if (!updated) {
      return res.status(404).json({ success: false, message: 'User not found' })
    }
    res.json({ success: true, data: updated })
  } catch (err) {
    if (err.name === 'ZodError') {
      return res.status(400).json({ success: false, message: err.errors[0]?.message || err.errors })
    }
    next(err)
  }
}
