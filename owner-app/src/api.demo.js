import { store, emit } from '@/lib/api/demo'
import { guardUserChange } from '@/lib/roles'

const log = (action, target) => store.audit.unshift({ id: crypto.randomUUID(), at: Date.now(), actor: 'SampleOwner', action, target })
const find = (uid) => store.users.find((u) => u.uid === uid)
function guard(uid, change) {
  const error = guardUserChange({ actorId: 'u0', target: find(uid), ownerCount: store.users.filter((u) => u.role === 'owner').length, ...change })
  if (error) throw new Error(error)
}

export const overview = async () => structuredClone({ users: store.users, checkIns: store.checkIns, audit: store.audit, settings: store.settings, zones: store.zones })
export async function addUser(data) { store.users.push({ ...data, uid: crypto.randomUUID(), createdAt: Date.now() }); log('Added user', data.displayName); emit(); return { tempPassword: 'Demo1234abcd' } }
export async function resetPassword(uid) { log('Reset password', find(uid).displayName); emit(); return { tempPassword: 'Demo1234abcd' } }
export async function editUser(uid, data) { guard(uid, { nextRole: data.role }); Object.assign(find(uid), data); log(data.role ? `Changed role to ${data.role}` : 'Edited profile', find(uid).displayName); emit() }
export async function suspendUser(uid, on) { guard(uid, { suspend: on }); Object.assign(find(uid), { role: on ? 'suspended' : 'member' }); log(on ? 'Suspended user' : 'Restored user', find(uid).displayName); emit() }
export async function removeUser(uid) { guard(uid, { remove: true }); log('Deleted user', find(uid).displayName); store.users = store.users.filter((u) => u.uid !== uid); emit() }
export async function saveSettings(data) { Object.assign(store.settings, data); log('Updated settings', 'Site settings'); emit() }
export async function uploadLogo(file) { await saveSettings({ logoUrl: URL.createObjectURL(file) }) }
