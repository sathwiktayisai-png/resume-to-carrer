import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BriefcaseBusiness, Camera, Check, CheckCircle2, Link2, Mail, MapPin, Target, X } from 'lucide-react'
import { useApiState } from '../hooks/useApiState'
import { useAuth } from '../contexts/useAuth'
import Button from '../components/Button'

const defaultProfile = {
  name: '',
  title: '',
  location: '',
  bio: '',
  email: '',
  experience: '',
  interest: '',
  skills: '',
  portfolio: '',
  linkedin: '',
  photo: '',
}

const initialsFor = (name) => name.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()

export default function ProfilePage() {
  const [storedProfile, setProfile, { error: saveError, loading: profileLoading }] = useApiState('jobnexa-profile', defaultProfile)
  const { updateUserProfile } = useAuth()
  const profile = { ...defaultProfile, ...(storedProfile && typeof storedProfile === 'object' ? storedProfile : {}) }
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(profile)
  const [saved, setSaved] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const photoInput = useRef(null)
  const initials = initialsFor(profile.name || defaultProfile.name)
  const skills = (profile.skills || '').split(',').map((skill) => skill.trim()).filter(Boolean)

  const update = (key, value) => setDraft((current) => ({ ...current, [key]: value }))
  const save = async (event) => {
    event.preventDefault()
    try {
      await setProfile({ ...defaultProfile, ...draft })
      updateUserProfile({ ...defaultProfile, ...draft })
      setEditing(false)
      setPhotoError('')
      setSaved(true)
      setTimeout(() => setSaved(false), 2200)
    } catch {
      setSaved(false)
    }
  }
  const handlePhotoChange = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setPhotoError('Choose a JPG, PNG, or WebP image.')
      return
    }
    if (file.size > 1_500_000) {
      setPhotoError('Choose an image smaller than 1.5 MB.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        update('photo', reader.result)
        setPhotoError('')
      } else {
        setPhotoError('We couldn’t read that image. Please try another.')
      }
    }
    reader.onerror = () => setPhotoError('We couldn’t read that image. Please try another.')
    reader.readAsDataURL(file)
  }

  return <div className="content-stack profile-page">
    <section className="profile-overview panel">
      <div className="profile-cover">
        <span className="profile-cover-label">YOUR CAREER, YOUR STORY</span>
        <span className="profile-cover-orbit" aria-hidden="true" />
      </div>
      <div className="profile-overview-main">
        <div className="profile-avatar-wrap">
          <div className="profile-avatar" aria-label={`${profile.name} profile photo`}>
            {profile.photo ? <img src={profile.photo} alt="" /> : initials}
          </div>
          {editing && <button className="profile-photo-button" type="button" onClick={() => photoInput.current?.click()}><Camera size={15} />{profile.photo ? 'Change photo' : 'Add a photo'}</button>}
          <input ref={photoInput} className="profile-photo-input" type="file" accept="image/png,image/jpeg,image/webp" onChange={handlePhotoChange} aria-label="Choose a profile photo" />
          {editing && profile.photo && <button className="profile-photo-remove" type="button" onClick={() => update('photo', '')}><X size={14} />Remove photo</button>}
        </div>
        <div className="profile-overview-info">
          <h2>{profile.name || defaultProfile.name}</h2>
          <p><span>{profile.title || 'Add your current role'}</span><i /> <MapPin size={14} />{profile.location || 'Add your location'}</p>
        </div>
        <Button variant="secondary" onClick={() => {
          if (editing) {
            setDraft(profile)
            setPhotoError('')
          } else {
            setDraft(profile)
          }
          setEditing(!editing)
        }} disabled={profileLoading}>{editing ? 'Cancel editing' : 'Edit profile'}</Button>
      </div>
      {photoError && <p className="profile-photo-error" role="alert">{photoError}</p>}
    </section>

    <div className="profile-columns">
      <section className="panel profile-details">
        <div className="panel-header">
          <div><span className="eyebrow">ABOUT</span><h2>A little about you</h2><p>Share what you do and where you want to go next.</p></div>
          {saved && <span className="save-confirm"><CheckCircle2 size={15} /> Saved</span>}
        </div>
        <form onSubmit={save} className="profile-form">
          {editing ? <>
            <div className="profile-fields">
              <label>Name<input value={draft.name || ''} onChange={(event) => update('name', event.target.value)} /></label>
              <label>Current role<input value={draft.title || ''} onChange={(event) => update('title', event.target.value)} /></label>
              <label>Location<input value={draft.location || ''} onChange={(event) => update('location', event.target.value)} /></label>
              <label>Email<input type="email" value={draft.email || ''} disabled /></label>
              <label>Years of experience<input value={draft.experience || ''} onChange={(event) => update('experience', event.target.value)} placeholder="e.g. 4 years" /></label>
              <label>Role you’re curious about<input value={draft.interest || ''} onChange={(event) => update('interest', event.target.value)} /></label>
              <label className="field-full">A little about you<textarea rows="3" value={draft.bio || ''} onChange={(event) => update('bio', event.target.value)} /></label>
              <label className="field-full">Key skills <span className="profile-field-hint">Separate each skill with a comma.</span><input value={draft.skills || ''} onChange={(event) => update('skills', event.target.value)} placeholder="e.g. UX research, Figma, Prototyping" /></label>
              <label>Portfolio<input value={draft.portfolio || ''} onChange={(event) => update('portfolio', event.target.value)} placeholder="yourportfolio.com" /></label>
              <label>LinkedIn<input value={draft.linkedin || ''} onChange={(event) => update('linkedin', event.target.value)} placeholder="linkedin.com/in/you" /></label>
            </div>
            {saveError && <p className="form-error" role="alert">{saveError}</p>}
            <Button type="submit" disabled={profileLoading}>Save your changes <Check size={15} /></Button>
          </> : <>
            <p className="profile-bio">{profile.bio || 'Add a short introduction to tell people what you care about and how you work.'}</p>
            <div className="profile-detail-list">
              <span><Mail size={16} />{profile.email || 'Add your email'}</span>
              <span><BriefcaseBusiness size={16} />{profile.experience || 'Add your experience'} of experience</span>
              <span><Target size={16} />Interested in <strong>{profile.interest || 'Add a role of interest'}</strong></span>
              {profile.portfolio && <span><Link2 size={16} /><strong>Portfolio</strong>{profile.portfolio}</span>}
              {profile.linkedin && <span><Link2 size={16} /><strong>LinkedIn</strong>{profile.linkedin}</span>}
            </div>
          </>}
        </form>
      </section>

      <aside className="profile-side-column">
        <section className="panel profile-strength">
          <span className="eyebrow">PROFILE STRENGTH</span>
          <div className="profile-strength-heading"><h3>Your profile is coming together</h3><span>82%</span></div>
          <div className="strength-track" role="progressbar" aria-label="Profile completeness" aria-valuenow="82" aria-valuemin="0" aria-valuemax="100"><i /></div>
          <p>A few more details help us find opportunities that fit you.</p>
          <Link className="text-link" to="/resume-analysis">See your resume insights <ArrowRight size={14} /></Link>
        </section>
        <section className="panel profile-skills">
          <div className="profile-section-heading"><div><span className="eyebrow">WHAT YOU BRING</span><h3>Key skills</h3></div><span className="profile-skill-count">{skills.length}</span></div>
          {skills.length ? <div className="profile-skill-list">{skills.map((skill) => <span key={skill}>{skill}</span>)}</div> : <p className="profile-empty-skills">Add a few skills to highlight your strengths.</p>}
        </section>
      </aside>
    </div>
  </div>
}
