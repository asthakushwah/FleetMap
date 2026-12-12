const express = require('express')
const router = express.Router()
const ctrl = require('../controllers/dashboardController')
const { requireAuth } = require('../middleware/auth')

router.get('/stats',     requireAuth, ctrl.getStats)
router.get('/analytics', requireAuth, ctrl.getAnalytics)

module.exports = router
