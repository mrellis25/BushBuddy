import * as sample from './sample'

export const demo = true
export const kind = 'demo'
export const changePassword = null
export const store = structuredClone({ ...sample })
const listeners = new Set()
export const emit = () => listeners.forEach((fn) => fn())

const persona = new URLSearchParams(location.search).get('as')
if (persona) sessionStorage.setItem('as', persona)
const pick = { owner: 'u0', member: 'u4', moderator: 'u2', pending: 'u14' }
let uid = pick[sessionStorage.getItem('as')] || null
const me = () => store.users.find((u) => u.uid === uid) || null
const signIn = (id) => { uid = id; sessionStorage.setItem('as', Object.keys(pick).find((k) => pick[k] === id) || ''); emit() }
const patch = (list, id, data) => Object.assign(list.find((x) => x.uid === id || x.id === id), data)

function subscribe(read, cb) {
  const run = () => cb(structuredClone(read()))
  listeners.add(run); run()
  return () => listeners.delete(run)
}

export const watchSession = (cb) => subscribe(me, cb)
export const watch = (name, cb) => subscribe(() => store[name], cb)
export const signInEmail = async () => signIn('u0')
export const signUpEmail = async () => signIn('u14')
export const startDiscord = () => signIn('u4')
export const completeDiscord = async () => {}
export const resetPassword = async () => {}
export const signOut = async () => signIn(null)
export const updateProfile = async (id, data) => { patch(store.users, id, data); emit() }
export const uploadAvatar = async (file) => { patch(store.users, uid, { avatarUrl: URL.createObjectURL(file) }); emit() }
export const checkIn = async (data) => {
  store.checkIns = [{ ...data, uid, displayName: me().displayName, at: Date.now() }, ...store.checkIns.filter((c) => c.uid !== uid)]; emit()
}
export const checkOut = async (id) => { store.checkIns = store.checkIns.filter((c) => c.uid !== id); emit() }
export const review = async (id, ok) => { patch(store.users, id, { role: ok ? 'member' : 'denied' }); emit() }
export const saveZone = async (zone) => { store.zones = [...store.zones.filter((z) => z.id !== zone.id), { ...zone, id: zone.id || crypto.randomUUID() }]; emit() }
export const deleteZone = async (id) => { store.zones = store.zones.filter((z) => z.id !== id); emit() }
export const saveSettings = async (data) => { Object.assign(store.settings, data); emit() }
export const saveSecret = async (data) => { Object.assign(store.secret, data); emit() }
