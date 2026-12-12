const express = require('express')
const router = express.Router()
const ctrl = require('../controllers/authController')
const { requireAuth, requireRole } = require('../middleware/auth')

router.get('/providers',        ctrl.getProviders)
router.post('/register',        ctrl.register)
router.post('/login',           ctrl.login)
router.post('/logout',          ctrl.logout)
router.post('/forgot-password', ctrl.forgotPassword)
router.post('/reset-password',  ctrl.resetPassword)
router.get('/google',           ctrl.googleStart)
router.get('/google/callback',  ctrl.googleCallback)

router.get('/me',               requireAuth, ctrl.me)
router.get('/users',            requireAuth, requireRole('Admin'), ctrl.listUsers)
router.post('/users',           requireAuth, requireRole('Admin'), ctrl.createUser)
router.patch('/users/:id/role', requireAuth, requireRole('Admin'), ctrl.updateRole)

module.exports = router
