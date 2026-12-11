import { ASSIGNABLE, guardUserChange } from '../src/lib/roles.js'
import { DEFAULT_SETTINGS } from '../src/data/isleData.js'
import { verifyAccessToken, verifyFirebaseToken } from './lib/google.js'
import { HttpError, bearer, json, readImage } from './lib/http.js'

const PROFILE_FIELDS = ['displayName', 'favourite', 'timezone', 'bio']
const MODULE_KEYS = Object.keys(DEFAULT_SETTINGS.modules)

/** Two checks on every call: the Cloudflare Access login, then an owner profile in Firestore. */
export async function authorize(request, env, fb, deps = {}) {
  if (env.ALLOW_NO_ACCESS !== 'true') {
    const jwt = request.headers.get('cf-access-jwt-assertion')
    await (deps.verifyAccess || verifyAccessToken)(jwt || '', { team: env.ACCESS_TEAM, aud: env.ACCESS_AUD }).catch(() => { throw new HttpError(403, 'Blocked by Cloudflare Access.') })
  }
  const me = await (deps.verifyFirebase || verifyFirebaseToken)(bearer(request), env.FIREBASE_PROJECT_ID).catch(() => { throw new HttpError(401, 'Please sign in again.') })
  const profile = await fb.get(`users/${me.sub}`)
  if (profile?.role !== 'owner') throw new HttpError(403, 'Owners only.')
  return { uid: me.sub, profile }
}

