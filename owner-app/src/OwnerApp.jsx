import { useCallback, useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { LayoutDashboard, Users, PenLine, Puzzle, ScrollText, Lock } from 'lucide-react'
import * as session from '@backend'
import * as owner from '@owner-backend'
import { useSession } from '@/lib/hooks'
import { Brand, Shell, navClass } from '@/components/ui'
import { AuthCard } from '@/pages/Login'
import Overview from './pages/Overview'
import UsersPage from './pages/Users'
import Content from './pages/Content'
import AddOns from './pages/AddOns'
import Audit from './pages/Audit'

function OwnerLogin({ user }) {
  const [error, setError] = useState('')
  const submit = (e) => {
    e.preventDefault()
    const { email, password, key } = Object.fromEntries(new FormData(e.target))
    session.signInEmail(email, password, key).catch((err) => setError(err.message))
  }
  return (
    <AuthCard sub="Owner console">
      <h1 className="flex items-center justify-center gap-2 text-2xl"><Lock size={20} className="text-highlight" />Owners only</h1>
      {user ? (
        <><p className="text-center text-sm text-muted">{user.displayName} is not an owner.</p><button className="btn-ghost w-full" onClick={session.signOut}>Use another account</button></>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <input name="email" type="email" className="input" placeholder="Owner email" required />
          <input name="password" type="password" className="input" placeholder="Password" required />
          {session.kind === 'php' && <input name="key" type="password" className="input" placeholder="Console key (if one is set)" autoComplete="off" />}
          <button className="btn w-full">Sign in to console</button>
          {session.kind !== 'php' && <button type="button" className="btn-ghost w-full" onClick={session.startDiscord}>Sign in with Discord</button>}
        </form>
      )}
      {error && <p className="text-sm text-highlight">{error}</p>}
    </AuthCard>
  )
}

function Console({ user }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const load = useCallback(() => owner.overview().then(setData, (e) => setError(e.message)), [])
  useEffect(() => { load() }, [load])
  /** Runs an owner action, then refreshes. */
  const run = (promise) => promise.then(async (result) => { setError(''); await load(); return result }, (e) => setError(e.message))
  const pages = [
    ['/', 'Overview', LayoutDashboard, Overview], ['/users', 'Users', Users, UsersPage], ['/content', 'Content', PenLine, Content],
    ['/add-ons', 'Add-ons', Puzzle, AddOns], ['/audit', 'Audit log', ScrollText, Audit],
  ]
  return (
    <Shell brand={<Brand settings={data?.settings} sub="Owner console" />} user={user} onSignOut={session.signOut} demo={session.demo}
      nav={pages.map(([to, label, Icon]) => <NavLink key={to} to={to} end className={navClass}><Icon size={18} />{label}</NavLink>)}>
      {error && <p role="alert" className="card mb-4 border-accent text-sm">{error}</p>}
      {!data ? <p className="text-muted">Loading…</p> : (
        <Routes>
          {pages.map(([to, , , Page]) => <Route key={to} path={to} element={<Page data={data} user={user} run={run} />} />)}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      )}
    </Shell>
  )
}

export default function OwnerApp() {
  const user = useSession()
  if (location.pathname === '/auth/discord/callback') return <Callback />
  if (user === undefined) return <p className="p-8 text-muted">Loading…</p>
  return user?.role === 'owner' ? <Console user={user} /> : <OwnerLogin user={user} />
}

function Callback() {
  const [error, setError] = useState('')
  useEffect(() => {
    const q = new URLSearchParams(location.search)
    session.completeDiscord(q.get('code'), q.get('state')).then(() => location.replace('/'), (e) => setError(e.message))
  }, [])
  return <p className="p-8">{error || 'Signing you in…'}</p>
}
