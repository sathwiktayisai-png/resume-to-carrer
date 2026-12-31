import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { routeTitles } from './constants/routeTitles'
import AppLayout from './components/AppLayout'
import { useAuth } from './contexts/useAuth'
import Landing from './pages/Landing'
import AuthPage from './pages/AuthPage'
import GoogleAuthCallback from './pages/GoogleAuthCallback'
import Dashboard from './pages/Dashboard'
import ResumeUpload from './pages/ResumeUpload'
import ResumeAnalysis from './pages/ResumeAnalysis'
import ProfilePage from './pages/ProfilePage'
import JobsPage from './pages/JobsPage'
import JobDetails from './pages/JobDetails'
import SkillsPage from './pages/SkillsPage'
import RoadmapPage from './pages/RoadmapPage'
import ActivityPage from './pages/ActivityPage'
import SettingsPage from './pages/SettingsPage'
import NotFound from './pages/NotFound'
import './App.css'

function RequireAuth({ children }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <div className="auth-loading" role="status">Connecting to your workspace…</div>
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  return children
}

function AppRoutes() {
  const location = useLocation()
  const backgroundLocation = location.state?.backgroundLocation
  const titlePath = location.pathname.startsWith('/jobs/') ? '/jobs' : location.pathname
  const [title, description] = routeTitles[titlePath] || []
  const page = (content) => <RequireAuth><AppLayout title={title} description={description}>{content}</AppLayout></RequireAuth>

  return <>
    <Routes location={backgroundLocation || location}>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route path="/reset-password" element={<AuthPage mode="reset" />} />
      <Route path="/auth/google/callback" element={<GoogleAuthCallback />} />
      <Route path="/dashboard" element={page(<Dashboard />)} />
      <Route path="/resume-upload" element={page(<ResumeUpload />)} />
      <Route path="/resume-analysis" element={page(<ResumeAnalysis />)} />
      <Route path="/profile" element={page(<ProfilePage />)} />
      <Route path="/jobs" element={page(<JobsPage />)} />
      <Route path="/jobs/:jobId" element={<RequireAuth><AppLayout title="Opportunity details" description="A closer look at where your experience could take you."><JobDetails /></AppLayout></RequireAuth>} />
      <Route path="/internships" element={page(<JobsPage internshipsOnly />)} />
      <Route path="/skills" element={page(<SkillsPage />)} />
      <Route path="/roadmap" element={page(<RoadmapPage />)} />
      <Route path="/activity" element={page(<ActivityPage />)} />
      <Route path="/saved" element={page(<JobsPage savedOnly />)} />
      <Route path="/settings" element={page(<SettingsPage />)} />
      <Route path="*" element={<NotFound />} />
    </Routes>
    {backgroundLocation && <Routes>
      <Route path="/login" element={<AuthPage mode="login" modal />} />
      <Route path="/register" element={<AuthPage mode="register" modal />} />
    </Routes>}
  </>
}

export default function App() {
  return <BrowserRouter><AppRoutes /></BrowserRouter>
}
