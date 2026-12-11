import theme from '@/theme'

export function Brand({ settings, sub, hideLogo }) {
  const name = settings?.siteName || theme.name
  const logo = settings?.logoUrl || theme.logo
  return (
    <div className="flex items-center gap-3">
      {hideLogo ? null : logo ? <img src={logo} alt="" className="size-11 rounded-full object-contain" />
        : <span className="grid size-11 place-items-center rounded-full bg-accent font-display text-lg font-bold text-accent-ink">{name.split(' ').map((w) => w[0]).join('').slice(0, 2)}</span>}
      <span className="leading-tight">
        <span className="block font-display text-lg uppercase tracking-wide">{name}</span>
        <span className="block text-xs text-muted">{sub || theme.tagline}</span>
      </span>
    </div>
  )
}
export const Avatar = ({ user, size = 'size-10' }) =>
  user.avatarUrl ? <img src={user.avatarUrl} alt="" className={`${size} shrink-0 rounded-full object-cover`} />
    : <span className={`${size} grid shrink-0 place-items-center rounded-full border border-line bg-bg font-display text-highlight`}>{user.displayName.slice(0, 2).toUpperCase()}</span>
export const Title = ({ children, sub, action }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
    <div><h1 className="text-3xl font-semibold">{children}</h1>{sub && <p className="mt-1 text-sm text-muted">{sub}</p>}</div>
    {action}
  </div>
)
export const Stat = ({ label, value, icon: Icon }) => (
  <div className="card">
    <div className="flex items-center justify-between text-sm text-muted">{label}{Icon && <Icon size={18} className="text-highlight" />}</div>
    <div className="mt-2 font-display text-4xl">{value}</div>
  </div>
)
export const Bars = ({ title, rows }) => (
  <div className="card">
    <h2 className="mb-4 text-lg">{title}</h2>
    {rows.length === 0 && <p className="text-sm text-muted">No data yet.</p>}
    {rows.slice(0, 6).map(([label, n]) => (
      <div key={label} className="mb-3">
        <div className="mb-1 flex justify-between text-sm"><span>{label}</span><span className="text-muted">{n}</span></div>
        <div className="h-2 rounded-full bg-bg"><div className="h-2 rounded-full bg-accent" style={{ width: `${(n / rows[0][1]) * 100}%` }} /></div>
      </div>
    ))}
  </div>
)
export const Shell = ({ brand, nav, user, onSignOut, children, demo }) => (
  <div className="min-h-screen md:flex">
    <aside className="border-line bg-panel md:fixed md:inset-y-0 md:flex md:w-60 md:flex-col md:border-r">
      <div className="p-4">{brand}</div>
      <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col">{nav}</nav>
      <div className="mt-auto hidden items-center gap-3 border-t border-line p-4 md:flex">
        <Avatar user={user} size="size-9" />
        <span className="min-w-0 flex-1 text-sm"><span className="block truncate">{user.displayName}</span><span className="text-xs capitalize text-muted">{user.role}</span></span>
        <button className="btn-ghost" onClick={onSignOut}>Exit</button>
      </div>
    </aside>
    <main className="w-full p-4 md:ml-60 md:p-8">
      <div className="mx-auto max-w-6xl">{children}</div>
      {demo && <p className="mt-8 text-center text-xs text-muted">Design preview with sample data</p>}
    </main>
  </div>
)
export const navClass = ({ isActive }) => `flex shrink-0 items-center gap-3 rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-accent text-accent-ink font-semibold' : 'text-muted hover:text-text'}`
export const timeAgo = (at) => {
  const m = Math.max(1, Math.round((Date.now() - at) / 60000))
  return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago`
}
