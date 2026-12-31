import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { apiRequest } from '../lib/api'

export default function GoogleAuthCallback() {
  const [searchParams] = useSearchParams()

  useEffect(() => {
    let active = true
    const error = searchParams.get('error')

    const finishSignIn = async () => {
      let result = { type: 'jobnexa:google-auth', success: false, error: error || 'google_failed' }
      if (!error && searchParams.get('success') === '1') {
        try {
          await apiRequest('/auth/me')
          result = {
            type: 'jobnexa:google-auth',
            success: true,
            welcomeEmailSent: searchParams.get('welcome_email') !== '0',
          }
        } catch {
          result.error = 'google_failed'
        }
      }
      if (!active) return
      if (typeof BroadcastChannel !== 'undefined') {
        const channel = new BroadcastChannel('jobnexa-google-auth')
        channel.postMessage(result)
        channel.close()
      }
      window.opener?.postMessage(result, window.location.origin)
      window.close()
    }

    finishSignIn()
    return () => { active = false }
  }, [searchParams])

  return <main className="auth-loading" role="status">Finishing Google sign-in…</main>
}
