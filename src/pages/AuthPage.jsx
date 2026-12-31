import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BriefcaseBusiness, FileText, LockKeyhole, Mail, ShieldCheck, Target, UserRound, X } from 'lucide-react'
import Brand from '../components/Brand'
import Button from '../components/Button'
import { useAuth } from '../contexts/useAuth'
import { apiRequest, apiUrl } from '../lib/api'

const googleErrorMessages = {
  google_not_configured: 'Google sign-in is not configured. Add valid Google OAuth credentials to the backend environment.',
  google_state_invalid: 'Google sign-in could not be verified. Please try again.',
  google_cancelled: 'Google sign-in was cancelled.',
  google_failed: 'Google sign-in could not be completed. Please try email and password or try again later.',
}
const currentYear = new Date().getFullYear()

export default function AuthPage({ mode, modal = false }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const { user, signIn, register, verifyEmail, refreshUser } = useAuth()
  const backgroundLocation = location.state?.backgroundLocation
  const [view, setView] = useState(mode)
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [googlePending, setGooglePending] = useState(false)
  const googlePopup = useRef(null)
  const googleTimeout = useRef(null)
  const emailInput = useRef(null)
  const formError = error || googleErrorMessages[searchParams.get('error')]

  useEffect(() => {
    if (user && ['login', 'register', 'verify'].includes(view)) {
      navigate('/dashboard', { replace: true })
    }
  }, [user, view, navigate])

  useEffect(() => {
    const handleGoogleResult = async (result) => {
      if (result?.type !== 'jobnexa:google-auth' || !googlePending) return
      googlePopup.current = null
      window.clearTimeout(googleTimeout.current)
      setGooglePending(false)
      if (!result.success) {
        setError(googleErrorMessages[result.error] || googleErrorMessages.google_failed)
        return
      }

      try {
        await refreshUser()
        setNotice(result.welcomeEmailSent === false
          ? 'Google sign-in complete, but we could not send your welcome email.'
          : 'Google sign-in complete. Opening your dashboard…')
      } catch (requestError) {
        setError(requestError.message)
      }
    }

    const handleWindowMessage = (event) => {
      if (event.origin !== window.location.origin || event.source !== googlePopup.current) return
      handleGoogleResult(event.data)
    }

    const channel = typeof BroadcastChannel === 'undefined'
      ? null
      : new BroadcastChannel('jobnexa-google-auth')
    const handleChannelMessage = (event) => handleGoogleResult(event.data)
    channel?.addEventListener('message', handleChannelMessage)
    window.addEventListener('message', handleWindowMessage)
    return () => {
      channel?.removeEventListener('message', handleChannelMessage)
      channel?.close()
      window.removeEventListener('message', handleWindowMessage)
    }
  }, [googlePending, navigate, refreshUser])

  useEffect(() => {
    return () => window.clearTimeout(googleTimeout.current)
  }, [])

  useEffect(() => {
    if (!modal) return undefined
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        navigate(backgroundLocation || '/', { replace: true })
        return
      }
      if (event.key !== 'Tab') return
      const focusable = [...document.querySelectorAll('.auth-dialog button:not(:disabled), .auth-dialog a[href], .auth-dialog input:not(:disabled)')]
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (!first || !last) return
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', closeOnEscape)
    emailInput.current?.focus()
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [modal, navigate, backgroundLocation, view])

  const close = () => {
    if (backgroundLocation) navigate(backgroundLocation, { replace: true })
    else navigate('/', { replace: true })
  }

  const changeView = (nextView) => {
    setView(nextView)
    setError('')
    setNotice('')
    setShowPassword(false)
    if (nextView !== 'forgot' && nextView !== view) {
      navigate(nextView === 'register' ? '/register' : '/login', {
        replace: true,
        state: modal ? { backgroundLocation } : location.state,
      })
    }
  }

  const resendVerificationCode = async () => {
    setError('')
    setNotice('')
    setSubmitting(true)
    try {
      const result = await apiRequest('/auth/resend-verification', { method: 'POST', body: { email: email.trim().toLowerCase() } })
      setNotice(result.developmentCode
        ? `Email delivery is unavailable. Development verification code: ${result.developmentCode}.`
        : 'If this account needs verification, a new code has been sent.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  const resendResetCode = async () => {
    setError('')
    setNotice('')
    setSubmitting(true)
    try {
      const result = await apiRequest('/auth/forgot-password', { method: 'POST', body: { email: email.trim().toLowerCase() } })
      setNotice(result.developmentCode
        ? `Email delivery is unavailable. Development reset code: ${result.developmentCode}.`
        : 'If an account exists for that address, a new reset code has been sent.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setNotice('')
    const normalizedEmail = email.trim().toLowerCase()
    const formData = new FormData(event.currentTarget)
    setSubmitting(true)
    try {
      if (view === 'forgot') {
        const result = await apiRequest('/auth/forgot-password', { method: 'POST', body: { email: normalizedEmail } })
        setView('reset')
        setNotice(result.developmentCode
          ? `Email delivery is unavailable. Development reset code: ${result.developmentCode}.`
          : 'If an account exists for that address, a 6-digit reset code has been emailed. Check your inbox.')
      } else if (view === 'verify') {
        const result = await verifyEmail(normalizedEmail, String(formData.get('code') || '').trim())
        setNotice(result.welcomeEmailSent
          ? 'Email verified and welcome email sent. Opening your dashboard…'
          : 'Email verified, but we could not send your welcome email. You can still use your account.')
      } else if (view === 'reset') {
        const password = formData.get('password')
        const confirmation = formData.get('confirmPassword')
        if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
          setError('Use a password between 8 and 72 characters.')
          return
        }
        if (password !== confirmation) {
          setError('Those passwords do not match.')
          return
        }
        const token = searchParams.get('token')
        const body = token
          ? { token, password }
          : { email: normalizedEmail, code: String(formData.get('code') || '').trim(), password }
        await apiRequest('/auth/reset-password', { method: 'POST', body })
        setNotice('Your password has been updated. Sign in with your new password.')
        setView('login')
        if (token) navigate('/login', { replace: true })
      } else {
        const password = formData.get('password')
        if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
          setError('Use a password between 8 and 72 characters.')
          return
        }
        if (view === 'register') {
          const result = await register(name.trim(), normalizedEmail, password)
          setView('verify')
          setNotice(result.developmentCode
            ? `Email delivery is unavailable. Development verification code: ${result.developmentCode}.`
            : 'We sent a 6-digit verification code to your email. Verify it to finish creating your account.')
        } else {
          await signIn(normalizedEmail, password)
          setNotice('Signed in. Opening your dashboard…')
        }
      }
    } catch (requestError) {
      if (view === 'register' && ['EMAIL_DELIVERY_FAILED', 'EMAIL_NOT_CONFIGURED'].includes(requestError.code)) {
        setView('verify')
        setNotice(requestError.code === 'EMAIL_NOT_CONFIGURED'
          ? 'Your account was created, but verification email delivery is not configured. Set up email delivery, then request a new code.'
          : 'Your account was created, but the verification email could not be delivered. Try sending a new code.')
      } else if (view === 'login' && requestError.code === 'EMAIL_NOT_VERIFIED') {
        setView('verify')
        setNotice('Verify your email address to continue. You can request a fresh code below.')
      }
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleGoogleSignIn = () => {
    setError('')
    const popup = window.open(apiUrl('/auth/google'), 'jobnexa-google-sign-in', 'popup,width=520,height=680,resizable=yes,scrollbars=yes')
    if (!popup) {
      setError('Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.')
      return
    }
    googlePopup.current = popup
    setGooglePending(true)
    googleTimeout.current = window.setTimeout(() => {
      if (googlePopup.current !== popup) return
      googlePopup.current = null
      setGooglePending(false)
      setError('Google sign-in timed out. Please try again.')
    }, 120000)
  }

  const formContent = <section className={`auth-form-side ${modal ? 'auth-modal-form-side' : ''}`}>
    {!modal && <div className="auth-form-top"><span>{view === 'register' ? 'Already have a little momentum?' : 'New to Jobnexa?'}</span><button type="button" onClick={() => changeView(view === 'register' ? 'login' : 'register')}>{view === 'register' ? 'Log in' : 'Create an account'} <ArrowRight size={14} /></button></div>}
    {modal && <div className="auth-dialog-top"><Brand /><button className="auth-modal-close" type="button" onClick={close} aria-label="Close sign in"><X size={20} /></button></div>}
    <div className="auth-form-wrap">
      {view === 'verify' ? <>
        <button className="auth-back-link" type="button" onClick={() => changeView('login')}><ArrowLeft size={15} /> Back to log in</button>
        <span className="eyebrow">VERIFY YOUR EMAIL</span>
        <h2>Check your inbox</h2>
        <p>Enter the 6-digit code we sent to {email || 'your email address'}. The code expires in 10 minutes.</p>
        <form className="auth-form" onSubmit={handleSubmit}>
          <label>Email address<span className="input-wrap"><Mail size={16} /><input name="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength="254" required /></span></label>
          <label>Verification code<span className="input-wrap"><input name="code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength="6" placeholder="6-digit code" required /></span></label>
          {formError && <p className="form-error" role="alert">{formError}</p>}
          {notice && <p className="auth-notice" role="status">{notice}</p>}
          <Button type="submit" className="auth-submit" disabled={submitting}>{submitting ? 'Verifying…' : 'Verify email'} <ArrowRight size={15} /></Button>
          <button type="button" className="auth-secondary-action" onClick={resendVerificationCode} disabled={submitting}>Send a new verification code</button>
        </form>
      </> : view === 'forgot' ? <>
        <button className="auth-back-link" type="button" onClick={() => changeView('login')}><ArrowLeft size={15} /> Back to log in</button>
        <span className="eyebrow">ACCOUNT RECOVERY</span>
        <h2>Forgot your password?</h2>
        <p>Enter the email address you use for Jobnexa.</p>
        <form className="auth-form" onSubmit={handleSubmit}>
          <label>Email address<span className="input-wrap"><Mail size={16} /><input ref={emailInput} name="email" type="email" placeholder="you@example.com" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></span></label>
          {formError && <p className="form-error" role="alert">{formError}</p>}
          {notice && <p className="auth-notice" role="status">{notice}</p>}
          <Button type="submit" className="auth-submit" disabled={submitting}>{submitting ? 'Sending…' : 'Continue'} <ArrowRight size={15} /></Button>
        </form>
      </> : view === 'reset' ? <>
        <span className="eyebrow">ACCOUNT RECOVERY</span>
        <h2>Choose a new password</h2>
        <p>{searchParams.get('token') ? 'Use between 8 and 72 characters to protect your account.' : 'Enter the 6-digit code sent to your email, then choose a new password.'}</p>
        <form className="auth-form" onSubmit={handleSubmit}>
          {!searchParams.get('token') && <>
            <label>Email address<span className="input-wrap"><Mail size={16} /><input ref={emailInput} name="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength="254" required /></span></label>
            <label>Reset code<span className="input-wrap"><input name="code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength="6" placeholder="6-digit code" required /></span></label>
          </>}
          <label>New password<span className="input-wrap"><LockKeyhole size={16} /><input name="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" minLength="8" maxLength="72" required /><button type="button" className="show-password" onClick={() => setShowPassword((shown) => !shown)}>{showPassword ? 'Hide' : 'Show'}</button></span></label>
          <label>Confirm new password<span className="input-wrap"><LockKeyhole size={16} /><input name="confirmPassword" type={showPassword ? 'text' : 'password'} autoComplete="new-password" minLength="8" maxLength="72" required /></span></label>
          {formError && <p className="form-error" role="alert">{formError}</p>}
          {notice && <p className="auth-notice" role="status">{notice}</p>}
          <Button type="submit" className="auth-submit" disabled={submitting}>{submitting ? 'Updating…' : 'Update password'} <ArrowRight size={15} /></Button>
          {!searchParams.get('token') && <button type="button" className="auth-secondary-action" onClick={resendResetCode} disabled={submitting}>Send a new reset code</button>}
        </form>
      </> : <>
        <span className="eyebrow">{view === 'register' ? 'A GOOD PLACE TO BEGIN' : 'WELCOME BACK'}</span>
        <h2>{view === 'register' ? 'Create your account' : 'Good to have you back.'}</h2>
        <p>{view === 'register' ? 'Start making room for what’s next.' : 'Log in to pick up where you left off.'}</p>
        <button className="auth-google-button" type="button" onClick={handleGoogleSignIn} disabled={googlePending}><GoogleIcon />{googlePending ? 'Waiting for Google…' : 'Continue with Google'}</button>
        <div className="auth-divider"><span>or continue with email</span></div>
        <form className="auth-form" onSubmit={handleSubmit}>
          {view === 'register' && <label>Your name<span className="input-wrap"><UserRound size={16} /><input ref={emailInput} name="name" type="text" placeholder="Your name" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} maxLength="100" required /></span></label>}
          <label>Email address<span className="input-wrap"><Mail size={16} /><input ref={view === 'login' ? emailInput : undefined} name="email" type="email" placeholder="you@example.com" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength="254" required /></span></label>
          <label>Password<span className="input-wrap"><LockKeyhole size={16} /><input name="password" type={showPassword ? 'text' : 'password'} placeholder="At least 8 characters" autoComplete={view === 'register' ? 'new-password' : 'current-password'} minLength="8" maxLength="72" required /><button type="button" className="show-password" onClick={() => setShowPassword((shown) => !shown)}>{showPassword ? 'Hide' : 'Show'}</button></span></label>
          {view === 'login' && <button type="button" className="forgot-link" onClick={() => changeView('forgot')}>Forgot password?</button>}
          {formError && <p className="form-error" role="alert">{formError}</p>}
          {notice && <p className="auth-notice" role="status">{notice}</p>}
          <Button type="submit" className="auth-submit" disabled={submitting}>{submitting ? 'Please wait…' : view === 'register' ? 'Create your account' : 'Log in to Jobnexa'} <ArrowRight size={15} /></Button>
        </form>
      </>}
      {view !== 'forgot' && view !== 'reset' && view !== 'verify' && <div className="auth-legal"><ShieldCheck size={14} /> Your account, your career details. Update your information any time.</div>}
      {modal && (view === 'login' || view === 'register') && <p className="auth-switch-prompt">{view === 'register' ? 'Already have an account?' : 'New to Jobnexa?'} <button type="button" onClick={() => changeView(view === 'register' ? 'login' : 'register')}>{view === 'register' ? 'Log in' : 'Create an account'}</button></p>}
    </div>
    {!modal && <div className="auth-bottom"><span>© {currentYear} Jobnexa AI</span><Link to="/">Back to home <ArrowRight size={13} /></Link></div>}
  </section>

  if (modal) {
    return <div className="auth-modal-layer">
      <button className="auth-modal-backdrop" type="button" onClick={close} aria-label="Close authentication dialog" />
      <section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-dialog-title">
        <span className="auth-dialog-title" id="auth-dialog-title">{view === 'register' ? 'Create your Jobnexa account' : view === 'forgot' || view === 'reset' ? 'Reset your password' : 'Log in to Jobnexa'}</span>
        {formContent}
      </section>
    </div>
  }

  function GoogleIcon() {
    return <svg className="google-icon" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#4285F4" d="M48 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h13.52c-.59 2.96-2.26 5.48-4.82 7.18l7.73 6C44.94 37.93 48 31.7 48 24.55Z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.14 1.45-4.88 2.3-8.18 2.3-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" />
      <path fill="#FBBC05" d="M10.54 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19a23.9 23.9 0 0 0 0 21.56l7.98-6.19Z" />
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" />
    </svg>
  }
  return <div className="auth-page">
    <section className="auth-story">
      <div className="auth-story-wash" />
      <Brand inverse />
      <div className="auth-story-content">
        <span className="hero-badge"><span className="hero-badge-dot" /> A CAREER WORKSPACE THAT MOVES WITH YOU</span>
        <h1>A clearer place<br />to plan what’s <span>next.</span></h1>
        <p>Bring your career details, current opportunities, and next steps into one focused workspace.</p>
        <div className="auth-proof">
          <AuthProofItem icon={FileText} title="Organize your experience" description="Resume, skills, and career profile" />
          <AuthProofItem icon={BriefcaseBusiness} title="Explore current opportunities" description="Remote listings with Jobicy source links" />
          <AuthProofItem icon={Target} title="Keep your next steps visible" description="Roadmap and activity in one workspace" />
        </div>
      </div>
      <span className="auth-story-footer">YOUR CAREER. YOUR NEXT OPPORTUNITY.</span>
    </section>
    {formContent}
  </div>
}

function AuthProofItem({ icon: Icon, title, description }) {
  return <div className="auth-proof-item">
    <span><Icon size={17} /></span>
    <div><b>{title}</b><small>{description}</small></div>
  </div>
}
