import { useEffect, useRef, useState } from 'react'
import * as api from '@backend'
import { Brand } from '@/components/ui'
import theme from '@/theme'

export function AuthCard({ settings, sub, children }) {
  return (
    <div className="grid min-h-screen place-items-center bg-[radial-gradient(ellipse_at_top,color-mix(in_srgb,var(--accent)_30%,transparent),transparent_65%)] p-4">
      <div className="w-full max-w-sm"><img src="/logo.png" alt="" className="mx-auto mb-4 size-36 rounded-full shadow-[0_0_60px_-10px_var(--accent)]" /><div className="mb-6 flex justify-center"><Brand settings={settings} sub={sub} hideLogo /></div><div className="card space-y-3 p-6">{children}</div>
        {api.demo && <p className="mt-6 text-center text-xs text-muted">Design preview with sample data</p>}
      </div>
    </div>
  )
}

export default function Login({ settings }) {
  const [signup, setSignup] = useState(false)
  const [message, setMessage] = useState('')
  const submit = async (e) => {
    e.preventDefault()
    const { email, password, name } = Object.fromEntries(new FormData(e.target))
    try { await (signup ? api.signUpEmail(email, password, name) : api.signInEmail(email, password)) }
    catch (err) { setMessage(err.message) }
  }
  const reset = async (e) => {
    const email = e.target.form.email.value
    if (!email) return setMessage('Type your email first.')
    const note = await api.resetPassword(email).catch(() => {})
    setMessage(note || 'If that account exists, a reset link is on its way.')
  }
  return (
    <AuthCard settings={settings}>
      <h1 className="text-center text-2xl">{signup ? 'Join the pack' : 'Welcome back'}</h1>
      <button className="btn w-full" style={{ background: '#5865f2', color: '#fff' }} onClick={api.startDiscord}>Continue with Discord</button>
      <p className="text-center text-xs text-muted">or use email</p>
      <form onSubmit={submit} className="space-y-3">
        {signup && <input name="name" className="input" placeholder="Display name" required maxLength={32} />}
        <input name="email" type="email" className="input" placeholder="Email" required />
        <input name="password" type="password" className="input" placeholder="Password" required minLength={8} />
        <button className="btn w-full">{signup ? 'Create account' : 'Sign in'}</button>
        <div className="flex justify-between text-xs text-muted">
          <button type="button" onClick={() => setSignup(!signup)}>{signup ? 'I have an account' : 'Create an account'}</button>
          {!signup && <button type="button" onClick={reset}>Forgot password?</button>}
        </div>
      </form>
      {message && <p className="text-sm text-highlight">{message}</p>}
    </AuthCard>
  )
}

export function Pending({ user, settings }) {
  const blocked = user.role !== 'pending'
  return (
    <AuthCard settings={settings}>
      <h1 className="text-center text-2xl">{blocked ? 'No access' : 'Awaiting approval'}</h1>
      <p className="text-center text-sm text-muted">{blocked ? 'This account cannot use the site. Contact an owner.' : `Thanks, ${user.displayName}. A moderator of ${settings.siteName || theme.name} will review your request.`}</p>
      {settings.inviteUrl && !blocked && <a className="btn w-full" href={settings.inviteUrl}>Say hi on Discord</a>}
      <button className="btn-ghost w-full" onClick={api.signOut}>Sign out</button>
    </AuthCard>
  )
}

export function DiscordCallback() {
  const [error, setError] = useState('')
  const ran = useRef(false)
  useEffect(() => {
    if (ran.current) return
    ran.current = true
    const q = new URLSearchParams(location.search)
    api.completeDiscord(q.get('code'), q.get('state')).then(() => location.replace('/'), (e) => setError(e.message))
  }, [])
  return <p className="p-8">{error ? <>{error} <a className="text-highlight underline" href="/">Back</a></> : 'Signing you in…'}</p>
}
