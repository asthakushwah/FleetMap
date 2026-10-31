const express = require('express')
const router = express.Router()
const ctrl = require('../controllers/vehicleController')

router.get('/',          ctrl.getAll)
router.get('/:id',       ctrl.getById)
router.post('/',         ctrl.create)
router.patch('/:id',     ctrl.update)
router.delete('/:id',    ctrl.delete)
router.get('/:id/history', ctrl.getHistory)

module.exports = router
