import { Link } from 'react-router-dom'
import { ArrowRight, Compass } from 'lucide-react'

export default function NotFound() {
  return <div className="not-found"><span className="empty-icon"><Compass size={23} /></span><h2>A little detour.</h2><p>There’s nothing here just yet, but your next opportunity isn’t far away.</p><Link className="button button-primary" to="/dashboard">Back to your workspace <ArrowRight size={14} /></Link></div>
}
