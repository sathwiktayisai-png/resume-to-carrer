const jwt = require('jsonwebtoken')
const User = require('../models/userStore')

function createSessionCookie(res, userId, config) {
  const token = jwt.sign({ sub: userId }, config.jwtSecret, { expiresIn: '7d' })
  res.cookie('jobnexa_session', token, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  })
}

function clearSessionCookie(res, config) {
  res.clearCookie('jobnexa_session', {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'lax',
    path: '/',
  })
}

function requireAuth(config) {
  return async (req, res, next) => {
    try {
      const token = req.cookies.jobnexa_session
      if (!token) return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Please sign in to continue.' } })
      const payload = jwt.verify(token, config.jwtSecret)
      const user = await User.findById(payload.sub)
      if (!user) return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Please sign in to continue.' } })
      req.user = user
      return next()
    } catch (error) {
      if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
        return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Your session has expired. Please sign in again.' } })
      }
      return next(error)
    }
  }
}

module.exports = { createSessionCookie, clearSessionCookie, requireAuth }
