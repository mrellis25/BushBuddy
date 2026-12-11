import { useState } from 'react'
import { useWatch } from '@/lib/hooks'
import { atLeast } from '@/lib/roles'
import { Avatar, Title } from '@/components/ui'

export default function Directory() {
  const [q, setQ] = useState('')
  const members = useWatch('users').filter((u) => atLeast(u, 'member') && u.displayName.toLowerCase().includes(q.toLowerCase()))
  return (
    <>
      <Title sub={`${members.length} members`} action={<input className="input max-w-xs" placeholder="Search members" value={q} onChange={(e) => setQ(e.target.value)} />}>Members</Title>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {members.map((u) => (
          <article key={u.uid} className="card flex gap-4">
            <Avatar user={u} size="size-14" />
            <div className="min-w-0">
              <h2 className="truncate text-lg">{u.displayName}</h2>
              <span className="badge">{u.role}</span>
              <p className="mt-2 text-sm text-muted">{[u.favourite, u.timezone].filter(Boolean).join(' · ')}</p>
            </div>
          </article>
        ))}
      </div>
    </>
  )
}
