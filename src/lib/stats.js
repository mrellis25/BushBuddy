const DAY = 86_400_000

export function buildStats(users, checkIns, now = Date.now()) {
  const tally = (key) =>
    Object.entries(checkIns.reduce((m, c) => ((m[c[key]] = (m[c[key]] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1])
  const signups = Array.from({ length: 14 }, (_, i) => {
    const end = now - (13 - i) * DAY
    return {
      label: new Date(end).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
      value: users.filter((u) => u.createdAt > end - DAY && u.createdAt <= end).length,
    }
  })
  return {
    total: users.length,
    pending: users.filter((u) => u.role === 'pending').length,
    members: users.filter((u) => ['member', 'moderator', 'admin', 'owner'].includes(u.role)).length,
    live: checkIns.length,
    signups,
    species: tally('species'),
    regions: tally('region'),
  }
}
