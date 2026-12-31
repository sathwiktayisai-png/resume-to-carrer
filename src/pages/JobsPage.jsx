import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, Bookmark, ChevronDown, Filter, Search, Sparkles, X } from 'lucide-react'
import { useApiState } from '../hooks/useApiState'
import { apiRequest } from '../lib/api'
import Button from '../components/Button'

export default function JobsPage({ internshipsOnly = false, savedOnly = false }) {
  const [params, setParams] = useSearchParams()
  const [savedIds, setSavedIds, { error: savedError, loading: savedLoading }] = useApiState('jobnexa-saved-jobs', [])
  const localQuery = params.get('q') || ''
  const [level, setLevel] = useState('Any level')
  const [sort, setSort] = useState('Best match')
  const [listings, setListings] = useState([])
  const [loadedKey, setLoadedKey] = useState('')
  const [providerMessage, setProviderMessage] = useState('')
  const [lastUpdated, setLastUpdated] = useState('')
  const requestSavedIds = savedOnly ? JSON.stringify(savedIds) : '[]'
  const requestKey = JSON.stringify({ savedOnly, internshipsOnly, localQuery, sort, savedIds: requestSavedIds })
  const loading = loadedKey !== requestKey

  useEffect(() => {
    let active = true
    const savedJobIds = JSON.parse(requestSavedIds)
    if (savedOnly && savedLoading) return () => { active = false }

    const loadListings = async () => {
      if (savedOnly) {
        const found = await Promise.allSettled(savedJobIds.map(async (id) => {
          const { job } = await apiRequest(`/jobs/${encodeURIComponent(id)}`)
          return job
        }))
        const resolved = found.filter((result) => result.status === 'fulfilled').map((result) => result.value)
        const failures = found.filter((result) => result.status === 'rejected')
        if (active) {
          setListings(resolved)
          setLastUpdated('')
          if (failures.length) setProviderMessage('Some saved Jobicy listings are no longer available in the current feed.')
          else setProviderMessage('')
        }
        return
      }

      const query = new URLSearchParams()
      if (localQuery) query.set('q', localQuery)
      if (internshipsOnly) query.set('internships', 'true')
      if (sort === 'Most recent') query.set('sort', 'recent')
      const { jobs: liveJobs, lastUpdated: sourceLastUpdated } = await apiRequest(`/jobs?${query}`)
      if (active) {
        setListings(liveJobs)
        setLastUpdated(sourceLastUpdated)
        setProviderMessage('')
      }
    }

    loadListings().catch((error) => {
      if (!active) return
      setListings([])
      setLastUpdated('')
      setProviderMessage(error.message)
    }).finally(() => {
      if (active) setLoadedKey(requestKey)
    })
    return () => { active = false }
  }, [internshipsOnly, localQuery, requestKey, requestSavedIds, savedLoading, savedOnly, sort])

  const filtered = useMemo(() => {
    const query = localQuery.toLowerCase()
    const selected = listings.filter((job) => (!query || `${job.title} ${job.company} ${job.location} ${job.description} ${job.fullDescription} ${job.skills?.join(' ')}`.toLowerCase().includes(query)) && (level === 'Any level' || job.level === level))
    if (sort === 'Most recent') return savedOnly ? [...selected].reverse() : selected
    return [...selected].sort((a, b) => b.match - a.match)
  }, [level, listings, localQuery, savedOnly, sort])

  return <div className="content-stack">
    {(providerMessage || savedError) && <p className="auth-notice" role="alert">{providerMessage || savedError}</p>}
    {!savedOnly && !providerMessage && <p className="auth-notice" role="status">
      Live remote jobs from <a href="https://jobicy.com/jobs-rss-feed" target="_blank" rel="noopener noreferrer">Jobicy</a>.
      The feed refreshes hourly and new posts may be delayed by up to 3 hours.
      {lastUpdated && ` Latest source posting: ${new Date(lastUpdated).toLocaleString()}.`}
    </p>}
    <div className="jobs-controls"><label className="jobs-search"><Search size={16} /><input aria-label="Filter opportunities" placeholder="Try a role, company, or skill..." value={localQuery} onChange={(event) => setParams(event.target.value ? { q: event.target.value } : {}, { replace: true })} />{localQuery && <button className="clear-search" onClick={() => setParams({}, { replace: true })} aria-label="Clear search"><X size={14} /></button>}</label><div className="job-filters"><label className="filter-select"><Filter size={14} /><select aria-label="Filter by experience level" value={level} onChange={(event) => setLevel(event.target.value)}><option>Any level</option><option>Entry level</option><option>Mid level</option><option>Senior level</option><option>Internship</option></select><ChevronDown size={13} /></label><label className="filter-select"><select aria-label="Sort opportunities" value={sort} onChange={(event) => setSort(event.target.value)}><option>Best match</option><option>Most recent</option></select><ChevronDown size={13} /></label></div></div>
    <div className="results-caption"><span><b>{filtered.length}</b> {providerMessage ? 'available listings' : savedOnly ? 'saved opportunities' : internshipsOnly ? 'internships in the live feed' : 'live opportunities'}</span><span><Sparkles size={13} /> {providerMessage ? 'Jobicy feed unavailable' : savedOnly ? 'Saved Jobicy listings' : 'Source: Jobicy'}</span></div>
    {loading && !filtered.length ? <div className="empty-state panel"><h3>Finding opportunities…</h3><p>Connecting to Jobicy’s current feed.</p></div> : filtered.length ? <div className="jobs-grid">{filtered.map((job) => <JobCard key={job.id} job={job} saved={savedIds.includes(job.id)} toggleSaved={() => setSavedIds(savedIds.includes(job.id) ? savedIds.filter((id) => id !== job.id) : [...savedIds, job.id])} internship={internshipsOnly} />)}</div> : <div className="empty-state panel"><span className="empty-icon"><Search size={21} /></span><h3>{savedOnly ? 'No saved live listings.' : 'No current listings match.'}</h3><p>{savedOnly ? 'Saved listings remain available only while they are present in Jobicy’s current feed.' : 'Try another role or skill. Only listings from the live feed are shown.'}</p>{!savedOnly && <Button variant="secondary" onClick={() => { setLevel('Any level'); setParams({}, { replace: true }) }}>Clear your filters</Button>}</div>}
  </div>
}

