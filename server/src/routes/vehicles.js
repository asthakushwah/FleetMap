const express = require('express')
const router = express.Router()
const ctrl = require('../controllers/vehicleController')
const { requireAuth, requireRole } = require('../middleware/auth')

router.get('/',               requireAuth, ctrl.getAll)
router.get('/:id',            requireAuth, ctrl.getById)
router.get('/:id/history',    requireAuth, ctrl.getHistory)
router.get('/:id/locations',  requireAuth, ctrl.getLocations)

router.post('/',              requireAuth, requireRole('Admin', 'Operations Manager'), ctrl.create)
router.patch('/:id',          requireAuth, requireRole('Admin', 'Operations Manager'), ctrl.update)
router.patch('/:id/driver',   requireAuth, requireRole('Admin', 'Operations Manager'), ctrl.assignDriver)
router.delete('/:id',         requireAuth, requireRole('Admin', 'Operations Manager'), ctrl.delete)
router.post('/:id/telemetry', requireAuth, requireRole('Admin', 'Operations Manager'), ctrl.ingestTelemetry)

module.exports = router
