const { after, before, test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const nodemailer = require('nodemailer')
const { createApp } = require('../src/app')
const { getJob, searchJobs } = require('../src/services/jobicy')
const { sendVerificationEmail, sendWelcomeEmail } = require('../src/services/email')

let server
let baseUrl
let dataDirectory
let originalFetch
let originalEmailEnvironment
const sentEmails = []
const cookieJar = new Map()
let emailProviderStatus = 200

function updateCookies(response) {
  for (const header of response.headers.getSetCookie()) {
    const [cookie] = header.split(';')
    const separator = cookie.indexOf('=')
    if (separator < 0) continue
    const name = cookie.slice(0, separator)
    const value = cookie.slice(separator + 1)
    if (!value) cookieJar.delete(name)
    else cookieJar.set(name, value)
  }
}

function cookieHeader() {
  return [...cookieJar.entries()].map(([name, value]) => `${name}=${value}`).join('; ')
}

before(async () => {
  originalFetch = global.fetch
  originalEmailEnvironment = {
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
    SMTP_HOST: process.env.SMTP_HOST,
    SMTP_PORT: process.env.SMTP_PORT,
    SMTP_SECURE: process.env.SMTP_SECURE,
    SMTP_USER: process.env.SMTP_USER,
    SMTP_APP_PASSWORD: process.env.SMTP_APP_PASSWORD,
  }
  for (const key of ['SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_APP_PASSWORD']) delete process.env[key]
  process.env.RESEND_API_KEY = 'test-email-api-key'
  process.env.EMAIL_FROM = 'Jobnexa <test@example.com>'
  global.fetch = async (input, options) => {
    if (String(input) === 'https://api.resend.com/emails') {
      sentEmails.push(JSON.parse(options.body))
      const body = emailProviderStatus === 403
        ? JSON.stringify({ message: 'The sender domain is not verified.' })
        : null
      return new Response(body, { status: emailProviderStatus })
    }
    return originalFetch(input, options)
  }
  dataDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'jobnexa-auth-test-'))
  server = createApp({
    jwtSecret: 'test-secret-with-at-least-32-characters',
    storageMode: 'file',
    dataFilePath: path.join(dataDirectory, 'users.json'),
  }).listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  await fs.rm(dataDirectory, { recursive: true, force: true })
  global.fetch = originalFetch
  for (const [key, value] of Object.entries(originalEmailEnvironment)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
})

test('health endpoint reports local authentication storage readiness', async () => {
  const response = await fetch(`${baseUrl}/api/health`)
  const body = await response.json()
  assert.equal(response.status, 200)
  assert.deepEqual(body, { status: 'ok', database: 'local-file' })
})

test('unknown API routes return a structured 404', async () => {
  const response = await fetch(`${baseUrl}/api/not-a-route`)
  const body = await response.json()
  assert.equal(response.status, 404)
  assert.equal(body.error.code, 'NOT_FOUND')
})

test('state-changing requests without a CSRF token are rejected', async () => {
  const response = await fetch(`${baseUrl}/api/auth/logout`, { method: 'POST' })
  const body = await response.json()
  assert.equal(response.status, 403)
  assert.equal(body.error.code, 'CSRF_INVALID')
})

test('CSRF token allows a state-changing request', async () => {
  const csrfResponse = await fetch(`${baseUrl}/api/auth/csrf`)
  const { token } = await csrfResponse.json()
  const cookie = csrfResponse.headers.get('set-cookie').split(';')[0]
  const response = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: { Cookie: cookie, 'X-CSRF-Token': token },
  })
  assert.equal(response.status, 204)
})

