import { useState } from 'react'
import * as api from '@backend'
import { SPECIES, REGIONS, GROWTH, dietOf } from '@/data/isleData'
import { useWatch } from '@/lib/hooks'
import { atLeast } from '@/lib/roles'
import { Title, timeAgo } from '@/components/ui'

import theme from '@/theme'
const DIET = theme.diet

export default function CheckIns({ user }) {
  const checkIns = useWatch('checkIns')
  const [error, setError] = useState('')
  const mine = checkIns.find((c) => c.uid === user.uid)
  const submit = (e) => {
    e.preventDefault()
    api.checkIn(Object.fromEntries(new FormData(e.target))).then(() => setError(''), (err) => setError(err.message))
  }
  return (
    <>
      <Title sub={`${checkIns.length} checked in`}>Live check-in board</Title>
      <form onSubmit={submit} className="card mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <select name="species" className="input" required>
          {Object.entries(SPECIES).map(([diet, list]) => <optgroup key={diet} label={diet}>{list.map((s) => <option key={s}>{s}</option>)}</optgroup>)}
        </select>
        <select name="growth" className="input">{GROWTH.map((g) => <option key={g}>{g}</option>)}</select>
        <select name="region" className="input">{REGIONS.map((r) => <option key={r}>{r}</option>)}</select>
        <input name="note" className="input" placeholder="Note (optional)" maxLength={80} />
        <button className="btn">{mine ? 'Update' : 'Check in'}</button>
        {error && <p className="text-sm text-highlight">{error}</p>}
      </form>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {checkIns.map((c) => (
          <article key={c.uid} className="card border-t-4" style={{ borderTopColor: DIET[dietOf(c.species)] }}>
            <div className="flex justify-between text-xs text-muted"><span>{dietOf(c.species)} · {c.growth}</span><span>{timeAgo(c.at)}{Date.now() - c.at > 3 * 3_600_000 && ' · stale'}</span></div>
            <h2 className="mt-2 text-2xl">{c.species}</h2>
            <p className="text-sm">{c.displayName} · {c.region}</p>
            {c.note && <p className="mt-1 text-sm text-muted">“{c.note}”</p>}
            {(c.uid === user.uid || atLeast(user, 'moderator')) && <button className="btn-ghost mt-3" onClick={() => api.checkOut(c.uid)}>Check out</button>}
          </article>
        ))}
      </div>
    </>
  )
}
