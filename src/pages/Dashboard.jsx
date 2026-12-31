import { Suspense, lazy, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Bookmark, BriefcaseBusiness, GraduationCap, MoreHorizontal, ShieldCheck, Sparkles, Zap } from 'lucide-react'
import { useApiState } from '../hooks/useApiState'
import { apiRequest } from '../lib/api'
import { skillGaps } from '../data'
const DashboardChart = lazy(() => import('../DashboardChart.jsx'))

export default function Dashboard() {
  const navigate = useNavigate()
  const [range, setRange] = useState('7 days')
  const [metrics, setMetrics] = useState(null)
  const [metricsError, setMetricsError] = useState('')
  const [featuredJobs, setFeaturedJobs] = useState([])
  const [jobsNotice, setJobsNotice] = useState('')
  const [jobsLoading, setJobsLoading] = useState(true)
  const [jobsLastUpdated, setJobsLastUpdated] = useState('')
  const [savedIds, setSavedIds] = useApiState('jobnexa-saved-jobs', [])
  const circumference = 2 * Math.PI * 37
  const score = metrics?.resumeUploaded ? 100 : 0
  useEffect(() => {
    let active = true
    let requestId = 0
    const rangeDays = range === '30 days' ? 30 : range === '90 days' ? 90 : 7
    const loadMetrics = () => {
      const currentRequestId = ++requestId
      apiRequest(`/me/dashboard?range=${rangeDays}`)
      .then(({ metrics: responseMetrics }) => {
        if (active && requestId === currentRequestId) {
          setMetrics(responseMetrics)
          setMetricsError('')
        }
      })
      .catch((error) => { if (active && requestId === currentRequestId) setMetricsError(error.message) })
    }
    loadMetrics()
    const interval = window.setInterval(loadMetrics, 30000)
    window.addEventListener('focus', loadMetrics)
    return () => {
      active = false
      window.clearInterval(interval)
      window.removeEventListener('focus', loadMetrics)
    }
  }, [range])
  useEffect(() => {
    let active = true
    apiRequest('/jobs')
      .then(({ jobs: currentJobs, lastUpdated }) => {
        if (active) {
          setFeaturedJobs(currentJobs.slice(0, 3))
          setJobsLastUpdated(lastUpdated || '')
          setJobsNotice('')
        }
      })
      .catch((error) => {
        if (active) {
          setFeaturedJobs([])
          setJobsLastUpdated('')
          setJobsNotice(error.message)
        }
      })
      .finally(() => { if (active) setJobsLoading(false) })
    return () => { active = false }
  }, [])
  return <div className="dashboard-page">
    {metricsError && <p className="auth-notice" role="alert">{metricsError}</p>}
    <section className="metric-grid" aria-label="Career statistics">
      <article className="metric-card resume-metric"><div className="metric-header"><span>Resume on file</span><button className="dots-button" aria-label="Resume options"><MoreHorizontal size={18} /></button></div><div className="score-content"><div className="score-ring"><svg viewBox="0 0 96 96" aria-label={metrics?.resumeUploaded ? 'Resume uploaded' : 'No resume uploaded'}><circle cx="48" cy="48" r="37" className="ring-track" /><circle cx="48" cy="48" r="37" className="ring-fill" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - score / 100)} /></svg><span><strong>{metrics ? metrics.resumeUploaded ? 'Yes' : 'No' : '—'}</strong><small>private</small></span></div><div className="metric-detail"><span className="trend-positive"><ShieldCheck size={13} /> {metrics?.resumeUploaded ? 'Stored securely' : 'Not uploaded'}</span><p>{metrics?.resumeUploaded ? 'Your resume is ready' : 'Add a resume when ready'}</p><Link to="/resume-upload">{metrics?.resumeUploaded ? 'Manage resume' : 'Upload resume'} <ArrowRight size={12} /></Link></div></div></article>
      <MetricCard title="Skills in your toolkit" value={metrics?.skillsCount ?? '—'} suffix="skills" trend="Saved to your profile" icon={Zap} tint="violet" onClick={() => navigate('/skills')} />
      <MetricCard title="Saved opportunities" value={metrics?.savedJobsCount ?? '—'} suffix="roles" trend="Saved by you" icon={BriefcaseBusiness} tint="blue" onClick={() => navigate('/saved')} />
      <MetricCard title="Applications tracked" value={metrics?.applicationsCount ?? '—'} suffix="roles" trend="In your account" icon={GraduationCap} tint="peach" onClick={() => navigate('/jobs')} />
    </section>
    <section className="dashboard-grid">
      <article className="panel analytics-panel"><div className="panel-header"><div><h2>Your career activity</h2><p>Updates recorded in your Jobnexa account</p></div><select className="select-compact" aria-label="Select chart range" value={range} onChange={(event) => setRange(event.target.value)}><option>7 days</option><option>30 days</option><option>90 days</option></select></div><div className="chart-legend"><span><i className="legend-indigo" /> Career updates</span><span><i className="legend-lavender" /> Application updates</span></div><div className="analytics-chart"><Suspense fallback={<div className="chart-loading" aria-label="Loading chart" />}><DashboardChart data={metrics?.careerActivity || []} /></Suspense></div></article>
      <article className="panel skill-panel"><div className="panel-header"><div><h2>Skills to grow</h2><p>Small steps, meaningful progress.</p></div><Link className="text-link" to="/skills">View all <ArrowRight size={13} /></Link></div><div className="skill-list">{skillGaps.slice(0, 3).map((skill) => <div className="skill-row" key={skill.name}><div className="skill-row-top"><span className="skill-dot" style={{ background: skill.color }} /><strong>{skill.name}</strong><span className={`demand-pill demand-${skill.demand.toLowerCase()}`}>{skill.demand} demand</span></div><div className="skill-progress-track"><span style={{ width: `${skill.progress}%`, background: skill.color }} /></div><small>{skill.progress}% match strength</small></div>)}</div><Link className="skill-bottom-link" to="/roadmap"><span className="mini-sparkle"><Sparkles size={14} /></span>Build your personalized skill plan <ArrowRight size={13} /></Link></article>
    </section>
    <section className="dashboard-grid bottom-grid"><article className="panel recommendations-panel"><div className="panel-header"><div><span className="eyebrow">LIVE LISTINGS · JOBICY</span><h2>Fresh opportunities</h2></div><Link className="text-link" to="/jobs">Explore all <ArrowRight size={13} /></Link></div>{jobsNotice ? <p className="auth-notice" role="alert">{jobsNotice}</p> : <p className="auth-notice" role="status">Live remote jobs from <a href="https://jobicy.com/jobs-rss-feed" target="_blank" rel="noopener noreferrer">Jobicy</a>. Feed refreshes hourly; new posts may be delayed by up to 3 hours.{jobsLastUpdated && ` Latest source posting: ${new Date(jobsLastUpdated).toLocaleString()}.`}</p>}<div className="recommendation-list">{featuredJobs.length ? featuredJobs.map((job) => <JobRow key={job.id} job={job} saved={savedIds.includes(job.id)} toggleSaved={() => setSavedIds(savedIds.includes(job.id) ? savedIds.filter((id) => id !== job.id) : [...savedIds, job.id])} />) : <p className="activity-empty">{jobsLoading ? 'Loading current listings…' : jobsNotice ? 'Live listings are temporarily unavailable.' : 'No current listings match your profile.'}</p>}</div></article></section>
  </div>
}

