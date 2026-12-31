const { Router } = require('express')
const bcrypt = require('bcryptjs')
const { createHash, randomBytes, randomInt, timingSafeEqual } = require('node:crypto')
const User = require('../models/userStore')
const { createSessionCookie, clearSessionCookie, requireAuth } = require('../middleware/auth')
const { setCsrfCookie } = require('../middleware/csrf')
const { sendPasswordResetEmail, sendVerificationEmail, sendWelcomeEmail } = require('../services/email')

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const DEFAULT_ROADMAP = [
  { id: 'polish-story', title: 'Give your resume story a little polish', description: 'Add a couple of measurable project outcomes to help your impact come through.', time: '20 min', category: 'Your story', impact: 'Strong first impression', link: '/resume-analysis', done: false },
  { id: 'refresh-portfolio', title: 'Refresh one portfolio case study', description: 'Choose a project you loved and show a bit more of how you got from question to solution.', time: '1–2 hours', category: 'Show your work', impact: 'Stand out with context', link: '/profile', done: false },
  { id: 'accessibility', title: 'Explore an accessibility design primer', description: 'Build on your thoughtful product instincts with a few practical inclusive-design patterns.', time: '45 min', category: 'Stretch a strength', impact: 'A valuable extra skill', link: '/skills', done: false },
  { id: 'find-teams', title: 'Save three teams that make you curious', description: 'Pay attention to the products and cultures that feel like somewhere you’d enjoy.', time: '15 min', category: 'Explore what’s possible', impact: 'A little more direction', link: '/jobs', done: false },
  { id: 'say-hello', title: 'Reach out to someone whose work you admire', description: 'A kind, curious hello can be the start of a conversation you never expected.', time: '10 min', category: 'Build a connection', impact: 'Grow your perspective', link: '/profile', done: false },
]

function publicUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
  }
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex')
}

function validCode(expectedHash, code) {
  if (!expectedHash || typeof code !== 'string' || !/^\d{6}$/.test(code)) return false
  const expected = Buffer.from(expectedHash, 'hex')
  const received = Buffer.from(hashToken(code), 'hex')
  return expected.length === received.length && timingSafeEqual(expected, received)
}

function createEmailCode() {
  return String(randomInt(0, 1000000)).padStart(6, '0')
}

function googleCallbackRedirect(config, params) {
  const callbackUrl = new URL('/auth/google/callback', config.frontendUrl)
  callbackUrl.search = new URLSearchParams(params).toString()
  return callbackUrl.toString()
}

function validPassword(password) {
  return typeof password === 'string' && password.length >= 8 && Buffer.byteLength(password, 'utf8') <= 72
}

function clearResetTokens(user) {
  if (!user) return
  user.resetTokenHash = undefined
  user.resetExpiresAt = undefined
  user.resetCodeHash = undefined
  user.resetCodeExpiresAt = undefined
}

