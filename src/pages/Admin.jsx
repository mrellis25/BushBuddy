import * as api from '@backend'
import { useWatch } from '@/lib/hooks'
import { atLeast } from '@/lib/roles'
import { Avatar, Title } from '@/components/ui'

export default function Admin({ user, settings }) {
  const pending = useWatch('users').filter((u) => u.role === 'pending')
  const checkIns = useWatch('checkIns')
  const save = (e) => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.target))
    api.saveSettings({ announcement: f.announcement, inviteUrl: f.inviteUrl, approvalRequired: f.approval === 'on' })
    api.saveSecret({ mapRoomName: f.room, mapRoomPassword: f.password })
  }
  return (
    <>
      <Title sub="Approvals and day-to-day moderation">Staff</Title>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="card">
          <h2 className="mb-3 text-lg">Join requests ({pending.length})</h2>
          {pending.length === 0 && <p className="text-sm text-muted">Nothing waiting.</p>}
          {pending.map((u) => (
            <div key={u.uid} className="flex items-center gap-3 border-b border-line py-3 last:border-0">
              <Avatar user={u} /><span className="flex-1">{u.displayName}</span>
              <button className="btn" onClick={() => api.review(u.uid, true)}>Approve</button>
              <button className="btn-ghost" onClick={() => api.review(u.uid, false)}>Deny</button>
            </div>
          ))}
        </div>
        <div className="card">
          <h2 className="mb-3 text-lg">Active check-ins</h2>
          {checkIns.slice(0, 6).map((c) => (
            <div key={c.uid} className="flex items-center justify-between border-b border-line py-2 text-sm last:border-0">
              {c.displayName} · {c.species}<button className="btn-ghost" onClick={() => api.checkOut(c.uid)}>Remove</button>
            </div>
          ))}
        </div>
        {atLeast(user, 'admin') && <SettingsForm settings={settings} onSubmit={save} />}
      </div>
    </>
  )
}

function SettingsForm({ settings, onSubmit }) {
  const secret = useWatch('secret', {})
  return (
    <form key={JSON.stringify([settings, secret])} onSubmit={onSubmit} className="card space-y-3 text-sm lg:col-span-2">
      <h2 className="text-lg">Site settings</h2>
      <label className="block">Announcement<input name="announcement" className="input mt-1" defaultValue={settings.announcement} /></label>
      <label className="block">Discord invite link<input name="inviteUrl" className="input mt-1" defaultValue={settings.inviteUrl} /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>Map room name<input name="room" className="input mt-1" defaultValue={secret.mapRoomName} /></label>
        <label>Map room password<input name="password" className="input mt-1" defaultValue={secret.mapRoomPassword} /></label>
      </div>
      <label className="flex gap-2"><input type="checkbox" name="approval" defaultChecked={settings.approvalRequired} />New sign-ups need approval</label>
      <button className="btn">Save settings</button>
    </form>
  )
}