test('unconfigured Google sign-in returns to the popup callback with an error', async () => {
  const previousClientId = process.env.GOOGLE_CLIENT_ID
  const previousClientSecret = process.env.GOOGLE_CLIENT_SECRET
  delete process.env.GOOGLE_CLIENT_ID
  delete process.env.GOOGLE_CLIENT_SECRET
  try {
    const response = await fetch(`${baseUrl}/api/auth/google`, { redirect: 'manual' })
    assert.equal(response.status, 302)
    const callback = new URL(response.headers.get('location'))
    assert.equal(callback.pathname, '/auth/google/callback')
    assert.equal(callback.searchParams.get('error'), 'google_not_configured')
  } finally {
    if (previousClientId === undefined) delete process.env.GOOGLE_CLIENT_ID
    else process.env.GOOGLE_CLIENT_ID = previousClientId
    if (previousClientSecret === undefined) delete process.env.GOOGLE_CLIENT_SECRET
    else process.env.GOOGLE_CLIENT_SECRET = previousClientSecret
  }
})

test('CSRF and session checks do not exhaust the authentication attempt limit', async () => {
  for (let attempt = 0; attempt < 35; attempt += 1) {
    const csrfResponse = await fetch(`${baseUrl}/api/auth/csrf`)
    assert.equal(csrfResponse.status, 200)

    const sessionResponse = await fetch(`${baseUrl}/api/auth/me`)
    assert.equal(sessionResponse.status, 401)
  }
})

test('email registration persists credentials, issues a session, and supports logout/login', async () => {
  const csrfResponse = await fetch(`${baseUrl}/api/auth/csrf`)
  const { token } = await csrfResponse.json()
  updateCookies(csrfResponse)
  const csrfHeaders = { Cookie: cookieHeader(), 'X-CSRF-Token': token, 'Content-Type': 'application/json' }

  sentEmails.length = 0
  const registration = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: csrfHeaders,
    body: JSON.stringify({ name: 'Test User', email: 'Test.User@example.com', password: 'a-strong-password' }),
  })
  assert.equal(registration.status, 201)
  const registered = await registration.json()
  assert.deepEqual(registered, { verificationRequired: true, email: 'test.user@example.com' })
  assert.match(sentEmails[0].subject, /verify/i)
  const verificationCode = sentEmails[0].text.match(/code is (\d{6})/)[1]
  const invalidVerificationCode = verificationCode === '000000' ? '000001' : '000000'

  const unverifiedLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: csrfHeaders,
    body: JSON.stringify({ email: 'test.user@example.com', password: 'a-strong-password' }),
  })
  assert.equal(unverifiedLogin.status, 403)
  assert.equal((await unverifiedLogin.json()).error.code, 'EMAIL_NOT_VERIFIED')

  const invalidVerification = await fetch(`${baseUrl}/api/auth/verify-email`, {
    method: 'POST',
    headers: csrfHeaders,
    body: JSON.stringify({ email: registered.email, code: invalidVerificationCode }),
  })
  assert.equal(invalidVerification.status, 400)

  const verification = await fetch(`${baseUrl}/api/auth/verify-email`, {
    method: 'POST',
    headers: csrfHeaders,
    body: JSON.stringify({ email: registered.email, code: verificationCode }),
  })
  updateCookies(verification)
  assert.equal(verification.status, 200)
  const verified = await verification.json()
  assert.equal(verified.user.name, 'Test User')
  assert.equal(verified.user.email, 'test.user@example.com')
  assert.equal('passwordHash' in verified.user, false)
  assert.equal(verified.welcomeEmailSent, true)
  assert.match(sentEmails.at(-1).subject, /welcome/i)

  const session = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookieHeader() } })
  assert.equal(session.status, 200)
  assert.equal((await session.json()).user.email, 'test.user@example.com')

  const duplicate = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: csrfHeaders,
    body: JSON.stringify({ name: 'Duplicate User', email: 'test.user@example.com', password: 'a-strong-password' }),
  })
  assert.equal(duplicate.status, 409)

  const logout = await fetch(`${baseUrl}/api/auth/logout`, { method: 'POST', headers: csrfHeaders })
  updateCookies(logout)
  assert.equal(logout.status, 204)
  const loggedOut = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookieHeader() } })
  assert.equal(loggedOut.status, 401)

  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: csrfHeaders,
    body: JSON.stringify({ email: 'TEST.USER@example.com', password: 'a-strong-password' }),
  })
  updateCookies(login)
  assert.equal(login.status, 200)
  assert.equal((await login.json()).user.email, 'test.user@example.com')

  const resetRequest = await fetch(`${baseUrl}/api/auth/forgot-password`, {
    method: 'POST',
    headers: csrfHeaders,
    body: JSON.stringify({ email: 'test.user@example.com' }),
  })
  assert.equal(resetRequest.status, 202)
  const resetCode = sentEmails.at(-1).text.match(/code is (\d{6})/)[1]
  const invalidResetCode = resetCode === '000000' ? '000001' : '000000'
  const invalidReset = await fetch(`${baseUrl}/api/auth/reset-password`, {
    method: 'POST',
    headers: csrfHeaders,
    body: JSON.stringify({ email: 'test.user@example.com', code: invalidResetCode, password: 'another-strong-password' }),
  })
  assert.equal(invalidReset.status, 400)
  const reset = await fetch(`${baseUrl}/api/auth/reset-password`, {
    method: 'POST',
    headers: csrfHeaders,
    body: JSON.stringify({ email: 'test.user@example.com', code: resetCode, password: 'another-strong-password' }),
  })
  assert.equal(reset.status, 200)
  const oldPasswordLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: csrfHeaders,
    body: JSON.stringify({ email: 'test.user@example.com', password: 'a-strong-password' }),
  })
  assert.equal(oldPasswordLogin.status, 401)
  const newPasswordLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: csrfHeaders,
    body: JSON.stringify({ email: 'test.user@example.com', password: 'another-strong-password' }),
  })
  assert.equal(newPasswordLogin.status, 200)
})

