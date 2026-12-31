import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

export default function DashboardChart({ data }) {
  return <ResponsiveContainer width="100%" height="100%">
    <AreaChart data={data} margin={{ top: 8, right: 4, left: -20, bottom: 0 }}>
      <defs>
        <linearGradient id="viewsGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7057ed" stopOpacity={0.19} />
          <stop offset="95%" stopColor="#7057ed" stopOpacity={0} />
        </linearGradient>
        <linearGradient id="appsGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ad9cfb" stopOpacity={0.15} />
          <stop offset="95%" stopColor="#ad9cfb" stopOpacity={0} />
        </linearGradient>
      </defs>
      <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
      <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} dy={11} />
      <YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} ticks={[0, 25, 50, 75, 100]} />
      <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, fontSize: 12, color: 'var(--text)' }} />
      <Area type="monotone" dataKey="views" name="Profile views" stroke="#7057ed" strokeWidth={2.4} fill="url(#viewsGradient)" />
      <Area type="monotone" dataKey="applications" name="Applications" stroke="#a998f8" strokeWidth={2} fill="url(#appsGradient)" />
    </AreaChart>
  </ResponsiveContainer>
}
