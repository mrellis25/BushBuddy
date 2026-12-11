import { Link } from 'react-router-dom'
import { Radio, Users, MapPin, Megaphone } from 'lucide-react'
import { useWatch } from '@/lib/hooks'
import { buildStats } from '@/lib/stats'
import { Bars, Stat, timeAgo } from '@/components/ui'

export default function Dashboard({ user, settings }) {
  const users = useWatch('users')
  const checkIns = useWatch('checkIns')
  const s = buildStats(users, checkIns)
  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-2xl border border-line bg-[linear-gradient(120deg,color-mix(in_srgb,var(--accent)_30%,var(--panel)),var(--panel)_70%)] p-8">
        <img src="/logo.png" alt="" className="pointer-events-none absolute -right-10 -top-10 hidden size-72 rounded-full opacity-30 md:block" />
        <p className="relative text-sm text-highlight">Welcome back</p>
        <h1 className="relative text-4xl font-semibold">{user.displayName}</h1>
        <p className="relative mt-2 max-w-md text-sm text-muted">See who is on the server, find your pack and plan the next hunt.</p>
        {settings.modules.checkins && <Link to="/check-ins" className="btn relative mt-5">Check in your dino</Link>}
      </section>
      {settings.announcement && <div className="card flex gap-3 border-accent"><Megaphone className="shrink-0 text-highlight" />{settings.announcement}</div>}
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="On the server now" value={s.live} icon={Radio} />
        <Stat label="Members" value={s.members} icon={Users} />
        <Stat label="Busiest region" value={s.regions[0]?.[0] || '—'} icon={MapPin} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Bars title="Species in play" rows={s.species} />
        <div className="card">
          <h2 className="mb-3 text-lg">Latest check-ins</h2>
          {checkIns.slice(0, 5).map((c) => (
            <div key={c.uid} className="flex justify-between border-b border-line py-2.5 text-sm last:border-0">
              <span><b>{c.displayName}</b> as {c.species}</span><span className="text-muted">{timeAgo(c.at)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