test('welcome email delivery failure does not prevent email verification or sign-in', async () => {
  const previousProviderStatus = emailProviderStatus
  emailProviderStatus = 200
  try {
    const csrfResponse = await fetch(`${baseUrl}/api/auth/csrf`)
    const { token } = await csrfResponse.json()
    const cookie = csrfResponse.headers.get('set-cookie').split(';')[0]
    const headers = { Cookie: cookie, 'X-CSRF-Token': token, 'Content-Type': 'application/json' }
    const email = `welcome-outage-${Date.now()}@example.com`
    sentEmails.length = 0

    const registration = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: 'Welcome Outage', email, password: 'a-strong-password' }),
    })
    assert.equal(registration.status, 201)
    const code = sentEmails.at(-1).text.match(/code is (\d{6})/)[1]
    emailProviderStatus = 502

    const verification = await fetch(`${baseUrl}/api/auth/verify-email`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ email, code }),
    })
    updateCookies(verification)
    assert.equal(verification.status, 200)
    assert.equal((await verification.json()).welcomeEmailSent, false)
    const session = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: cookieHeader() } })
    assert.equal(session.status, 200)
  } finally {
    emailProviderStatus = previousProviderStatus
  }
})

test('development mode returns verification and reset codes when email delivery is not configured', async () => {
  const previousNodeEnv = process.env.NODE_ENV
  const previousApiKey = process.env.RESEND_API_KEY
  const previousEmailFrom = process.env.EMAIL_FROM
  process.env.NODE_ENV = 'development'
  delete process.env.RESEND_API_KEY
  delete process.env.EMAIL_FROM
  try {
    const csrfResponse = await fetch(`${baseUrl}/api/auth/csrf`)
    const { token } = await csrfResponse.json()
    const cookie = csrfResponse.headers.get('set-cookie').split(';')[0]
    const headers = { Cookie: cookie, 'X-CSRF-Token': token, 'Content-Type': 'application/json' }
    const email = 'local-fallback@example.com'

    const registration = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: 'Local User', email, password: 'a-strong-password' }),
    })
    const registrationBody = await registration.json()
    assert.equal(registration.status, 201)
    assert.match(registrationBody.developmentCode, /^\d{6}$/)

    const verification = await fetch(`${baseUrl}/api/auth/verify-email`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ email, code: registrationBody.developmentCode }),
    })
    assert.equal(verification.status, 200)

    const resetRequest = await fetch(`${baseUrl}/api/auth/forgot-password`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ email }),
    })
    const resetBody = await resetRequest.json()
    assert.equal(resetRequest.status, 202)
    assert.match(resetBody.developmentCode, /^\d{6}$/)
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = previousNodeEnv
    if (previousApiKey === undefined) delete process.env.RESEND_API_KEY
    else process.env.RESEND_API_KEY = previousApiKey
    if (previousEmailFrom === undefined) delete process.env.EMAIL_FROM
    else process.env.EMAIL_FROM = previousEmailFrom
  }
})

