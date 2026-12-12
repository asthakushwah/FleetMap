const express = require('express')
const router = express.Router()
const ctrl = require('../controllers/geofenceController')
const { requireAuth, requireRole } = require('../middleware/auth')

router.get('/',       requireAuth, ctrl.getAll)
router.get('/:id',    requireAuth, ctrl.getById)
router.post('/',      requireAuth, requireRole('Admin', 'Operations Manager'), ctrl.create)
router.patch('/:id',  requireAuth, requireRole('Admin', 'Operations Manager'), ctrl.update)
router.delete('/:id', requireAuth, requireRole('Admin', 'Operations Manager'), ctrl.delete)

module.exports = router