const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export async function handleOwner(request, env, fb, deps = {}) {
  const url = new URL(request.url)
  const parts = url.pathname.replace(/^\/api\/owner\//, '').split('/')
  const actor = await authorize(request, env, fb, deps)
  const audit = (action, target) => fb.add('auditLog', { at: Date.now(), actor: actor.profile.displayName, actorUid: actor.uid, action, target })
  const ownerCount = async () => (await fb.where('users', 'role', 'owner')).length
  const load = async (uid) => {
    const user = await fb.get(`users/${uid}`)
    if (!user) throw new HttpError(404, 'User not found.')
    return { ...user, uid }
  }
  const [route, uid, action] = parts
  const method = request.method
  const body = ['POST', 'PATCH'].includes(method) ? await request.json().catch(() => ({})) : {}

  if (route === 'overview' && method === 'GET') {
    const [users, emails, checkIns, zones, log, settings] = await Promise.all([
      fb.list('users'), fb.emails(), fb.list('checkIns'), fb.list('mapZones'), fb.recent('auditLog', 'at', 50), fb.get('siteConfig/settings'),
    ])
    return json({
      users: users.map((u) => ({ ...u, uid: u.id, email: emails[u.id] || '' })), checkIns, zones, audit: log,
      settings: { ...DEFAULT_SETTINGS, ...settings, modules: { ...DEFAULT_SETTINGS.modules, ...settings?.modules } },
    })
  }

  if (route === 'users' && !uid && method === 'POST') {
    const displayName = clean(body.displayName, 32)
    const email = clean(body.email, 120).toLowerCase()
    if (!displayName || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, 'A name and a valid email are required.')
    if (!ASSIGNABLE.includes(body.role)) throw new HttpError(400, 'Unknown role.')
    const { localId } = await fb.auth.create({ email, displayName, password: crypto.randomUUID() + crypto.randomUUID() })
    await fb.patch(`users/${localId}`, { uid: localId, displayName, role: body.role, favourite: '', timezone: '', bio: '', avatarUrl: '', createdAt: Date.now() })
    await fb.patch(`users/${localId}/private/account`, { email })
    await fb.auth.invite(email).catch(() => {})
    await audit('Added user', displayName)
    return json({ uid: localId })
  }

  if (route === 'users' && uid && !action && method === 'PATCH') {
    const target = await load(uid)
    const change = Object.fromEntries(PROFILE_FIELDS.filter((k) => k in body).map((k) => [k, clean(body[k], k === 'bio' ? 280 : 32)]))
    if (change.displayName === '') throw new HttpError(400, 'Display name cannot be empty.')
    if (body.role) {
      const error = guardUserChange({ actorId: actor.uid, target, nextRole: body.role, ownerCount: await ownerCount() })
      if (error) throw new HttpError(409, error)
      change.role = body.role
      if (target.role === 'suspended') await fb.auth.update({ localId: uid, disableUser: false })
    }
    await fb.patch(`users/${uid}`, change)
    await audit(change.role && change.role !== target.role ? `Changed role to ${change.role}` : 'Edited profile', target.displayName)
    return json({ ok: true })
  }

  if (route === 'users' && uid && action === 'suspend' && method === 'POST') {
    const target = await load(uid)
    const on = body.on === true
    const error = guardUserChange({ actorId: actor.uid, target, suspend: on, ownerCount: await ownerCount() })
    if (error) throw new HttpError(409, error)
    if (on) {
      await fb.patch(`users/${uid}`, { role: 'suspended', roleBeforeSuspend: target.role })
      await fb.auth.update({ localId: uid, disableUser: true, validSince: String(Math.floor(Date.now() / 1000)) })
      await fb.del(`checkIns/${uid}`).catch(() => {})
    } else {
      await fb.patch(`users/${uid}`, { role: target.roleBeforeSuspend || 'member' })
      await fb.auth.update({ localId: uid, disableUser: false })
    }
    await audit(on ? 'Suspended user' : 'Restored user', target.displayName)
    return json({ ok: true })
  }

  if (route === 'users' && uid && !action && method === 'DELETE') {
    const target = await load(uid)
    const error = guardUserChange({ actorId: actor.uid, target, remove: true, ownerCount: await ownerCount() })
    if (error) throw new HttpError(409, error)
    await fb.auth.remove(uid).catch(() => {}) // Discord-only users may have no password account
    for (const link of await fb.where('discordLinks', 'uid', uid)) await fb.del(`discordLinks/${link.id}`)
    await Promise.all([`checkIns/${uid}`, `users/${uid}/private/account`, `users/${uid}`].map((p) => fb.del(p).catch(() => {})))
    await audit('Deleted user', target.displayName)
    return json({ ok: true })
  }

  if (route === 'settings' && method === 'PATCH') {
    const current = await fb.get('siteConfig/settings')
    const next = {}
    if ('siteName' in body) next.siteName = clean(body.siteName, 40)
    if ('announcement' in body) next.announcement = clean(body.announcement, 500)
    if ('inviteUrl' in body) {
      const link = clean(body.inviteUrl, 200)
      if (link && !/^https:\/\//.test(link)) throw new HttpError(400, 'Invite link must start with https://')
      next.inviteUrl = link
    }
    if ('accent' in body) {
      if (!/^#[0-9a-f]{6}$/i.test(body.accent)) throw new HttpError(400, 'Accent must be a hex colour.')
      next.accent = body.accent
    }
    if ('approvalRequired' in body) next.approvalRequired = body.approvalRequired === true
    if (body.modules) {
      next.modules = { ...DEFAULT_SETTINGS.modules, ...current?.modules }
      for (const k of MODULE_KEYS) if (k in body.modules) next.modules[k] = body.modules[k] === true
    }
    if (!Object.keys(next).length) throw new HttpError(400, 'Nothing to change.')
    await fb.patch('siteConfig/settings', next)
    await audit('Updated settings', Object.keys(next).join(', '))
    return json({ ok: true })
  }

  if (route === 'logo' && method === 'PUT') {
    const { body: file, type } = await readImage(request)
    await env.MEDIA.put('logo', file, { httpMetadata: { contentType: type } })
    const logoUrl = `${env.PUBLIC_ORIGIN}/media/logo?v=${Date.now()}`
    await fb.patch('siteConfig/settings', { logoUrl })
    await audit('Updated logo', 'Branding')
    return json({ url: logoUrl })
  }

  throw new HttpError(404, 'Not found')
}
