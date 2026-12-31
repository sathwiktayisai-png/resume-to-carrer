import { BriefcaseBusiness, FileText, Target, UserRound } from 'lucide-react'

const activityIcons = {
  Opportunities: BriefcaseBusiness,
  Resume: FileText,
  Skills: Target,
  'Your profile': UserRound,
  'Career plan': Target,
}

export default function ActivityRow({ item }) {
  const Icon = item.icon || activityIcons[item.type] || BriefcaseBusiness
  const tint = item.tint || (item.type === 'Skills' ? 'green' : item.type === 'Resume' ? 'violet' : 'blue')
  return <div className="activity-row"><span className={`activity-icon activity-icon-${tint}`}><Icon size={14} /></span><div><p>{item.text}</p><small>{item.time}</small></div></div>
}
