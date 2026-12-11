// Data layer for the InfinityFree (PHP + MySQL) build. Same functions as firebase.js and demo.js.
import { DEFAULT_SETTINGS } from '@/data/isleData'

export const demo = false
export const kind = 'php'
const OWNER = import.meta.env.BASE_URL === '/owner/'
const POLL_MS = 30_000 // every request counts toward the host's daily hit limit, so poll gently

export async function request(path, { method = 'GET', body, raw } = {}) {
  let res
  try {
    res = await fetch(`/api/${path}`, {
      method, credentials: 'same-origin',
      headers: { 'X-BB': '1', 'X-BB-Scope': OWNER ? 'owner' : 'member', ...(body !== undefined && { 'content-type': 'application/json' }), ...(raw && { 'content-type': raw.type }) },
      body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
    })
  } catch {
    throw new Error('Could not reach the server. Check your connection.')
  }
  let data
  try { data = await res.json() } catch { throw new Error('The server sent an unexpected reply. Reload the page and try again.') }
  if (!res.ok) {
    if (res.status === 401 && path !== 'session' && !/login|signup/.test(path)) setSession(null)
    throw new Error(data.error || `Request failed (${res.status})`)
  }
  return data
}

// ---- session ----------------------------------------------------------------------------------------------------
let session
let loaded = false
const sessionListeners = new Set()
function setSession(user) {
  session = user
  loaded = true
  sessionListeners.forEach((cb) => cb(session))
}
async function loadSession() {
  try { setSession((await request('session')).user) } catch { setSession(null) }
}
export function watchSession(cb) {
  sessionListeners.add(cb)
  loaded ? cb(session) : loadSession()
  return () => sessionListeners.delete(cb)
}

// ---- lists: one combined request, repeated every POLL_MS while the tab is visible -----------------------------------
const subs = new Map()
const cache = {}
let timer, kick
const fix = (name, value) => name === 'settings'
  ? { ...DEFAULT_SETTINGS, ...value, modules: { ...DEFAULT_SETTINGS.modules, ...value?.modules } }
  : value

async function pull() {
  const names = [...subs.keys()]
  if (!names.length) return
  try {
    const data = await request(`sync?names=${names.join(',')}`)
    for (const n of names) {
      if (!(n in data)) continue
      cache[n] = fix(n, data[n])
      subs.get(n)?.forEach((cb) => cb(cache[n]))
    }
  } catch (e) { console.warn('sync failed:', e.message) }
}
const schedule = () => {
  clearTimeout(timer)
  timer = setTimeout(async () => { if (!document.hidden) await pull(); schedule() }, POLL_MS + Math.random() * 4000)
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && subs.size) pull() })
const refresh = () => { clearTimeout(kick); kick = setTimeout(pull, 20) }

export function watch(name, cb) {
  if (!subs.has(name)) subs.set(name, new Set())
  subs.get(name).add(cb)
  if (name in cache) cb(cache[name])
  refresh()
  schedule()
  return () => {
    subs.get(name)?.delete(cb)
    if (!subs.get(name)?.size) subs.delete(name)
  }
}

// ---- actions ------------------------------------------------------------------------------------------------------
const act = async (path, opts) => { const out = await request(path, opts); refresh(); return out }

export async function signInEmail(email, password, key) {
  setSession((await request(OWNER ? 'owner/login' : 'auth/login', { method: 'POST', body: { email, password, key } })).user)
}
export async function signUpEmail(email, password, name) {
  setSession((await request('auth/signup', { method: 'POST', body: { email, password, name } })).user)
}
export const resetPassword = async () => 'Password resets are handled by staff. Ask a moderator or an owner on Discord to reset it.'
export async function signOut() {
  await request('auth/logout', { method: 'POST' }).catch(() => {})
  Object.keys(cache).forEach((k) => delete cache[k])
  setSession(null)
}
export async function startDiscord() {
  try { location.assign((await request('auth/discord/start')).url) } catch (e) { alert(e.message) }
}
export async function completeDiscord(code, state) {
  if (!code || !state) throw new Error('Discord sign-in expired. Try again.')
  setSession((await request('auth/discord', { method: 'POST', body: { code, state } })).user)
}
export async function updateProfile(uid, data) { await act('profile', { method: 'PATCH', body: data }); await loadSession() }
export async function uploadAvatar(file) { await act('avatar', { method: 'PUT', raw: file }); await loadSession() }
export const changePassword = (current, next) => request('auth/password', { method: 'POST', body: { current, next } })
export const checkIn = (data) => act('checkin', { method: 'POST', body: data })
export const checkOut = (uid) => act(`checkin/${uid}`, { method: 'DELETE' })
export const review = (uid, ok) => act(`users/${uid}/review`, { method: 'POST', body: { ok } })
export const saveZone = (zone) => act('zones', { method: 'PUT', body: zone })
export const deleteZone = (id) => act(`zones/${id}`, { method: 'DELETE' })
export const saveSettings = (data) => act('settings', { method: 'PATCH', body: data })
export const saveSecret = (data) => act('secret', { method: 'PATCH', body: data })
