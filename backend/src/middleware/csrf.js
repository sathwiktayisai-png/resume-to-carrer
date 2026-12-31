const { randomBytes, timingSafeEqual } = require('node:crypto')

function setCsrfCookie(res, config) {
  const token = randomBytes(32).toString('hex')
  res.cookie('jobnexa_csrf', token, {
    httpOnly: false,
    secure: config.cookieSecure,
    sameSite: 'lax',
    path: '/',
  })
  return token
}

function csrfProtection() {
  return (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
    const cookieToken = req.cookies.jobnexa_csrf
    const headerToken = req.get('x-csrf-token')
    if (!cookieToken || !headerToken) {
      return res.status(403).json({ error: { code: 'CSRF_INVALID', message: 'Please refresh the page and try again.' } })
    }
    const cookieBuffer = Buffer.from(cookieToken)
    const headerBuffer = Buffer.from(headerToken)
    if (cookieBuffer.length !== headerBuffer.length) {
      return res.status(403).json({ error: { code: 'CSRF_INVALID', message: 'Please refresh the page and try again.' } })
    }
    const valid = timingSafeEqual(cookieBuffer, headerBuffer)
    if (!valid) return res.status(403).json({ error: { code: 'CSRF_INVALID', message: 'Please refresh the page and try again.' } })
    return next()
  }
}

module.exports = { setCsrfCookie, csrfProtection }
