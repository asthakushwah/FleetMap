/**
 * authService.js — User authentication, registration, Google OAuth linking,
 * password resets, and Role-Based Access store.
 *
 * Persists operator accounts in Supabase `users` when migrations 004/005 are
 * applied, and falls back seamlessly to persistent `notifications` (`type='system'`)
 * records so newly registered users, Google logins, role updates, and password
 * changes survive server restarts even before optional SQL migrations are run.
 */
const crypto = require('crypto')
const { supabase } = require('../models/db')
const { hashPassword, verifyPassword } = require('../utils/jwt')

const ROLES = ['Admin', 'Operations Manager', 'Viewer']

const DEFAULT_USERS = [
  {
    id: 'usr-admin-001',
    name: 'Arjun Mehta',
    email: 'admin@fleetmap.io',
    role: 'Admin',
    authProvider: 'local',
    googleId: null,
    avatarUrl: null,
    passwordHash: hashPassword('Admin@123'),
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'usr-ops-002',
    name: 'Priya Sharma',
    email: 'manager@fleetmap.io',
    role: 'Operations Manager',
    authProvider: 'local',
    googleId: null,
    avatarUrl: null,
    passwordHash: hashPassword('Manager@123'),
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'usr-view-003',
    name: 'Rohan Verma',
    email: 'viewer@fleetmap.io',
    role: 'Viewer',
    authProvider: 'local',
    googleId: null,
    avatarUrl: null,
    passwordHash: hashPassword('Viewer@123'),
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
]

const memoryUsers = new Map(DEFAULT_USERS.map((u) => [u.email, { ...u }]))
const memoryResetTokens = new Map() // tokenHash -> { userId, email, expiresAt, used }
let usersTableAvailable = null
let resetTableAvailable = null

function sanitizeUser(u) {
  if (!u) return null
  return {
    id:           u.id,
    name:         u.name,
    email:        u.email,
    role:         u.role,
    authProvider: u.authProvider || u.auth_provider || 'local',
    avatarUrl:    u.avatarUrl || u.avatar_url || null,
    active:       u.active !== false,
    createdAt:    u.createdAt || u.created_at,
  }
}

function hashResetToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex')
}

async function loadSystemFallbackUsers() {
  const map = new Map()
  try {
    const { data, error } = await supabase
      .from('notifications')
      .select('metadata, created_at')
      .eq('type', 'system')
      .eq('title', 'user_account')
      .order('created_at', { ascending: true })

    if (!error && Array.isArray(data)) {
      for (const row of data) {
        const u = row.metadata
        if (u && u.email) {
          map.set(String(u.email).toLowerCase(), {
            ...u,
            email: String(u.email).toLowerCase(),
            createdAt: u.createdAt || row.created_at,
          })
        }
      }
    }
  } catch {
    // non-fatal
  }
  return map
}

async function persistSystemFallbackUser(userObj) {
  memoryUsers.set(userObj.email, userObj)
  try {
    await supabase.from('notifications').insert({
      type:     'system',
      severity: 'info',
      title:    'user_account',
      message:  `Account record synced for ${userObj.email}`,
      read:     true,
      metadata: userObj,
    })
  } catch {
    // non-fatal
  }
}

async function findUserByEmail(email) {
  const normalized = String(email || '').trim().toLowerCase()
  if (!normalized) return null

  if (usersTableAvailable !== false) {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('email', normalized)
        .maybeSingle()

      if (!error) {
        usersTableAvailable = true
        if (data) {
          return {
            id:           data.id,
            name:         data.name,
            email:        data.email,
            role:         data.role,
            authProvider: data.auth_provider || 'local',
            googleId:     data.google_id || null,
            avatarUrl:    data.avatar_url || null,
            passwordHash: data.password_hash,
            active:       data.active,
            createdAt:    data.created_at,
          }
        }
      } else if (error.code === 'PGRST205' || /users/i.test(error.message || '')) {
        usersTableAvailable = false
      }
    } catch {
      // fall back to system records / memory store
    }
  }

  const sysUsers = await loadSystemFallbackUsers()
  if (sysUsers.has(normalized)) {
    const rec = sysUsers.get(normalized)
    memoryUsers.set(normalized, rec)
    return rec
  }

  return memoryUsers.get(normalized) || null
}

