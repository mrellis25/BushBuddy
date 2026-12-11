import { Users, UserCheck, Clock, Radio } from 'lucide-react'
import { buildStats } from '@/lib/stats'
import { Bars, Stat, Title } from '@/components/ui'

export default function Overview({ data }) {
  const s = buildStats(data.users, data.checkIns)
  const peak = Math.max(1, ...s.signups.map((d) => d.value))
  return (
    <>
      <Title sub="How the community is doing">Overview</Title>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Accounts" value={s.total} icon={Users} /><Stat label="Active members" value={s.members} icon={UserCheck} />
        <Stat label="Awaiting approval" value={s.pending} icon={Clock} /><Stat label="Checked in now" value={s.live} icon={Radio} />
      </div>
      <div className="card my-4">
        <h2 className="mb-4 text-lg">New sign-ups, last 14 days</h2>
        <div className="flex h-40 items-end gap-2">
          {s.signups.map((d) => (
            <div key={d.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${d.label}: ${d.value}`}>
              <span className="text-xs text-muted">{d.value || ''}</span>
              <div className="w-full rounded-t bg-accent" style={{ height: `${(d.value / peak) * 75}%`, minHeight: 2 }} />
              <span className="hidden text-[10px] text-muted lg:block">{d.label}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2"><Bars title="Popular species" rows={s.species} /><Bars title="Busy regions" rows={s.regions} /></div>
    </>
  )
}