test('email fallback remains disabled outside development', async () => {
  const previousNodeEnv = process.env.NODE_ENV
  const previousApiKey = process.env.RESEND_API_KEY
  const previousEmailFrom = process.env.EMAIL_FROM
  const previousProviderStatus = emailProviderStatus
  process.env.NODE_ENV = 'production'
  delete process.env.RESEND_API_KEY
  delete process.env.EMAIL_FROM
  try {
    await assert.rejects(
      sendVerificationEmail({ email: 'user@example.com', name: 'User', code: '123456' }),
      (error) => error.code === 'EMAIL_NOT_CONFIGURED' && error.status === 503,
    )
    process.env.RESEND_API_KEY = 'test-email-api-key'
    process.env.EMAIL_FROM = 'Jobnexa <test@example.com>'
    emailProviderStatus = 502
    await assert.rejects(
      sendVerificationEmail({ email: 'user@example.com', name: 'User', code: '123456' }),
      (error) => error.code === 'EMAIL_DELIVERY_FAILED' && error.status === 502,
    )
    await assert.rejects(
      sendWelcomeEmail({ email: 'user@example.com', name: 'User' }),
      (error) => error.code === 'EMAIL_DELIVERY_FAILED' && error.status === 502,
    )
  } finally {
    emailProviderStatus = previousProviderStatus
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = previousNodeEnv
    if (previousApiKey === undefined) delete process.env.RESEND_API_KEY
    else process.env.RESEND_API_KEY = previousApiKey
    if (previousEmailFrom === undefined) delete process.env.EMAIL_FROM
    else process.env.EMAIL_FROM = previousEmailFrom
  }
})

test('configured email provider failures do not return misleading development codes', async () => {
  const previousNodeEnv = process.env.NODE_ENV
  const previousApiKey = process.env.RESEND_API_KEY
  const previousEmailFrom = process.env.EMAIL_FROM
  const previousProviderStatus = emailProviderStatus
  process.env.NODE_ENV = 'development'
  process.env.RESEND_API_KEY = 'test-email-api-key'
  process.env.EMAIL_FROM = 'Jobnexa <test@example.com>'
  emailProviderStatus = 502
  try {
    const csrfResponse = await fetch(`${baseUrl}/api/auth/csrf`)
    const { token } = await csrfResponse.json()
    const cookie = csrfResponse.headers.get('set-cookie').split(';')[0]
    const headers = { Cookie: cookie, 'X-CSRF-Token': token, 'Content-Type': 'application/json' }
    const email = 'provider-outage@example.com'

    const registration = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: 'Provider Outage', email, password: 'a-strong-password' }),
    })
    const registrationBody = await registration.json()
    assert.equal(registration.status, 502)
    assert.equal(registrationBody.error.code, 'EMAIL_DELIVERY_FAILED')
    assert.equal('developmentCode' in registrationBody, false)
  } finally {
    emailProviderStatus = previousProviderStatus
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = previousNodeEnv
    if (previousApiKey === undefined) delete process.env.RESEND_API_KEY
    else process.env.RESEND_API_KEY = previousApiKey
    if (previousEmailFrom === undefined) delete process.env.EMAIL_FROM
    else process.env.EMAIL_FROM = previousEmailFrom
  }
})

