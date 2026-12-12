const express = require('express')
const router = express.Router()
const ctrl = require('../controllers/eventController')
const sseService = require('../services/sseService')
const { requireAuth } = require('../middleware/auth')

// Authenticated SSE real-time stream (token passed via ?token= or Authorization header)
router.get('/stream', requireAuth, (req, res) => {
  sseService.handleConnection(req, res)
})

router.get('/',    requireAuth, ctrl.getAll)
router.get('/:id', requireAuth, ctrl.getById)

module.exports = router
