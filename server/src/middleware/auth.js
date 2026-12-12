/**
 * auth.js — JWT & Supabase Auth token verification and Role-Based Access Control middleware.
 */
const { verifyToken } = require('../utils/jwt')
const { supabase } = require('../models/db')

const VALID_ROLES = new Set(['Admin', 'Operations Manager', 'Viewer'])
const SUPABASE_CACHE_TTL_MS = 60 * 1000
const supabaseUserCache = new Map()

function resolveUserRole(supaUser) {
  const candidate =
    supaUser?.app_metadata?.role ||
    supaUser?.user_metadata?.role ||
    'Operations Manager'
  return VALID_ROLES.has(candidate) ? candidate : 'Operations Manager'
}

function mapSupabaseUser(supaUser) {
  const metadata = supaUser.user_metadata || {}
  const email = supaUser.email || ''
  const fallbackName = email ? email.split('@')[0] : 'Fleet Operator'
  return {
    id:           supaUser.id,
    email,
    name:         metadata.full_name || metadata.name || fallbackName,
    role:         resolveUserRole(supaUser),
    avatarUrl:    metadata.avatar_url || metadata.picture || null,
    authProvider: supaUser.app_metadata?.provider || 'supabase',
  }
}

async function verifySupabaseToken(token) {
  if (!supabase?.auth || typeof supabase.auth.getUser !== 'function') {
    return null
  }

  const cached = supabaseUserCache.get(token)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.user
  }
  if (cached) {
    supabaseUserCache.delete(token)
  }

  try {
    const { data, error } = await supabase.auth.getUser(token)
    if (error || !data?.user) {
      return null
    }
    const mapped = mapSupabaseUser(data.user)
    if (supabaseUserCache.size > 500) {
      supabaseUserCache.clear()
    }
    supabaseUserCache.set(token, {
      user: mapped,
      expiresAt: Date.now() + SUPABASE_CACHE_TTL_MS,
    })
    return mapped
  } catch {
    return null
  }
}

function extractToken(req) {
  const header = req.headers.authorization || ''
  if (header.startsWith('Bearer ')) {
    return header.slice(7).trim()
  }
  // EventSource cannot set custom headers, so SSE accepts ?token=
  if (req.query && typeof req.query.token === 'string' && req.query.token.trim()) {
    return req.query.token.trim()
  }
  return null
}

async function requireAuth(req, res, next) {
  const token = extractToken(req)
  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required. Please sign in.',
    })
  }

  const decoded = verifyToken(token)
  if (decoded) {
    req.user = {
      id:    decoded.sub,
      email: decoded.email,
      name:  decoded.name,
      role:  decoded.role,
    }
    return next()
  }

  const supaUser = await verifySupabaseToken(token)
  if (!supaUser) {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired session token. Please sign in again.',
    })
  }

  req.user = supaUser
  return next()
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required.' })
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: ${req.user.role} role does not have permission for this action.`,
      })
    }
    next()
  }
}

module.exports = { requireAuth, requireRole, extractToken }
