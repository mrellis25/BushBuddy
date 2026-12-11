import { Radio, Users, Map, Eye } from 'lucide-react'
import * as owner from '@owner-backend'
import { Title } from '@/components/ui'

// To add a module: add an entry here, a default in isleData.js, and its page in App.jsx.
const MODULES = [
  ['checkins', 'Live check-in board', 'Members post which dino they are playing and where.', Radio],
  ['directory', 'Member directory', 'Searchable profiles for the whole community.', Users],
  ['territory', 'Territory map', 'Shared zones and pins on Gateway.', Map],
  ['liveIntel', 'Live intel', 'Embedded shared map room with password.', Eye],
]

export default function AddOns({ data, run }) {
  const modules = data.settings.modules
  return (
    <>
      <Title sub="Switch site features on or off">Add-ons</Title>
      <div className="grid gap-4 sm:grid-cols-2">
        {MODULES.map(([id, name, text, Icon]) => (
          <div key={id} className="card flex items-start gap-4">
            <Icon className="shrink-0 text-highlight" />
            <div className="flex-1"><h2 className="text-lg">{name}</h2><p className="text-sm text-muted">{text}</p></div>
            <button role="switch" aria-checked={modules[id]} aria-label={name} onClick={() => run(owner.saveSettings({ modules: { ...modules, [id]: !modules[id] } }))}
              className={`h-6 w-11 shrink-0 rounded-full p-0.5 ${modules[id] ? 'bg-accent' : 'bg-line'}`}>
              <span className={`block size-5 rounded-full bg-white transition ${modules[id] ? 'translate-x-5' : ''}`} />
            </button>
          </div>
        ))}
      </div>
    </>
  )
}