async function findUserById(id) {
  if (!id) return null

  if (usersTableAvailable !== false) {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', id)
        .maybeSingle()
      if (!error && data) {
        usersTableAvailable = true
        return {
          id:           data.id,
          name:         data.name,
          email:        data.email,
          role:         data.role,
          authProvider: data.auth_provider || 'local',
          googleId:     data.google_id || null,
          avatarUrl:    data.avatar_url || null,
          passwordHash: data.password_hash,
          active:       data.active,
          createdAt:    data.created_at,
        }
      }
    } catch {
      // fallback
    }
  }

  const sysUsers = await loadSystemFallbackUsers()
  for (const rec of sysUsers.values()) {
    if (rec.id === id) return rec
  }
  for (const rec of memoryUsers.values()) {
    if (rec.id === id) return rec
  }
  return null
}

async function authenticate(email, password) {
  const user = await findUserByEmail(email)
  if (!user || !user.active) return { status: 'invalid', user: null }
  if (!user.passwordHash) {
    return { status: 'oauth_only', user: null }
  }
  if (!verifyPassword(password, user.passwordHash)) {
    return { status: 'invalid', user: null }
  }
  return { status: 'ok', user: sanitizeUser(user) }
}

async function listUsers() {
  const merged = new Map(
    Array.from(memoryUsers.values()).map((u) => [u.email, sanitizeUser(u)])
  )

  const sysUsers = await loadSystemFallbackUsers()
  for (const [email, rec] of sysUsers.entries()) {
    merged.set(email, sanitizeUser(rec))
  }

  if (usersTableAvailable !== false) {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .order('created_at', { ascending: true })

      if (!error && Array.isArray(data)) {
        usersTableAvailable = true
        for (const row of data) {
          merged.set(row.email, sanitizeUser(row))
        }
      } else if (error && (error.code === 'PGRST205' || /users/i.test(error.message || ''))) {
        usersTableAvailable = false
      }
    } catch {
      // ignore
    }
  }

  return Array.from(merged.values())
}

async function createUser({
  name,
  email,
  password,
  role = 'Operations Manager',
  authProvider = 'local',
  googleId = null,
  avatarUrl = null,
}) {
  const normalized = String(email).trim().toLowerCase()
  const existing = await findUserByEmail(normalized)
  if (existing) {
    const err = new Error('An account with this email already exists')
    err.status = 409
    throw err
  }
  if (!ROLES.includes(role)) {
    const err = new Error(`Invalid role. Must be one of: ${ROLES.join(', ')}`)
    err.status = 400
    throw err
  }

  const passwordHash = password ? hashPassword(password) : null

  if (usersTableAvailable !== false) {
    try {
      const { data, error } = await supabase
        .from('users')
        .insert({
          name:          name.trim(),
          email:         normalized,
          password_hash: passwordHash,
          role,
          auth_provider: authProvider,
          google_id:     googleId,
          avatar_url:    avatarUrl,
          active:        true,
        })
        .select()
        .single()

      if (!error && data) {
        usersTableAvailable = true
        return sanitizeUser(data)
      }
      if (error && (error.code === 'PGRST205' || /users/i.test(error.message || ''))) {
        usersTableAvailable = false
      }
    } catch {
      // fallback
    }
  }

  const userObj = {
    id:           `usr-${crypto.randomUUID()}`,
    name:         name.trim(),
    email:        normalized,
    role,
    authProvider,
    googleId,
    avatarUrl,
    passwordHash,
    active:       true,
    createdAt:    new Date().toISOString(),
  }
  await persistSystemFallbackUser(userObj)
  return sanitizeUser(userObj)
}

async function upsertGoogleUser({ googleId, email, name, avatarUrl = null }) {
  const normalized = String(email || '').trim().toLowerCase()
  if (!normalized) {
    const err = new Error('Google account did not provide a verified email address')
    err.status = 400
    throw err
  }

  const existing = await findUserByEmail(normalized)
  if (existing) {
    if (!existing.active) {
      const err = new Error('This account has been deactivated')
      err.status = 403
      throw err
    }
    if (usersTableAvailable === true) {
      try {
        const { data } = await supabase
          .from('users')
          .update({
            google_id:  existing.googleId || googleId,
            avatar_url: avatarUrl || existing.avatarUrl,
            name:       existing.name || name,
          })
          .eq('id', existing.id)
          .select()
          .single()
        if (data) return sanitizeUser(data)
      } catch {
        // non-fatal
      }
    }
    const updated = {
      ...existing,
      googleId:  existing.googleId || googleId,
      avatarUrl: avatarUrl || existing.avatarUrl,
    }
    await persistSystemFallbackUser(updated)
    return sanitizeUser(updated)
  }

  return createUser({
    name:         name || normalized.split('@')[0],
    email:        normalized,
    password:     null,
    role:         'Operations Manager',
    authProvider: 'google',
    googleId,
    avatarUrl,
  })
}

