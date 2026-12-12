const express = require('express')
const router = express.Router()
const ctrl = require('../controllers/alertController')
const { requireAuth, requireRole } = require('../middleware/auth')

router.get('/',                  requireAuth, ctrl.getAll)
router.patch('/acknowledge-all', requireAuth, requireRole('Admin', 'Operations Manager'), ctrl.acknowledgeAll)
router.patch('/:id/acknowledge', requireAuth, requireRole('Admin', 'Operations Manager'), ctrl.acknowledge)
router.patch('/:id/resolve',     requireAuth, requireRole('Admin', 'Operations Manager'), ctrl.resolve)

module.exports = router
