import { useState } from 'react'
import * as api from '@backend'
import { useWatch } from '@/lib/hooks'
import { atLeast } from '@/lib/roles'
import { Title } from '@/components/ui'
import ZoneEditor from '@/components/ZoneEditor'

function LiveIntel() {
  const room = useWatch('secret', {})
  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap gap-6 text-sm"><span>Room: <b>{room.mapRoomName || 'Not set'}</b></span><span>Password: <b>{room.mapRoomPassword || 'Not set'}</b></span></div>
      {api.demo
        ? <div className="card grid h-[460px] place-items-center text-muted">The shared myislemap.com room loads here</div>
        : <iframe title="Live map" src="https://myislemap.com" className="h-[640px] w-full rounded-xl border border-line" />}
    </div>
  )
}

export default function Territory({ user, modules }) {
  const zones = useWatch('zones')
  const [tab, setTab] = useState(modules.territory ? 'territory' : 'intel')
  const tabs = [modules.territory && ['territory', 'Territory'], modules.liveIntel && ['intel', 'Live intel']].filter(Boolean)
  return (
    <>
      <Title sub="Gateway" action={<div className="flex gap-2">{tabs.map(([id, label]) => <button key={id} className={tab === id ? 'btn' : 'btn-ghost'} onClick={() => setTab(id)}>{label}</button>)}</div>}>Map</Title>
      {tab === 'territory'
        ? <ZoneEditor zones={zones} canEdit={atLeast(user, 'moderator')} onSave={api.saveZone} onDelete={api.deleteZone} />
        : <LiveIntel />}
    </>
  )
}
