import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ArrowUpRight, Sparkles, TrendingUp } from 'lucide-react'
import { apiRequest } from '../lib/api'

const tabs = ['Highlights', 'Strengths', 'Opportunities']

export default function ResumeAnalysis() {
  const [activeTab, setActiveTab] = useState('Highlights')
  const [analysis, setAnalysis] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    let requestId = 0
    const loadAnalysis = () => {
      const currentRequestId = ++requestId
      setLoading(true)
      apiRequest('/me/resume/analysis')
        .then(({ analysis: result }) => {
          if (!active || requestId !== currentRequestId) return
          setAnalysis(result)
          setError('')
        })
        .catch((requestError) => {
          if (active && requestId === currentRequestId) setError(requestError.message)
        })
        .finally(() => {
          if (active && requestId === currentRequestId) setLoading(false)
        })
    }
    loadAnalysis()
    const interval = window.setInterval(loadAnalysis, 30000)
    window.addEventListener('focus', loadAnalysis)
    return () => {
      active = false
      window.clearInterval(interval)
      window.removeEventListener('focus', loadAnalysis)
    }
  }, [])

  const sections = useMemo(() => {
    const checks = analysis?.checks || []
    const toItem = (check) => ({
      title: check.title,
      copy: check.copy,
      tag: check.complete ? 'In your profile' : 'A helpful next step',
      tint: check.complete ? 'good' : 'warm',
    })
    const strengths = checks.filter((check) => check.complete).map(toItem)
    const opportunities = checks.filter((check) => !check.complete).map(toItem)
    return {
      Highlights: strengths.slice(0, 3),
      Strengths: strengths,
      Opportunities: opportunities,
    }
  }, [analysis])

  return <div className="content-stack">
    {error && <p className="form-error" role="alert">{error}</p>}
    {loading && !analysis ? <section className="empty-state panel"><h3>Loading your career profile…</h3><p>Connecting to your saved resume and profile.</p></section> : analysis && <>
      {!analysis.resume && <p className="auth-notice" role="status">There is no resume saved yet. This profile check can help you prepare while you add one.</p>}
      <section className="analysis-hero panel">
        <div className="analysis-score-block">
          <span className="eyebrow">PROFILE READINESS</span>
          <div className="analysis-score">{analysis.score}<span>/100</span></div>
          <span className="analysis-score-caption"><span className="trend-positive"><TrendingUp size={13} /> {analysis.checks.filter((check) => check.complete).length} checks</span> complete</span>
        </div>
        <div className="analysis-summary">
          <div className="analysis-summary-icon"><Sparkles size={18} /></div>
          <div>
            <h2>{analysis.resume ? 'Your resume is saved and ready.' : 'Build a stronger career snapshot.'}</h2>
            <p>This check uses your saved resume details and career profile. It does not read or score the contents of your document.</p>
            <span className="analysis-summary-foot"><span className="pulse-dot" /> LIVE PROFILE CHECK</span>
          </div>
        </div>
        <Link className="button button-secondary" to="/resume-upload"><ArrowLeft size={14} /> Manage resume</Link>
      </section>
      <div className="analysis-grid">
        <section className="panel analysis-details">
          <div className="panel-header">
            <div><h2>The things that stand out</h2><p>Practical checks based on information you have saved.</p></div>
            <div className="analysis-tabs">{tabs.map((tab) => <button key={tab} onClick={() => setActiveTab(tab)} className={activeTab === tab ? 'active' : ''}>{tab}</button>)}</div>
          </div>
          <div className="analysis-items">
            {sections[activeTab].length ? sections[activeTab].map((item) => <article className="analysis-item" key={item.title}>
              <span className={`analysis-item-icon analysis-${item.tint}`}><Sparkles size={14} /></span>
              <div><span className={`analysis-tag analysis-tag-${item.tint}`}>{item.tag}</span><h3>{item.title}</h3><p>{item.copy}</p></div>
              <ArrowUpRight size={16} className="analysis-item-arrow" />
            </article>) : <p className="activity-empty">{activeTab === 'Opportunities' ? 'Everything in this profile check is complete.' : 'Add career details to see personalized highlights here.'}</p>}
          </div>
        </section>
        <aside className="analysis-aside panel">
          <span className="eyebrow">AT A GLANCE</span>
          <h3>Your career story</h3>
          <div className="resume-stat"><span>Resume</span><b>{analysis.resume ? 'On file' : 'Not added'}</b></div>
          <div className="resume-stat"><span>Experience</span><b>{analysis.experience || 'Not added'}</b></div>
          <div className="resume-stat"><span>Core strengths</span><b>{analysis.skillsCount} <small>skills saved</small></b></div>
          <div className="resume-stat"><span>Career direction</span><b>{analysis.careerDirection || 'Not added'}</b></div>
          <Link className="button button-soft" to="/profile">Update your profile <ArrowRight size={14} /></Link>
        </aside>
      </div>
      <p className="activity-empty">Review source: {analysis.source}. Document-content analysis is not enabled.</p>
    </>}
  </div>
}
