import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Bell, Check, CheckCircle2, LockKeyhole, MapPin, Moon, ShieldCheck, Sun, UserRound } from 'lucide-react'
import { useStoredState } from '../hooks/useStoredState'
import { useApiState } from '../hooks/useApiState'
import Button from '../components/Button'

const defaultPreferences = { opportunities: true, weeklyDigest: false, productNotes: true, profileVisibility: 'Just me' }
const defaultProfile = { name: 'Add your name', title: 'Add a current role', location: 'Add a location', interest: 'Add a role of interest', photo: '' }

export default function SettingsPage() {
  const [preferences, setPreferences, { error: saveError }] = useApiState('jobnexa-preferences', defaultPreferences)
  const [draft, setDraft] = useState(null)
  const [profile] = useApiState('jobnexa-profile', defaultProfile)
  const [theme, setTheme] = useStoredState('jobnexa-theme', 'light')
  const [saved, setSaved] = useState(false)
  const currentDraft = draft || preferences
  const hasChanges = Object.keys(preferences).some((key) => currentDraft[key] !== preferences[key])
  const update = (key, value) => { setDraft((current) => ({ ...(current || preferences), [key]: value })); setSaved(false) }
  const toggle = (key) => update(key, !currentDraft[key])
  const save = async () => {
    try {
      await setPreferences(currentDraft)
      setDraft(null)
      setSaved(true)
      setTimeout(() => setSaved(false), 2200)
    } catch {
      setSaved(false)
    }
  }
  const initials = profile.name ? profile.name.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase() : 'J'

  return <div className="content-stack settings-content">
    <section className="panel settings-section settings-notifications">
      <div className="settings-section-head"><span className="settings-section-icon"><Bell size={18} /></span><div><h2>A gentle nudge, now and then</h2><p>Choose the career updates that find their way to you.</p></div></div>
      <SettingToggle label="Fresh opportunities" description="Hear when something promising comes along." enabled={currentDraft.opportunities} onClick={() => toggle('opportunities')} />
      <SettingToggle label="Your weekly career note" description="A thoughtful round-up, once a week." enabled={currentDraft.weeklyDigest} onClick={() => toggle('weeklyDigest')} />
      <SettingToggle label="Little product updates" description="The occasional note on what’s new at Jobnexa." enabled={currentDraft.productNotes} onClick={() => toggle('productNotes')} />
    </section>

    <section className="panel settings-section settings-appearance">
      <div className="settings-section-head"><span className="settings-section-icon"><Sun size={18} /></span><div><h2>Make yourself at home</h2><p>A workspace that feels a little more like yours.</p></div></div>
      <div className="settings-row"><div><strong>Your preferred light</strong><small>Choose the look that feels right.</small></div><div className="theme-choices" role="group" aria-label="Color theme"><button className={theme === 'light' ? 'selected' : ''} aria-pressed={theme === 'light'} onClick={() => setTheme('light')}><Sun size={16} /> Light</button><button className={theme === 'dark' ? 'selected' : ''} aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}><Moon size={16} /> Dark</button></div></div>
    </section>

    <section className="panel settings-section settings-privacy">
      <div className="settings-section-head"><span className="settings-section-icon"><ShieldCheck size={18} /></span><div><h2>Your story is yours</h2><p>Choose who can discover your profile.</p></div></div>
      <div className="settings-row"><div><strong>Profile visibility</strong><small>Control who can see your profile.</small></div><select className="visibility-select" aria-label="Profile visibility" value={currentDraft.profileVisibility} onChange={(event) => update('profileVisibility', event.target.value)}><option>Just me</option><option>Recruiters</option><option>Public</option></select></div>
      <div className="privacy-promise"><LockKeyhole size={17} /><span><b>You’re in control.</b><br />Your profile is shown only to the audience you choose. You can change this any time.</span></div>
    </section>

    <section className="panel settings-section settings-profile">
      <div className="settings-section-head"><span className="settings-section-icon"><UserRound size={18} /></span><div><h2>Your profile</h2><p>Keep your career details up to date.</p></div></div>
      <div className="settings-profile-card"><div className="settings-profile-avatar">{profile.photo ? <img src={profile.photo} alt="" /> : initials}</div><div className="settings-profile-info"><strong>{profile.name || defaultProfile.name}</strong><span>{profile.title || defaultProfile.title}</span><small><MapPin size={13} />{profile.location || defaultProfile.location}</small></div></div>
      <div className="settings-interest"><span>Interested in</span><strong>{profile.interest || defaultProfile.interest}</strong></div>
      <Link className="settings-profile-link" to="/profile">Review your profile <ArrowRight size={15} /></Link>
    </section>

    <div className="settings-save-row">
      <span className={saved ? 'save-confirm' : hasChanges ? 'settings-unsaved' : ''}>{saveError ? <span className="form-error" role="alert">{saveError}</span> : saved ? <><CheckCircle2 size={15} /> Preferences saved</> : hasChanges ? 'You have unsaved preference changes.' : 'Your preferences are up to date.'}</span>
      <Button variant="primary" disabled={!hasChanges} onClick={save}>Save preferences <Check size={15} /></Button>
    </div>
  </div>
}

function SettingToggle({ label, description, enabled, onClick }) {
  return <div className="setting-toggle-row"><div><strong>{label}</strong><small>{description}</small></div><button className={`toggle-switch ${enabled ? 'on' : ''}`} role="switch" aria-checked={enabled} aria-label={label} onClick={onClick}><span /></button></div>
}
