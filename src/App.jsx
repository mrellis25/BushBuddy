import { useEffect } from 'react'
import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import { Home, Radio, Users, Map, Shield, UserRound } from 'lucide-react'
import * as api from '@backend'
import { applyTheme } from '@/theme'
import { useSession, useSettings } from '@/lib/hooks'
import { atLeast } from '@/lib/roles'
import { Brand, Shell, navClass } from '@/components/ui'
import Login, { DiscordCallback, Pending } from '@/pages/Login'
import Dashboard from '@/pages/Dashboard'
import CheckIns from '@/pages/CheckIns'
import Directory from '@/pages/Directory'
import Profile from '@/pages/Profile'
import Territory from '@/pages/Territory'
import Admin from '@/pages/Admin'

export default function App() {
  const user = useSession()
  const settings = useSettings()
  useEffect(() => applyTheme(settings), [settings.accent])

  if (location.pathname === '/auth/discord/callback') return <DiscordCallback />
  if (user === undefined) return <p className="p-8 text-muted">Loading…</p>
  if (!user) return <Login settings={settings} />
  if (!atLeast(user, 'member')) return <Pending user={user} settings={settings} />

  const on = settings.modules
  const pages = [
    { to: '/', label: 'Home', icon: Home, el: <Dashboard user={user} settings={settings} /> },
    on.checkins && { to: '/check-ins', label: 'Check-ins', icon: Radio, el: <CheckIns user={user} /> },
    on.directory && { to: '/members', label: 'Members', icon: Users, el: <Directory /> },
    (on.territory || on.liveIntel) && { to: '/map', label: 'Map', icon: Map, el: <Territory user={user} modules={on} /> },
    { to: '/profile', label: 'Profile', icon: UserRound, el: <Profile user={user} /> },
    atLeast(user, 'moderator') && { to: '/admin', label: 'Staff', icon: Shield, el: <Admin user={user} settings={settings} /> },
  ].filter(Boolean)

  return (
    <Shell brand={<Brand settings={settings} />} user={user} onSignOut={api.signOut} demo={api.demo}
      nav={pages.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end className={navClass}><Icon size={18} />{label}</NavLink>)}>
      <Routes>
        {pages.map((p) => <Route key={p.to} path={p.to} element={p.el} />)}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  )
}