function createAuthRouter(config, authRateLimit) {
  const router = Router()

  router.get('/csrf', (req, res) => {
    res.json({ token: setCsrfCookie(res, config) })
  })

  router.post('/register', authRateLimit, async (req, res) => {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : ''
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : ''
    const password = req.body.password
    if (!name || name.length > 100 || !EMAIL_PATTERN.test(email) || email.length > 254 || !validPassword(password)) {
      return res.status(400).json({ error: { code: 'INVALID_REGISTRATION', message: 'Enter a name, a valid email address, and a password of at least 8 characters (up to 72 UTF-8 bytes).' } })
    }

    const passwordHash = await bcrypt.hash(password, 12)
    const verificationCode = createEmailCode()
    await User.create({
      name,
      email,
      passwordHash,
      emailVerified: false,
      verificationCodeHash: hashToken(verificationCode),
      verificationCodeExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
      profile: { name, email },
      roadmap: DEFAULT_ROADMAP,
    })
    const emailDelivered = await sendVerificationEmail({ email, name, code: verificationCode })
    return res.status(201).json({
      verificationRequired: true,
      email,
      ...(!emailDelivered ? { developmentCode: verificationCode } : {}),
    })
  })

  router.post('/verify-email', authRateLimit, async (req, res) => {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : ''
    const code = req.body.code
    if (!EMAIL_PATTERN.test(email) || typeof code !== 'string' || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: { code: 'INVALID_VERIFICATION_CODE', message: 'Enter the email address and 6-digit code from your verification email.' } })
    }

    const user = await User.findByEmail(email, { includeVerificationCode: true })
    if (!user || user.emailVerified || !validCode(user.verificationCodeHash, code) || !user.verificationCodeExpiresAt || new Date(user.verificationCodeExpiresAt) <= new Date()) {
      return res.status(400).json({ error: { code: 'INVALID_VERIFICATION_CODE', message: 'That verification code is invalid or expired. Request a new code and try again.' } })
    }
    user.emailVerified = true
    user.verificationCodeHash = undefined
    user.verificationCodeExpiresAt = undefined
    await User.save(user)
    createSessionCookie(res, user.id, config)
    let welcomeEmailSent = false
    try {
      welcomeEmailSent = await sendWelcomeEmail({ email: user.email, name: user.name })
    } catch (error) {
      console.error('Welcome email could not be delivered:', error.message)
    }
    return res.json({ user: publicUser(user), welcomeEmailSent })
  })

  router.post('/resend-verification', authRateLimit, async (req, res) => {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : ''
    if (!EMAIL_PATTERN.test(email)) return res.status(400).json({ error: { code: 'INVALID_EMAIL', message: 'Enter a valid email address.' } })
    const user = await User.findByEmail(email, { includeVerificationCode: true })
    let developmentCode
    if (user && !user.emailVerified) {
      const code = createEmailCode()
      user.verificationCodeHash = hashToken(code)
      user.verificationCodeExpiresAt = new Date(Date.now() + 10 * 60 * 1000)
      await User.save(user)
      const emailDelivered = await sendVerificationEmail({ email: user.email, name: user.name, code })
      if (!emailDelivered) developmentCode = code
    }
    return res.json({
      message: 'If this address needs verification, a new code has been sent.',
      ...(developmentCode ? { developmentCode } : {}),
    })
  })

  router.post('/login', authRateLimit, async (req, res) => {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : ''
    const password = req.body.password
    if (!EMAIL_PATTERN.test(email) || typeof password !== 'string' || Buffer.byteLength(password, 'utf8') > 72) {
      return res.status(400).json({ error: { code: 'INVALID_CREDENTIALS', message: 'Enter a valid email address and password.' } })
    }
    const user = await User.findByEmail(email, { includePasswordHash: true })
    const valid = user?.passwordHash ? await bcrypt.compare(password, user.passwordHash) : false
    if (!valid) return res.status(401).json({ error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' } })
    if (user.emailVerified === false) {
      return res.status(403).json({ error: { code: 'EMAIL_NOT_VERIFIED', message: 'Verify your email address before signing in.' } })
    }
    createSessionCookie(res, user.id, config)
    return res.json({ user: publicUser(user) })
  })

  router.get('/me', requireAuth(config), (req, res) => res.json({ user: publicUser(req.user) }))

  router.post('/logout', (req, res) => {
    clearSessionCookie(res, config)
    return res.status(204).end()
  })

  router.post('/forgot-password', authRateLimit, async (req, res) => {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : ''
    if (!EMAIL_PATTERN.test(email)) return res.status(400).json({ error: { code: 'INVALID_EMAIL', message: 'Enter a valid email address.' } })
    const user = await User.findByEmail(email)
    let developmentCode
    if (user) {
      const code = createEmailCode()
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000)
      user.resetTokenHash = hashToken(code)
      user.resetExpiresAt = expiresAt
      user.resetCodeHash = hashToken(code)
      user.resetCodeExpiresAt = expiresAt
      await User.save(user)
      try {
        const emailDelivered = await sendPasswordResetEmail({ email: user.email, name: user.name, code })
        if (!emailDelivered) developmentCode = code
      } catch (error) {
        clearResetTokens(user)
        await User.save(user)
        throw error
      }
    }
    return res.status(202).json({
      message: 'If an account exists for that address, a password reset code will be sent.',
      ...(developmentCode ? { developmentCode } : {}),
    })
  })

  router.post('/reset-password', authRateLimit, async (req, res) => {
    const { token, password } = req.body
    if (!validPassword(password)) {
      return res.status(400).json({ error: { code: 'INVALID_RESET', message: 'Enter a valid 6-digit code and a password of at least 8 characters.' } })
    }
    let user
    if (typeof token === 'string' && /^[a-f0-9]{64}$/i.test(token)) {
      user = await User.findByResetToken(hashToken(token))
    } else {
      const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : ''
      const code = req.body.code
      if (!EMAIL_PATTERN.test(email) || typeof code !== 'string' || !/^\d{6}$/.test(code)) {
        return res.status(400).json({ error: { code: 'INVALID_RESET', message: 'Enter your email address and the 6-digit reset code.' } })
      }
      user = await User.findByEmail(email, { includeResetCode: true })
      const resetHash = user?.resetCodeHash || user?.resetTokenHash
      const resetExpiresAt = user?.resetCodeExpiresAt || user?.resetExpiresAt
      if (!user || !resetHash || !validCode(resetHash, code) || !resetExpiresAt || new Date(resetExpiresAt) <= new Date()) {
        return res.status(400).json({ error: { code: 'RESET_EXPIRED', message: 'That reset code is invalid or expired. Request a new code and try again.' } })
      }
    }
    if (!user) return res.status(400).json({ error: { code: 'RESET_EXPIRED', message: 'That reset code is invalid or expired. Request a new code and try again.' } })
    user.passwordHash = await bcrypt.hash(password, 12)
    clearResetTokens(user)
    await User.save(user)
    return res.json({ message: 'Password updated. You can now sign in.' })
  })

  router.get('/google', authRateLimit, (req, res) => {
    const clientId = process.env.GOOGLE_CLIENT_ID
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET
    if (!clientId || !clientSecret) return res.redirect(googleCallbackRedirect(config, { error: 'google_not_configured' }))
    const state = randomBytes(32).toString('hex')
    res.cookie('jobnexa_oauth_state', state, {
      httpOnly: true,
      secure: config.cookieSecure,
      sameSite: 'lax',
      path: '/api/auth/google/callback',
      maxAge: 10 * 60 * 1000,
    })
    const callbackUrl = process.env.GOOGLE_CALLBACK_URL || `${config.apiBaseUrl}/api/auth/google/callback`
    const authorizationUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth')
    authorizationUrl.search = new URLSearchParams({
      client_id: clientId,
      redirect_uri: callbackUrl,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
    }).toString()
    return res.redirect(authorizationUrl.toString())
  })

  router.get('/google/callback', authRateLimit, async (req, res) => {
    const expectedState = req.cookies.jobnexa_oauth_state || ''
    const receivedState = typeof req.query.state === 'string' ? req.query.state : ''
    res.clearCookie('jobnexa_oauth_state', { httpOnly: true, secure: config.cookieSecure, sameSite: 'lax', path: '/api/auth/google/callback' })
    const expectedStateBytes = Buffer.from(expectedState)
    const receivedStateBytes = Buffer.from(receivedState)
    if (!expectedState || expectedStateBytes.length !== receivedStateBytes.length || !timingSafeEqual(expectedStateBytes, receivedStateBytes)) {
      return res.redirect(googleCallbackRedirect(config, { error: 'google_state_invalid' }))
    }
    if (typeof req.query.error === 'string' || typeof req.query.code !== 'string') {
      return res.redirect(googleCallbackRedirect(config, { error: 'google_cancelled' }))
    }
    try {
      const callbackUrl = process.env.GOOGLE_CALLBACK_URL || `${config.apiBaseUrl}/api/auth/google/callback`
      const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: req.query.code,
          client_id: process.env.GOOGLE_CLIENT_ID || '',
          client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
          redirect_uri: callbackUrl,
          grant_type: 'authorization_code',
        }),
        signal: AbortSignal.timeout(10000),
      })
      if (!tokenResponse.ok) throw new Error('Google token exchange failed')
      const tokenData = await tokenResponse.json()
      const profileResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
        signal: AbortSignal.timeout(10000),
      })
      if (!profileResponse.ok) throw new Error('Google profile request failed')
      const googleProfile = await profileResponse.json()
      if (!googleProfile.email || googleProfile.email_verified !== true || !googleProfile.sub) throw new Error('Google did not verify the account email')

      let user = await User.findGoogleUser(googleProfile.sub, googleProfile.email)
      let sendWelcome = false
      let welcomeEmailSent = true
      if (user) {
        sendWelcome = user.emailVerified === false
        if (!user.googleId) user.googleId = googleProfile.sub
        user.emailVerified = true
        user.name = googleProfile.name || user.name
        user.profile.name = user.name
        user.profile.email = user.email
        await User.save(user)
      } else {
        user = await User.create({
          name: googleProfile.name || googleProfile.email,
          email: googleProfile.email.toLowerCase(),
          emailVerified: true,
          googleId: googleProfile.sub,
          profile: { name: googleProfile.name || '', email: googleProfile.email.toLowerCase() },
          roadmap: DEFAULT_ROADMAP,
        })
        sendWelcome = true
      }
      if (sendWelcome) {
        try {
          welcomeEmailSent = await sendWelcomeEmail({ email: user.email, name: user.name })
        } catch (error) {
          welcomeEmailSent = false
          console.error('Welcome email could not be delivered:', error.message)
        }
      }
      createSessionCookie(res, user.id, config)
      return res.redirect(googleCallbackRedirect(config, {
        success: '1',
        ...(!welcomeEmailSent ? { welcome_email: '0' } : {}),
      }))
    } catch (error) {
      console.error('Google sign-in failed:', error.message)
      return res.redirect(googleCallbackRedirect(config, { error: 'google_failed' }))
    }
  })

  return router
}

module.exports = { createAuthRouter }