async function updateUserRole(userId, role) {
  if (!ROLES.includes(role)) {
    const err = new Error(`Invalid role. Must be one of: ${ROLES.join(', ')}`)
    err.status = 400
    throw err
  }

  if (usersTableAvailable !== false) {
    try {
      const { data, error } = await supabase
        .from('users')
        .update({ role })
        .eq('id', userId)
        .select()
        .single()

      if (!error && data) {
        usersTableAvailable = true
        return sanitizeUser(data)
      }
    } catch {
      // check fallback store
    }
  }

  const existing = await findUserById(userId)
  if (!existing) return null
  const updated = { ...existing, role }
  await persistSystemFallbackUser(updated)
  return sanitizeUser(updated)
}

async function createPasswordResetToken(email) {
  const user = await findUserByEmail(email)
  if (!user || !user.active) return null

  const rawToken = crypto.randomBytes(32).toString('hex')
  const tokenHash = hashResetToken(rawToken)
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString()

  if (resetTableAvailable !== false) {
    try {
      const { error } = await supabase.from('password_reset_tokens').insert({
        user_id:    user.id,
        email:      user.email,
        token_hash: tokenHash,
        expires_at: expiresAt,
        used:       false,
      })
      if (!error) {
        resetTableAvailable = true
        return { rawToken, email: user.email, expiresAt }
      }
      if (error.code === 'PGRST205' || /password_reset_tokens/i.test(error.message || '')) {
        resetTableAvailable = false
      }
    } catch {
      // fallback
    }
  }

  const record = { userId: user.id, email: user.email, tokenHash, expiresAt, used: false }
  memoryResetTokens.set(tokenHash, record)
  try {
    await supabase.from('notifications').insert({
      type:     'system',
      severity: 'info',
      title:    'password_reset',
      message:  `Reset token created for ${user.email}`,
      read:     true,
      metadata: record,
    })
  } catch {
    // non-fatal
  }

  return { rawToken, email: user.email, expiresAt }
}

async function resetPasswordWithToken(rawToken, newPassword) {
  const tokenHash = hashResetToken(rawToken)
  let record = null
  let fromDb = false

  if (resetTableAvailable !== false) {
    try {
      const { data, error } = await supabase
        .from('password_reset_tokens')
        .select('*')
        .eq('token_hash', tokenHash)
        .maybeSingle()

      if (!error && data) {
        resetTableAvailable = true
        fromDb = true
        record = {
          id:        data.id,
          userId:    data.user_id,
          email:     data.email,
          expiresAt: data.expires_at,
          used:      data.used,
        }
      } else if (error && (error.code === 'PGRST205' || /password_reset_tokens/i.test(error.message || ''))) {
        resetTableAvailable = false
      }
    } catch {
      // fallback
    }
  }

  if (!record) {
    record = memoryResetTokens.get(tokenHash) || null
  }

  if (!record) {
    try {
      const { data } = await supabase
        .from('notifications')
        .select('id, metadata')
        .eq('type', 'system')
        .eq('title', 'password_reset')
        .order('created_at', { ascending: false })
        .limit(50)

      for (const row of data || []) {
        if (row.metadata?.tokenHash === tokenHash) {
          record = { ...row.metadata, notifId: row.id }
          break
        }
      }
    } catch {
      // ignore
    }
  }

  if (!record || record.used) {
    const err = new Error('This password reset link is invalid or has already been used')
    err.status = 400
    throw err
  }

  if (new Date(record.expiresAt).getTime() < Date.now()) {
    const err = new Error('This password reset link has expired. Please request a new one.')
    err.status = 400
    throw err
  }

  const user = await findUserByEmail(record.email)
  if (!user) {
    const err = new Error('User account not found')
    err.status = 404
    throw err
  }

  const passwordHash = hashPassword(newPassword)

  if (usersTableAvailable === true) {
    try {
      await supabase
        .from('users')
        .update({ password_hash: passwordHash })
        .eq('id', user.id)
    } catch {
      // fallback below
    }
  }

  const updated = { ...user, passwordHash }
  await persistSystemFallbackUser(updated)

  // Invalidate token
  if (fromDb && record.id) {
    await supabase.from('password_reset_tokens').update({ used: true }).eq('id', record.id)
  }
  memoryResetTokens.set(tokenHash, { ...record, used: true })
  if (record.notifId) {
    try {
      await supabase
        .from('notifications')
        .update({ metadata: { ...record, used: true } })
        .eq('id', record.notifId)
    } catch {
      // non-fatal
    }
  }

  return sanitizeUser(updated)
}

module.exports = {
  ROLES,
  authenticate,
  findUserByEmail,
  findUserById,
  listUsers,
  createUser,
  upsertGoogleUser,
  updateUserRole,
  createPasswordResetToken,
  resetPasswordWithToken,
  sanitizeUser,
}