function JobCard({ job, saved, toggleSaved, internship }) {
  const navigate = useNavigate()
  return <article className="job-card panel"><div className="job-card-top"><button className="company-logo company-logo-large" style={{ '--logo-color': job.color }} onClick={() => navigate(`/jobs/${job.id}`)} aria-label={`View ${job.company}`}>{job.logo}</button><button className={`icon-button job-save ${saved ? 'is-saved' : ''}`} onClick={toggleSaved} aria-label={saved ? 'Remove saved opportunity' : 'Save opportunity'}><Bookmark size={17} fill={saved ? 'currentColor' : 'none'} /></button></div><div className="job-card-title"><h3>{job.title}</h3><span>{job.company} <i /> {job.location}</span></div><div className="job-card-tags"><span>{job.level}</span><span>{job.type}</span><span>{job.salary}</span></div><p className="job-card-copy">{job.description}</p><div className="job-card-skills">{job.skills?.slice(0, 3).map((skill) => <span key={skill}>{skill}</span>)}{job.skills?.length > 3 && <span>+{job.skills.length - 3}</span>}</div><div className="job-card-footer">{job.match === null ? <span className="match-pill">Add skills for a match</span> : <span className="match-pill"><Sparkles size={11} /> {job.match}% match</span>}<a className="text-link" href={job.url} target="_blank" rel="noopener noreferrer">Source: Jobicy <ArrowRight size={13} /></a><Button variant="secondary" onClick={() => navigate(`/jobs/${job.id}`)}>{internship ? 'Take a look' : 'Explore role'} <ArrowRight size={14} /></Button></div></article>
}
