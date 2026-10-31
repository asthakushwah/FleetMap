/**
 * errorHandler.js — Centralized error handling middleware.
 *
 * Express error handlers take 4 parameters: (err, req, res, next).
 * By having one place that handles errors, we keep controllers clean —
 * they just call next(err) and this function does the rest.
 */
function errorHandler(err, req, res, next) {
  const status = err.status || err.statusCode || 500
  const message = err.message || 'Internal server error'

  if (process.env.NODE_ENV !== 'test') {
    console.error(`[Error] ${req.method} ${req.path} → ${status}: ${message}`)
    if (status === 500) console.error(err.stack)
  }

  res.status(status).json({
    success: false,
    message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  })
}

module.exports = errorHandler
