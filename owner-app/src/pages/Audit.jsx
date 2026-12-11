import { Title, timeAgo } from '@/components/ui'

export default function Audit({ data }) {
  return (
    <>
      <Title sub="Every owner action, newest first">Audit log</Title>
      <div className="card">
        {data.audit.map((a) => (
          <div key={a.id} className="grid gap-1 border-b border-line py-3 text-sm last:border-0 sm:grid-cols-[1fr_2fr_1fr_auto]">
            <b>{a.actor}</b><span>{a.action}</span><span className="text-muted">{a.target}</span><span className="text-muted">{timeAgo(a.at)}</span>
          </div>
        ))}
      </div>
    </>
  )
}
