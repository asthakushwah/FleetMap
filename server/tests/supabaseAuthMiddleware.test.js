const mockGetUser = jest.fn()

jest.mock('../src/models/db', () => ({
  supabase: {
    auth: {
      getUser: (...args) => mockGetUser(...args),
    },
  },
}))

const { requireAuth } = require('../src/middleware/auth')

function makeRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code
      return this
    },
    json(payload) {
      this.body = payload
      return this
    },
  }
  return res
}

describe('requireAuth Supabase token bridge', () => {
  beforeEach(() => {
    mockGetUser.mockReset()
  })

  it('authenticates a valid Supabase access token and defaults role to Operations Manager', async () => {
    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: 'supa-user-123',
          email: 'driver@fleetmap.io',
          app_metadata: { provider: 'google' },
          user_metadata: { full_name: 'Asha Patel', avatar_url: 'https://example.com/a.png' },
        },
      },
      error: null,
    })

    const req = { headers: { authorization: 'Bearer supa.access.token.1' }, query: {} }
    const res = makeRes()
    const next = jest.fn()

    await requireAuth(req, res, next)

    expect(next).toHaveBeenCalledTimes(1)
    expect(req.user).toEqual({
      id: 'supa-user-123',
      email: 'driver@fleetmap.io',
      name: 'Asha Patel',
      role: 'Operations Manager',
      avatarUrl: 'https://example.com/a.png',
      authProvider: 'google',
    })
  })

  it('supports Supabase token via ?token= query parameter for SSE EventSource', async () => {
    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: 'supa-user-456',
          email: 'admin@fleetmap.io',
          app_metadata: { provider: 'email', role: 'Admin' },
          user_metadata: { name: 'Fleet Admin' },
        },
      },
      error: null,
    })

    const req = { headers: {}, query: { token: 'supa.sse.token.2' } }
    const res = makeRes()
    const next = jest.fn()

    await requireAuth(req, res, next)

    expect(next).toHaveBeenCalledTimes(1)
    expect(req.user.role).toBe('Admin')
    expect(req.user.name).toBe('Fleet Admin')
  })

  it('rejects invalid Supabase tokens with 401', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: null },
      error: { message: 'Invalid JWT' },
    })

    const req = { headers: { authorization: 'Bearer invalid.supabase.token' }, query: {} }
    const res = makeRes()
    const next = jest.fn()

    await requireAuth(req, res, next)

    expect(next).not.toHaveBeenCalled()
    expect(res.statusCode).toBe(401)
    expect(res.body.success).toBe(false)
  })
})
