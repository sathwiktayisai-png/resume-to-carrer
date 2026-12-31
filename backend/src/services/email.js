const nodemailer = require('nodemailer')

function emailConfigurationError(message) {
  const error = new Error(message)
  error.status = 503
  error.code = 'EMAIL_NOT_CONFIGURED'
  return error
}

async function sendEmail({ email, subject, text }) {
  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.EMAIL_FROM
  const smtpHost = process.env.SMTP_HOST?.trim()
  const smtpUser = process.env.SMTP_USER?.trim()
  const smtpAppPassword = process.env.SMTP_APP_PASSWORD?.trim()
  const smtpRequested = Boolean(smtpHost || smtpUser || smtpAppPassword)

  if (smtpRequested) {
    if (!smtpHost || !smtpUser || !smtpAppPassword || !from) {
      throw emailConfigurationError('SMTP email is incomplete. Set SMTP_HOST, SMTP_USER, SMTP_APP_PASSWORD, and EMAIL_FROM.')
    }

    const port = Number.parseInt(process.env.SMTP_PORT || '465', 10)
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw emailConfigurationError('SMTP_PORT must be a valid TCP port number.')
    }
    const secure = process.env.SMTP_SECURE === undefined
      ? port === 465
      : process.env.SMTP_SECURE.toLowerCase() === 'true'

    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port,
        secure,
        auth: {
          user: smtpUser,
          pass: smtpHost === 'smtp.gmail.com' ? smtpAppPassword.replace(/\s+/g, '') : smtpAppPassword,
        },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 10000,
      })
      await transporter.sendMail({ from, to: email, subject, text })
      return true
    } catch (cause) {
      const details = process.env.NODE_ENV === 'development' && cause instanceof Error ? ` ${cause.message}` : ''
      const error = new Error(`The SMTP provider could not deliver the message.${details}`)
      error.status = 502
      error.code = 'EMAIL_DELIVERY_FAILED'
      throw error
    }
  }

  if (!apiKey || !from) {
    if (process.env.NODE_ENV === 'development') return false
    const error = new Error('Email delivery is not configured. Set RESEND_API_KEY and EMAIL_FROM.')
    error.status = 503
    error.code = 'EMAIL_NOT_CONFIGURED'
    throw error
  }

  let response
  try {
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [email], subject, text }),
      signal: AbortSignal.timeout(10000),
    })
  } catch (cause) {
    const details = process.env.NODE_ENV === 'development' && cause instanceof Error ? ` ${cause.message}` : ''
    const error = new Error(`The email provider could not be reached.${details}`)
    error.status = 502
    error.code = 'EMAIL_DELIVERY_FAILED'
    throw error
  }
  if (!response.ok) {
    let providerMessage = ''
    try {
      const body = await response.json()
      if (typeof body.message === 'string') providerMessage = body.message
      else if (typeof body.error === 'string') providerMessage = body.error
    } catch {
      providerMessage = ''
    }
    const details = process.env.NODE_ENV === 'development'
      ? providerMessage.replace(/[\r\n\t]/g, ' ').slice(0, 200)
      : ''
    const message = details
      ? `The email provider rejected the message: ${details}`
      : 'The email provider could not deliver the message.'
    const error = new Error(message)
    error.status = 502
    error.code = 'EMAIL_DELIVERY_FAILED'
    throw error
  }
  return true
}

async function sendVerificationEmail({ email, name, code }) {
  return sendEmail({
    email,
    subject: 'Verify your Jobnexa email',
    text: `Hi ${name},\n\nYour Jobnexa verification code is ${code}.\n\nEnter this 6-digit code in Jobnexa to verify your email. It expires in 10 minutes. If you did not create this account, you can ignore this message.`,
  })
}

async function sendPasswordResetEmail({ email, name, code }) {
  return sendEmail({
    email,
    subject: 'Your Jobnexa password reset code',
    text: `Hi ${name},\n\nYour Jobnexa password reset code is ${code}.\n\nEnter this 6-digit code in Jobnexa to choose a new password. It expires in 10 minutes. If you did not request this, you can ignore this message.`,
  })
}

async function sendWelcomeEmail({ email, name }) {
  return sendEmail({
    email,
    subject: 'Welcome to Jobnexa',
    text: `Hi ${name},\n\nWelcome to Jobnexa! Your account is ready. Sign in whenever you are ready to explore your next career opportunity.\n\nThe Jobnexa team`,
  })
}

module.exports = { sendPasswordResetEmail, sendVerificationEmail, sendWelcomeEmail }
