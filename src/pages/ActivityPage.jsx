import { useEffect, useMemo, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import ActivityRow from '../components/ActivityRow'
import { apiRequest } from '../lib/api'

const filters = ['Everything', 'Opportunities', 'Your profile', 'Skills', 'Resume', 'Career plan']

export default function ActivityPage() {
  const [filter, setFilter] = useState('Everything')
  const [items, setItems] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    let requestId = 0
    const loadActivity = () => {
      const currentRequestId = ++requestId
      apiRequest('/me/activity')
        .then(({ items: activity }) => { if (active && requestId === currentRequestId) setItems(activity) })
        .catch((requestError) => { if (active && requestId === currentRequestId) setError(requestError.message) })
        .finally(() => { if (active && requestId === currentRequestId) setLoading(false) })
    }
    loadActivity()
    const interval = window.setInterval(loadActivity, 30000)
    window.addEventListener('focus', loadActivity)
    return () => {
      active = false
      window.clearInterval(interval)
      window.removeEventListener('focus', loadActivity)
    }
  }, [])

  const filtered = useMemo(() => filter === 'Everything' ? items : items.filter((item) => item.type === filter), [filter, items])

  return <div className="content-stack">
    <section className="panel activity-history">
      <div className="panel-header"><div><h2>Your recent career activity</h2><p>Updates to your profile, resume, skills, and opportunities.</p></div><div className="analysis-tabs activity-tabs">{filters.map((tab) => <button key={tab} onClick={() => setFilter(tab)} className={filter === tab ? 'active' : ''}>{tab}</button>)}</div></div>
      {error && <p className="auth-notice" role="alert">{error}</p>}
      {loading ? <p className="activity-empty">Loading your activity…</p> : filtered.length ? <div className="full-activity-list">{filtered.map((item) => <ActivityRow key={item.id} item={item} />)}</div> : <p className="activity-empty">Your updates will appear here as you use your workspace.</p>}
    </section>
    <div className="privacy-note"><ShieldCheck size={15} /><span><b>Your career information stays yours.</b><br />Only updates from your account are shown here.</span></div>
  </div>
}
