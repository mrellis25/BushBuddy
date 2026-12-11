import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import ZoneMap from './ZoneMap'

export default function ZoneEditor({ zones, canEdit, onSave, onDelete }) {
  const [draft, setDraft] = useState({ name: '', type: 'circle', r: 80, color: '#2bc4ec' })
  const place = canEdit ? (at) => draft.name.trim() && onSave({ ...draft, ...at }) : undefined
  const set = (k) => (e) => setDraft({ ...draft, [k]: k === 'r' ? Number(e.target.value) : e.target.value })
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
      <ZoneMap zones={zones} onPick={place} />
      <div className="space-y-4">
        {canEdit && (
          <div className="card space-y-2">
            <h2 className="text-lg">New zone</h2>
            <input className="input" placeholder="Name, then click the map" value={draft.name} onChange={set('name')} />
            <select className="input" value={draft.type} onChange={set('type')}><option value="circle">Area</option><option value="pin">Pin</option></select>
            <input className="w-full accent-accent" type="range" min="30" max="200" value={draft.r} onChange={set('r')} aria-label="Radius" />
            <input type="color" value={draft.color} onChange={set('color')} aria-label="Colour" />
          </div>
        )}
        <div className="card space-y-3">
          <h2 className="text-lg">Zones</h2>
          {zones.map((z) => (
            <div key={z.id} className="flex items-center gap-2 text-sm">
              <span className="size-3 rounded-full" style={{ background: z.color }} />
              <span className="flex-1">{z.name}</span>
              {canEdit && <button className="btn-ghost" aria-label={`Delete ${z.name}`} onClick={() => onDelete(z.id)}><Trash2 size={14} /></button>}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