test('development mode reports the provider rejection reason without exposing credentials', async () => {
  const previousNodeEnv = process.env.NODE_ENV
  const previousApiKey = process.env.RESEND_API_KEY
  const previousEmailFrom = process.env.EMAIL_FROM
  const previousProviderStatus = emailProviderStatus
  process.env.NODE_ENV = 'development'
  process.env.RESEND_API_KEY = 'test-email-api-key'
  process.env.EMAIL_FROM = 'Jobnexa <test@example.com>'
  emailProviderStatus = 403
  try {
    await assert.rejects(
      sendVerificationEmail({ email: 'user@example.com', name: 'User', code: '123456' }),
      (error) => error.code === 'EMAIL_DELIVERY_FAILED'
        && error.status === 502
        && /sender domain is not verified/i.test(error.message)
        && !error.message.includes('test-email-api-key'),
    )
  } finally {
    emailProviderStatus = previousProviderStatus
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = previousNodeEnv
    if (previousApiKey === undefined) delete process.env.RESEND_API_KEY
    else process.env.RESEND_API_KEY = previousApiKey
    if (previousEmailFrom === undefined) delete process.env.EMAIL_FROM
    else process.env.EMAIL_FROM = previousEmailFrom
  }
})

test('configured SMTP sends verification email through the authenticated mailbox', async () => {
  const previousEnvironment = Object.fromEntries(
    ['EMAIL_FROM', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_APP_PASSWORD']
      .map((key) => [key, process.env[key]]),
  )
  const previousCreateTransport = nodemailer.createTransport
  let transportOptions
  let sentMessage
  process.env.EMAIL_FROM = 'Jobnexa <sender@gmail.com>'
  process.env.SMTP_HOST = 'smtp.gmail.com'
  process.env.SMTP_PORT = '465'
  process.env.SMTP_SECURE = 'true'
  process.env.SMTP_USER = 'sender@gmail.com'
  process.env.SMTP_APP_PASSWORD = 'test-app-password'
  nodemailer.createTransport = (options) => {
    transportOptions = options
    return { sendMail: async (message) => { sentMessage = message } }
  }
  try {
    const sent = await sendVerificationEmail({ email: 'recipient@example.com', name: 'User', code: '123456' })
    assert.equal(sent, true)
    assert.equal(transportOptions.host, 'smtp.gmail.com')
    assert.equal(transportOptions.auth.user, 'sender@gmail.com')
    assert.equal(transportOptions.auth.pass, 'test-app-password')
    assert.equal(sentMessage.to, 'recipient@example.com')
    assert.match(sentMessage.text, /123456/)
  } finally {
    nodemailer.createTransport = previousCreateTransport
    for (const [key, value] of Object.entries(previousEnvironment)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
})

test('workspace APIs persist sidebar data, resume files, activity, and dashboard metrics', async () => {
  const csrfResponse = await fetch(`${baseUrl}/api/auth/csrf`)
  const { token } = await csrfResponse.json()
  updateCookies(csrfResponse)
  const headers = () => ({ Cookie: cookieHeader(), 'X-CSRF-Token': token, 'Content-Type': 'application/json' })
  const email = `workspace-${Date.now()}@example.com`

  const registration = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ name: 'Workspace User', email, password: 'a-strong-password' }),
  })
  assert.equal(registration.status, 201)
  const registrationBody = await registration.json()
  const verificationCode = registrationBody.developmentCode || sentEmails.at(-1).text.match(/code is (\d{6})/)[1]
  const verification = await fetch(`${baseUrl}/api/auth/verify-email`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ email, code: verificationCode }),
  })
  updateCookies(verification)
  assert.equal(verification.status, 200)

  const request = (path, method = 'GET', body) => fetch(`${baseUrl}/api/me${path}`, {
    method,
    headers: headers(),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  const profileUpdate = await request('/profile', 'PUT', {
    profile: { name: 'Workspace Profile', title: 'Product Designer', email },
  })
  assert.equal(profileUpdate.status, 200)
  assert.equal((await (await request('/profile')).json()).profile.title, 'Product Designer')

  const preferenceUpdate = await request('/preferences', 'PUT', {
    preferences: { opportunities: false, weeklyDigest: true, productNotes: true, profileVisibility: 'Recruiters' },
  })
  assert.equal(preferenceUpdate.status, 200)
  assert.equal((await (await request('/preferences')).json()).preferences.weeklyDigest, true)

  const skillsUpdate = await request('/skills', 'PUT', { skills: ['Research', 'Figma'] })
  assert.equal(skillsUpdate.status, 200)
  assert.deepEqual((await (await request('/skills')).json()).skills, ['Research', 'Figma'])

  const roadmap = [{
    id: 'test-step',
    title: 'Build a portfolio case study',
    description: 'Document one project.',
    time: '1 hour',
    category: 'Portfolio',
    impact: 'Tell your story',
    link: '/profile',
    done: true,
  }]
  assert.equal((await request('/roadmap', 'PUT', { roadmap })).status, 200)
  assert.equal((await (await request('/roadmap')).json()).roadmap[0].done, true)

  assert.equal((await request('/saved-jobs', 'PUT', { jobIds: ['job-123'] })).status, 200)
  assert.deepEqual((await (await request('/saved-jobs')).json()).jobIds, ['job-123'])
  assert.equal((await request('/applications', 'PUT', { jobIds: ['job-123'] })).status, 200)
  assert.deepEqual((await (await request('/applications')).json()).jobIds, ['job-123'])

  const resumeForm = new FormData()
  resumeForm.append('resume', new Blob(['%PDF-test-resume'], { type: 'application/pdf' }), 'resume.pdf')
  const upload = await fetch(`${baseUrl}/api/me/resume`, {
    method: 'POST',
    headers: { Cookie: cookieHeader(), 'X-CSRF-Token': token },
    body: resumeForm,
  })
  assert.equal(upload.status, 201)
  assert.equal((await upload.json()).resume.name, 'resume.pdf')
  const analysis = await (await request('/resume/analysis')).json()
  assert.equal(analysis.analysis.resume.name, 'resume.pdf')
  assert.equal(analysis.analysis.documentAnalyzed, false)
  assert.equal(analysis.analysis.skillsCount, 2)
  const download = await fetch(`${baseUrl}/api/me/resume/download`, { headers: { Cookie: cookieHeader() } })
  assert.equal(download.status, 200)
  assert.equal(await download.text(), '%PDF-test-resume')

  const activity = await (await request('/activity')).json()
  for (const type of ['Your profile', 'Skills', 'Career plan', 'Opportunities', 'Resume']) {
    assert.ok(activity.items.some((item) => item.type === type), `expected ${type} activity`)
  }
  const dashboard = await (await request('/dashboard')).json()
  assert.equal(dashboard.metrics.skillsCount, 2)
  assert.equal(dashboard.metrics.savedJobsCount, 1)
  assert.equal(dashboard.metrics.applicationsCount, 1)
  assert.equal(dashboard.metrics.resumeUploaded, true)

  assert.equal((await request('/resume', 'DELETE')).status, 204)
  assert.equal((await (await request('/resume')).json()).resume, null)
  const updatedDashboard = await (await request('/dashboard')).json()
  assert.equal(updatedDashboard.metrics.resumeUploaded, false)
})

