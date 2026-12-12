/**
 * auth.test.js — Unit & middleware tests for JWT + Role-Based Access Control.
 */
const { signToken, verifyToken, hashPassword, verifyPassword } = require('../src/utils/jwt')
const { requireAuth, requireRole } = require('../src/middleware/auth')

jest.mock('../src/models/db', () => ({
  supabase: {
    from: () => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        neq: () => chain,
        order: () => chain,
        limit: () => chain,
        maybeSingle: async () => ({ data: null, error: null }),
        single: async () => ({ data: null, error: null }),
        then: (resolve) => resolve({ data: [], error: null, count: 0 }),
      }
      return chain
    },
  },
}))

const authController = require('../src/controllers/authController')

function mockRes() {
  const res = { statusCode: 200, body: null }
  res.status = (code) => {
    res.statusCode = code
    return res
  }
  res.json = (payload) => {
    res.body = payload
    return res
  }
  return res
}

describe('JWT & Password Utilities', () => {
  test('hashes and verifies passwords safely', () => {
    const hash = hashPassword('FleetMap@2026')
    expect(verifyPassword('FleetMap@2026', hash)).toBe(true)
    expect(verifyPassword('wrong-password', hash)).toBe(false)
  })

  test('signs and verifies JWT payloads', () => {
    const token = signToken({ sub: 'u1', email: 'a@fleetmap.io', role: 'Admin' })
    const decoded = verifyToken(token)
    expect(decoded.sub).toBe('u1')
    expect(decoded.role).toBe('Admin')
  })

  test('rejects tampered tokens', () => {
    const token = signToken({ sub: 'u1', role: 'Viewer' })
    const tampered = token.slice(0, -4) + 'xxxx'
    expect(verifyToken(tampered)).toBeNull()
  })
})

describe('RBAC Middleware & Auth Controller', () => {
  const adminToken = signToken({ sub: 'u-admin', email: 'admin@fleetmap.io', name: 'Admin', role: 'Admin' })
  const managerToken = signToken({ sub: 'u-mgr', email: 'manager@fleetmap.io', name: 'Mgr', role: 'Operations Manager' })
  const viewerToken = signToken({ sub: 'u-view', email: 'viewer@fleetmap.io', name: 'View', role: 'Viewer' })

  test('unauthenticated request is rejected with 401', () => {
    const req = { headers: {}, query: {} }
    const res = mockRes()
    const next = jest.fn()

    requireAuth(req, res, next)
    expect(res.statusCode).toBe(401)
    expect(next).not.toHaveBeenCalled()
  })

  test('SSE query ?token= authenticates cleanly', () => {
    const req = { headers: {}, query: { token: viewerToken } }
    const res = mockRes()
    const next = jest.fn()

    requireAuth(req, res, next)
    expect(next).toHaveBeenCalled()
    expect(req.user.role).toBe('Viewer')
  })

  test('Viewer passes GET auth but is blocked from write role guard (403)', () => {
    const req = { headers: { authorization: `Bearer ${viewerToken}` }, query: {} }
    const res = mockRes()
    const next = jest.fn()

    requireAuth(req, res, next)
    expect(next).toHaveBeenCalled()

    const guard = requireRole('Admin', 'Operations Manager')
    const writeNext = jest.fn()
    guard(req, res, writeNext)
    expect(res.statusCode).toBe(403)
    expect(writeNext).not.toHaveBeenCalled()
  })

  test('Operations Manager passes operational guard but is blocked from Admin-only guard (403)', () => {
    const req = { headers: { authorization: `Bearer ${managerToken}` }, query: {} }
    const res = mockRes()
    const next = jest.fn()

    requireAuth(req, res, next)
    const opsGuard = requireRole('Admin', 'Operations Manager')
    const opsNext = jest.fn()
    opsGuard(req, res, opsNext)
    expect(opsNext).toHaveBeenCalled()

    const adminGuard = requireRole('Admin')
    const adminNext = jest.fn()
    adminGuard(req, res, adminNext)
    expect(res.statusCode).toBe(403)
    expect(adminNext).not.toHaveBeenCalled()
  })

  test('Admin passes Admin-only guard', () => {
    const req = { headers: { authorization: `Bearer ${adminToken}` }, query: {} }
    const res = mockRes()
    const next = jest.fn()

    requireAuth(req, res, next)
    requireRole('Admin')(req, res, next)
    expect(next).toHaveBeenCalledTimes(2)
  })

  test('authController.login issues valid JWT for seeded accounts', async () => {
    const req = { body: { email: 'manager@fleetmap.io', password: 'Manager@123' } }
    const res = mockRes()
    await authController.login(req, res, jest.fn())

    expect(res.statusCode).toBe(200)
    expect(res.body.success).toBe(true)
    expect(res.body.data.token).toBeTruthy()
    expect(res.body.data.user.role).toBe('Operations Manager')
  })

  test('authController.register creates user, rejects duplicate 409, and supports password reset', async () => {
    const email = `ops-${Date.now()}@fleetmap.io`
    const regReq = {
      body: {
        name: 'Test Operator',
        email,
        password: 'Password@123',
        confirmPassword: 'Password@123',
      },
    }
    const regRes = mockRes()
    await authController.register(regReq, regRes, jest.fn())

    expect(regRes.statusCode).toBe(201)
    expect(regRes.body.data.token).toBeTruthy()
    expect(regRes.body.data.user.email).toBe(email)

    // Duplicate registration should fail with 409 via error handler
    const dupRes = mockRes()
    const dupNext = jest.fn()
    await authController.register(regReq, dupRes, dupNext)
    expect(dupNext).toHaveBeenCalled()
    expect(dupNext.mock.calls[0][0].status).toBe(409)

    // Forgot + Reset password flow
    const forgotRes = mockRes()
    await authController.forgotPassword({ body: { email } }, forgotRes, jest.fn())
    expect(forgotRes.statusCode).toBe(200)
    expect(forgotRes.body.devResetUrl).toContain('/reset-password?token=')

    const resetToken = decodeURIComponent(forgotRes.body.devResetUrl.split('token=')[1])
    const resetRes = mockRes()
    await authController.resetPassword(
      {
        body: {
          token: resetToken,
          password: 'NewPassword@456',
          confirmPassword: 'NewPassword@456',
        },
      },
      resetRes,
      jest.fn()
    )
    expect(resetRes.statusCode).toBe(200)

    const loginRes = mockRes()
    await authController.login({ body: { email, password: 'NewPassword@456' } }, loginRes, jest.fn())
    expect(loginRes.statusCode).toBe(200)
    expect(loginRes.body.data.token).toBeTruthy()
  })

  test('Google OAuth start redirects cleanly with error when credentials are not configured, and callback verifies state', async () => {
    const prevId = process.env.GOOGLE_CLIENT_ID
    const prevSecret = process.env.GOOGLE_CLIENT_SECRET
    delete process.env.GOOGLE_CLIENT_ID
    delete process.env.GOOGLE_CLIENT_SECRET

    let redirectUrl = ''
    const res = {
      redirect: (url) => {
        redirectUrl = url
      },
    }
    authController.googleStart({ query: { mode: 'signup' } }, res)
    expect(redirectUrl).toContain('/signup?oauth_error=')

    let cbRedirect = ''
    await authController.googleCallback(
      { query: { code: 'abc', state: 'invalid-state' } },
      { redirect: (u) => { cbRedirect = u } }
    )
    expect(cbRedirect).toContain('/login?oauth_error=')

    if (prevId) process.env.GOOGLE_CLIENT_ID = prevId
    if (prevSecret) process.env.GOOGLE_CLIENT_SECRET = prevSecret
  })
})
