import { Link } from 'react-router-dom'
import { Sparkles } from 'lucide-react'

export default function Brand({ inverse = false }) {
  return <Link className={`brand ${inverse ? 'brand-inverse' : ''}`} to="/"><span className="brand-mark"><Sparkles size={16} strokeWidth={2.2} /></span><span>jobnexa<span className="brand-ai"> AI</span></span></Link>
}