test('protected workspace APIs require a session', async () => {
  const response = await fetch(`${baseUrl}/api/me/profile`)
  const body = await response.json()
  assert.equal(response.status, 401)
  assert.equal(body.error.code, 'UNAUTHENTICATED')
})

test('empty authentication payloads receive a validation error, not a server error', async () => {
  const csrfResponse = await fetch(`${baseUrl}/api/auth/csrf`)
  const { token } = await csrfResponse.json()
  const cookie = csrfResponse.headers.get('set-cookie').split(';')[0]
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { Cookie: cookie, 'X-CSRF-Token': token },
  })
  const body = await response.json()
  assert.equal(response.status, 400)
  assert.equal(body.error.code, 'INVALID_REGISTRATION')
})

test('an empty local user-store file allows account creation', async () => {
  await fs.writeFile(path.join(dataDirectory, 'users.json'), '')
  const csrfResponse = await fetch(`${baseUrl}/api/auth/csrf`)
  const { token } = await csrfResponse.json()
  const cookie = csrfResponse.headers.get('set-cookie').split(';')[0]
  const response = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { Cookie: cookie, 'X-CSRF-Token': token, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Empty Store User',
      email: `empty-store-${Date.now()}@example.com`,
      password: 'a-strong-password',
    }),
  })
  assert.equal(response.status, 201)
})