function MetricCard({ title, value, suffix, trend, icon: Icon, tint, onClick }) {
  return <button className="metric-card metric-button" onClick={onClick}><div className="metric-header"><span>{title}</span><span className={`metric-icon metric-icon-${tint}`}><Icon size={16} /></span></div><div className="metric-value">{value}<small>{suffix}</small></div><div className="metric-trend"><span className="trend-positive"><ArrowUpRight size={13} />{trend.split(' ')[0]}</span><span>{trend.slice(trend.indexOf(' ') + 1)}</span></div></button>
}

function JobRow({ job, saved, toggleSaved }) {
  const navigate = useNavigate()
  return <div className="job-row"><button className="company-logo" style={{ '--logo-color': job.color }} onClick={() => navigate(`/jobs/${job.id}`)} aria-label={`View ${job.company}`}>{job.logo}</button><button className="job-row-main" onClick={() => navigate(`/jobs/${job.id}`)}><strong>{job.title}</strong><span>{job.company} <i /> {job.location}</span></button>{job.match === null ? <span className="match-pill">Add skills for match</span> : <span className="match-pill"><Sparkles size={11} /> {job.match}%</span>}<button className={`icon-button save-button ${saved ? 'is-saved' : ''}`} onClick={toggleSaved} aria-label={saved ? 'Remove saved job' : 'Save job'}><Bookmark size={16} fill={saved ? 'currentColor' : 'none'} /></button></div>
}
