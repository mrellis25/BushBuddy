import { useState } from 'react'
import * as api from '@backend'
import { ALL_SPECIES } from '@/data/isleData'
import { Avatar, Title } from '@/components/ui'

export default function Profile({ user }) {
  const [message, setMessage] = useState('')
  const run = (p) => p.then(() => setMessage('Saved.'), (e) => setMessage(e.message))
  const save = (e) => { e.preventDefault(); run(api.updateProfile(user.uid, Object.fromEntries(new FormData(e.target)))) }
  return (
    <>
      <Title sub="How other members see you">Your profile</Title>
      <div className="card max-w-xl space-y-4">
        <div className="flex items-center gap-4">
          <Avatar user={user} size="size-20" />
          <label className="btn-ghost">Change photo<input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => e.target.files[0] && run(api.uploadAvatar(e.target.files[0]))} /></label>
          <button className="btn-ghost" onClick={api.startDiscord}>Link Discord</button>
        </div>
        <form onSubmit={save} className="space-y-3 text-sm">
          <label className="block">Display name<input name="displayName" className="input mt-1" defaultValue={user.displayName} required maxLength={32} /></label>
          <label className="block">Favourite species<select name="favourite" className="input mt-1" defaultValue={user.favourite}><option value="">Not set</option>{ALL_SPECIES.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label className="block">Timezone<input name="timezone" className="input mt-1" defaultValue={user.timezone} maxLength={20} /></label>
          <label className="block">About you<textarea name="bio" className="input mt-1" rows={3} defaultValue={user.bio} maxLength={280} /></label>
          <button className="btn">Save profile</button> <span className="text-highlight">{message}</span>
        </form>
      </div>
      {api.changePassword && <PasswordForm />}
    </>
  )
}

function PasswordForm() {
  const [message, setMessage] = useState('')
  const submit = (e) => {
    e.preventDefault()
    const form = e.target
    const { current, next } = Object.fromEntries(new FormData(form))
    api.changePassword(current, next).then(() => { form.reset(); setMessage('Password changed. Other devices were signed out.') }, (err) => setMessage(err.message))
  }
  return (
    <form onSubmit={submit} className="card mt-4 max-w-xl space-y-3 text-sm">
      <h2 className="text-lg">Change password</h2>
      <input name="current" type="password" className="input" placeholder="Current password" required autoComplete="current-password" />
      <input name="next" type="password" className="input" placeholder="New password (8+ characters)" required minLength={8} autoComplete="new-password" />
      <button className="btn">Change password</button> <span className="text-highlight">{message}</span>
    </form>
  )
}