test('job search reports a structured error when the live feed is unreachable', async () => {
  const previousFetch = global.fetch
  global.fetch = async () => { throw new Error('upstream unavailable') }
  try {
    await assert.rejects(searchJobs({ query: 'designer', skills: [] }), (error) => {
      assert.equal(error.status, 502)
      assert.equal(error.code, 'JOB_PROVIDER_ERROR')
      return true
    })
  } finally {
    global.fetch = previousFetch
  }
})

test('job search maps and caches the public Jobicy feed without credentials', async () => {
  const previousFetch = global.fetch
  let requests = 0
  global.fetch = async (input, options) => {
    requests += 1
    const url = new URL(input)
    assert.equal(url.origin, 'https://jobicy.com')
    assert.equal(url.pathname, '/api/jobs')
    assert.equal(url.searchParams.get('count'), '200')
    assert.equal(options.headers.Accept, 'application/json')
    assert.equal(options.headers.Authorization, undefined)
    return new Response(JSON.stringify({
      success: true,
      lastUpdate: '2026-11-14T03:05:13+00:00',
      jobs: [
        {
          id: 90001,
          url: 'https://jobicy.com/jobs/90001-software-engineer',
          jobTitle: 'Remote Software Engineer',
          companyName: 'Real Feed Company',
          jobIndustry: ['Software Engineering'],
          jobType: ['Full-Time'],
          jobGeo: 'USA',
          jobLevel: 'Mid-level',
          jobExcerpt: 'Build software with JavaScript.',
          jobDescription: '<p>Build software with <strong>JavaScript</strong> and React.</p>',
          pubDate: '2026-11-13T10:00:00+00:00',
          salaryMin: 100000,
          salaryMax: 130000,
          salaryCurrency: 'USD',
          salaryPeriod: 'yearly',
        },
        {
          id: 90002,
          url: 'https://jobicy.com/jobs/90002-software-intern',
          jobTitle: 'Software Engineering Intern',
          companyName: 'Real Internship Company',
          jobIndustry: ['Software Engineering'],
          jobType: ['Internship'],
          jobGeo: 'USA',
          jobLevel: 'Intern',
          jobExcerpt: 'Learn software engineering.',
          jobDescription: '<p>Learn software engineering.</p>',
          pubDate: '2026-11-12T10:00:00+00:00',
        },
      ],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }
  try {
    const result = await searchJobs({ query: 'remote software engineer', skills: ['JavaScript', 'React'], sort: 'recent' })
    assert.equal(result.jobs.length, 1)
    assert.equal(result.jobs[0].id, '90001')
    assert.equal(result.jobs[0].company, 'Real Feed Company')
    assert.equal(result.jobs[0].match, 100)
    assert.match(result.jobs[0].fullDescription, /JavaScript and React/)
    assert.doesNotMatch(result.jobs[0].fullDescription, /<[^>]+>/)
    assert.match(result.jobs[0].salary, /100,000/)
    assert.equal(result.jobs[0].url, 'https://jobicy.com/jobs/90001-software-engineer')
    assert.equal(result.lastUpdated, '2026-11-14T03:05:13+00:00')

    const internships = await searchJobs({ query: 'software', internshipsOnly: true, skills: [] })
    assert.deepEqual(internships.jobs.map((job) => job.id), ['90002'])
    assert.equal(internships.jobs[0].match, null)
    assert.equal((await getJob('90001', ['JavaScript'])).id, '90001')
    assert.equal(requests, 1)
  } finally {
    global.fetch = previousFetch
  }
})
