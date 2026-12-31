import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Bell, Bookmark, BriefcaseBusiness, ChevronRight, CircleHelp, Compass, FileText, GraduationCap, LayoutDashboard, LogOut, Menu, Moon, MoreHorizontal, Search, Settings, Sun, Target, UserRound, X } from 'lucide-react'
import { useStoredState } from '../hooks/useStoredState'
import { useApiState } from '../hooks/useApiState'
import { useAuth } from '../contexts/useAuth'
import Brand from './Brand'
import PageTitle from './PageTitle'

const sideGroups = [
  { title: 'Workspace', links: [
    { label: 'Overview', path: '/dashboard', icon: LayoutDashboard },
    { label: 'Resume', path: '/resume-upload', icon: FileText },
  { label: 'Job matches', path: '/jobs', icon: BriefcaseBusiness },
    { label: 'Internships', path: '/internships', icon: GraduationCap },
    { label: 'Career roadmap', path: '/roadmap', icon: Compass },
  ] },
  { title: 'Insights', links: [
    { label: 'Skill analysis', path: '/skills', icon: Target },
    { label: 'Saved jobs', path: '/saved', icon: Bookmark },
  ] },
]
const currentYear = new Date().getFullYear()

export default function AppLayout({ children, title, description }) {
  const { pathname } = useLocation()
  const [theme, setTheme] = useStoredState('jobnexa-theme', 'light')
  const [mobileOpen, setMobileOpen] = useState(false)
  const [noticeOpen, setNoticeOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [signOutError, setSignOutError] = useState('')
  const [query, setQuery] = useState('')
  const navigate = useNavigate()
  const { user, signOut } = useAuth()
  const inputRef = useRef(null)
  const profileMenuRef = useRef(null)
  const [profile] = useApiState('jobnexa-profile', { name: '', title: '', photo: '' })
  const profileName = user?.name || profile.name || user?.email || 'Your profile'
  const profileInitials = profileName.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()
  const isExactActive = (path) => pathname === path || (path === '/jobs' && pathname.startsWith('/jobs/'))

  useEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  useEffect(() => {
    const onKey = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        inputRef.current?.focus()
      }
      if (event.key === 'Escape') {
        setMobileOpen(false)
        setProfileMenuOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!profileMenuOpen) return undefined
    const closeOnOutsideClick = (event) => {
      if (!profileMenuRef.current?.contains(event.target)) setProfileMenuOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick)
  }, [profileMenuOpen])

  const submitSearch = (event) => {
    event.preventDefault()
    navigate(`/jobs?q=${encodeURIComponent(query)}`)
  }

  return <div className={`app-shell ${mobileOpen ? 'mobile-open' : ''}`}>
    {mobileOpen && <button className="mobile-backdrop" onClick={() => setMobileOpen(false)} aria-label="Close navigation" />}
    <aside className="sidebar">
      <div className="sidebar-top"><Brand /><button className="icon-button mobile-close" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X size={18} /></button></div>
      <nav className="sidebar-nav" aria-label="Main navigation">
        {sideGroups.map((group) => <div className="nav-group" key={group.title}><span className="nav-label">{group.title}</span>{group.links.map(({ label, path, icon: Icon, count }) => <Link key={path} to={path} className={`nav-link ${isExactActive(path) ? 'nav-active' : ''}`} onClick={() => setMobileOpen(false)}><Icon size={17} strokeWidth={1.8} /><span>{label}</span>{count && <span className="nav-count">{count}</span>}</Link>)}</div>)}
      </nav>
      <div className="sidebar-bottom">
        <Link className={`nav-link ${pathname === '/settings' ? 'nav-active' : ''}`} to="/settings"><Settings size={17} /><span>Settings</span></Link>
        <div className="sidebar-profile-wrap" ref={profileMenuRef}>
          <button className="sidebar-profile" aria-expanded={profileMenuOpen} aria-controls="sidebar-profile-menu" onClick={() => setProfileMenuOpen((open) => !open)}>
            <span className="avatar">{profile.photo ? <img src={profile.photo} alt="" /> : profileInitials}</span>
            <span className="profile-summary"><strong>{profileName}</strong><small>{user?.email || profile.title || 'Jobnexa member'}</small></span>
            <MoreHorizontal size={19} />
          </button>
          {profileMenuOpen && <div className="sidebar-profile-menu" id="sidebar-profile-menu" role="menu">
            <Link to="/profile" role="menuitem" onClick={() => setProfileMenuOpen(false)}><UserRound size={16} /> View profile</Link>
            <button role="menuitem" onClick={async () => {
              setSignOutError('')
              try {
                await signOut()
                setProfileMenuOpen(false)
                setMobileOpen(false)
                navigate('/login', { replace: true })
              } catch (error) {
                setSignOutError(error.message)
              }
            }}><LogOut size={16} /> Sign out</button>
            {signOutError && <p className="form-error" role="alert">{signOutError}</p>}
          </div>}
        </div>
      </div>
    </aside>
    <div className="main-column">
      <header className="topbar"><div className="topbar-left"><button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMobileOpen(true)}><Menu size={19} /></button><div className="breadcrumbs"><span>Workspace</span><ChevronRight size={13} /><strong>{title ?? 'Workspace'}</strong></div></div><div className="topbar-actions"><form className="global-search" onSubmit={submitSearch}><Search size={15} /><input ref={inputRef} aria-label="Search jobs" placeholder="Search opportunities..." value={query} onChange={(event) => setQuery(event.target.value)} /><kbd>⌘ K</kbd></form><button className="icon-button theme-toggle" aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}</button><div className="notice-wrap"><button className="icon-button notice-button" aria-label="Notifications" onClick={() => setNoticeOpen(!noticeOpen)}><Bell size={17} /><span className="notification-dot" /></button>{noticeOpen && <div className="notice-popover"><strong>You’re all caught up</strong><span>Your next career update will show up here.</span></div>}</div></div></header>
      <main className="main-content"><PageTitle title={title} description={description} />{children}</main>
      <footer className="app-footer"><span>© {currentYear} Jobnexa AI</span><span>Career tools for your next step</span><Link to="/settings"><CircleHelp size={13} /> Help & support</Link></footer>
    </div>
  </div>
}
