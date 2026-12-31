import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ArrowUpRight, Bookmark, CheckCircle2, Sparkles } from 'lucide-react'
import { useApiState } from '../hooks/useApiState'
import { apiRequest } from '../lib/api'
import Button from '../components/Button'

export default function JobDetails() {
  const { jobId } = useParams()
  const navigate = useNavigate()
  const [liveJob, setLiveJob] = useState(null)
  const [loadedJobId, setLoadedJobId] = useState('')
  const [providerFailure, setProviderFailure] = useState(null)
  const [savedIds, setSavedIds, { error: savedError }] = useApiState('jobnexa-saved-jobs', [])
  const [applied, setApplied, { error: applicationError }] = useApiState('jobnexa-applied-jobs', [])
  const validListingId = /^\d+$/.test(jobId || '')
  const job = liveJob?.id === jobId ? liveJob : null
  const loading = validListingId && loadedJobId !== jobId
  const visibleProviderError = validListingId
    ? providerFailure?.jobId === jobId ? providerFailure.message : ''
    : 'This is not a valid live job listing ID.'

  useEffect(() => {
    let active = true
    if (!/^\d+$/.test(jobId || '')) return () => { active = false }
    apiRequest(`/jobs/${encodeURIComponent(jobId)}`)
      .then(({ job: result }) => { if (active) setLiveJob(result) })
      .catch((error) => { if (active) setProviderFailure({ jobId, message: error.message }) })
      .finally(() => { if (active) setLoadedJobId(jobId) })
    return () => { active = false }
  }, [jobId])

  if (!job) return <div className="empty-state panel"><h3>{loading ? 'Loading live listing…' : 'We couldn’t find that live listing.'}</h3>{visibleProviderError && <p className="auth-notice" role="alert">{visibleProviderError}</p>}<p>Only current listings from Jobicy are shown; listings may leave the feed when they expire.</p><Link className="text-link" to="/jobs">Back to live jobs <ArrowRight size={14} /></Link></div>
  const saved = savedIds.includes(job.id)
  const alreadyApplied = applied.includes(job.id)

  const toggleSaved = () => {
    setSavedIds(saved ? savedIds.filter((id) => id !== job.id) : [...savedIds, job.id])
  }
  const markInterest = () => {
    if (!alreadyApplied) {
      setApplied([...applied, job.id])
      if (job.url) window.open(job.url, '_blank', 'noopener,noreferrer')
    }
  }

  return <div className="content-stack">
    {(savedError || applicationError) && <p className="form-error" role="alert">{savedError || applicationError}</p>}
    <button className="back-link" onClick={() => navigate(-1)}><ArrowLeft size={14} /> Back to opportunities</button>
    <div className="job-detail-layout">
      <article className="job-detail-main panel">
        <div className="detail-company-row"><span className="company-logo company-logo-large" style={{ '--logo-color': job.color }}>{job.logo}</span>{job.match === null ? <span className="match-pill">Add skills for a match</span> : <span className="match-pill"><Sparkles size={12} /> A {job.match}% profile match</span>}</div>
        <h2>{job.title}</h2><span className="detail-company-name">{job.company} <i /> {job.location}</span>
        <div className="detail-tags"><span>{job.level}</span><span>{job.type}</span><span>{job.salary}</span></div>
        <div className="detail-content"><h3>A little about this role</h3><p>{job.fullDescription || job.description || 'The source did not provide a description.'}</p><h3>Skills in your profile</h3>{job.skills?.length ? <ul>{job.skills.map((skill) => <li key={skill}><CheckCircle2 size={15} />{skill}</li>)}</ul> : <p>No matching profile skills were provided for this listing.</p>}<div className="detail-highlight"><Sparkles size={16} /><span><b>About the match</b><br />Match strength is estimated from your saved skills and the listing text.</span></div></div>
      </article>
      <aside className="job-detail-aside panel">
        <h3>Does this feel like you?</h3><p>{job.match === null ? 'Add skills to your profile to see an estimated match.' : <>You’re a <b>{job.match}% match</b> based on the skills associated with your profile.</>}</p>
        {job.match !== null && <div className="match-breakdown"><span>Skills overlap <b>{job.match >= 85 ? 'Strong' : job.match >= 50 ? 'Promising' : 'Limited'}</b></span><div className="match-track"><i style={{ width: `${job.match}%` }} /></div><span>Profile alignment <b>Estimated</b></span><div className="match-track"><i style={{ width: `${job.match}%` }} /></div></div>}
        <Button className="apply-button" onClick={markInterest} disabled={alreadyApplied}>{alreadyApplied ? <><CheckCircle2 size={15} /> Interest saved</> : <>View Jobicy listing <ArrowUpRight size={15} /></>}</Button>
        <button className={`button button-secondary detail-save ${saved ? 'is-saved' : ''}`} onClick={toggleSaved}><Bookmark size={15} fill={saved ? 'currentColor' : 'none'} />{saved ? 'Saved for later' : 'Save for later'}</button>
        <p className="demo-footnote">Source: <a href={job.url} target="_blank" rel="noopener noreferrer">Jobicy listing</a>. Application details are on the source page.</p>
      </aside>
    </div>
  </div>
}
