const express = require('express')
const cookieParser = require('cookie-parser')
const cors = require('cors')
const helmet = require('helmet')
const morgan = require('morgan')
const rateLimit = require('express-rate-limit')
const mongoose = require('mongoose')
const { configureUserStore, getStorageMode } = require('./models/userStore')
const { createAuthRouter } = require('./routes/auth')
const { createMeRouter } = require('./routes/me')
const { createJobsRouter } = require('./routes/jobs')
const { csrfProtection } = require('./middleware/csrf')

function createApp(config = {}) {
  const app = express()
  const runtimeConfig = {
    frontendUrl: (config.frontendUrl || process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, ''),
    apiBaseUrl: (config.apiBaseUrl || process.env.API_BASE_URL || 'http://localhost:4000').replace(/\/+$/, ''),
    jwtSecret: config.jwtSecret || process.env.JWT_SECRET || '',
    cookieSecure: config.cookieSecure ?? process.env.NODE_ENV === 'production',
    storageMode: config.storageMode || process.env.STORAGE_MODE || (process.env.MONGODB_URI ? 'mongo' : 'file'),
    dataFilePath: config.dataFilePath,
  }
  if (runtimeConfig.storageMode === 'file' && !runtimeConfig.dataFilePath) {
    runtimeConfig.dataFilePath = require('node:path').join(__dirname, '..', 'data', 'test-users.json')
  }
  configureUserStore(runtimeConfig)
  app.disable('x-powered-by')
  app.use(helmet())
  app.use(cors({ origin: runtimeConfig.frontendUrl, credentials: true }))
  app.use(express.json({ limit: '3mb' }))
  app.use(express.urlencoded({ extended: false, limit: '10mb' }))
  app.use((req, res, next) => {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) req.body = {}
    next()
  })
  app.use(cookieParser())
  app.use(morgan('tiny'))

  const authRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many authentication attempts. Please wait and try again.' } },
  })
  const apiRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
  })
  app.use('/api', apiRateLimit, csrfProtection())

  app.get('/api/health', (req, res) => {
    const connected = runtimeConfig.storageMode === 'file' || mongoose.connection.readyState === 1
    return res.status(connected ? 200 : 503).json({
      status: connected ? 'ok' : 'not_ready',
      database: connected ? (getStorageMode() === 'file' ? 'local-file' : 'connected') : 'disconnected',
    })
  })
  app.use('/api/auth', createAuthRouter(runtimeConfig, authRateLimit))
  app.use('/api/me', createMeRouter(runtimeConfig))
  app.use('/api/jobs', createJobsRouter(runtimeConfig))
  app.use('/api', (req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'API route not found.' } }))

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error)
    if (error.code === 11000) {
      return res.status(409).json({ error: { code: 'ACCOUNT_EXISTS', message: 'An account with that email already exists.' } })
    }
    if (error.name === 'ValidationError' || error.name === 'CastError') {
      return res.status(400).json({ error: { code: 'INVALID_DATA', message: 'The submitted data is invalid.' } })
    }
    if (error.name === 'MulterError') {
      const tooLarge = error.code === 'LIMIT_FILE_SIZE'
      return res.status(tooLarge ? 413 : 400).json({
        error: {
          code: tooLarge ? 'RESUME_TOO_LARGE' : 'INVALID_UPLOAD',
          message: tooLarge ? 'Your resume must be smaller than 10 MB.' : 'The resume upload could not be processed.',
        },
      })
    }
    const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600 ? error.status : 500
    const code = error.code || (status === 500 ? 'INTERNAL_ERROR' : 'REQUEST_FAILED')
    if (status === 500) console.error('API request failed:', error)
    return res.status(status).json({
      error: {
        code,
        message: status === 500 ? 'The server could not complete the request.' : error.message,
      },
    })
  })
  return app
}

module.exports = { createApp }
