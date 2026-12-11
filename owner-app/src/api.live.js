import { auth } from '@/lib/api/firebase'

async function call(path, method = 'GET', body, type = 'application/json') {
  const res = await fetch(`/api/owner/${path}`, {
    method,
    headers: { authorization: `Bearer ${await auth.currentUser.getIdToken()}`, ...(body && { 'content-type': type }) },
    body: body && (type === 'application/json' ? JSON.stringify(body) : body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`)
  return data
}

export const overview = () => call('overview')
export const addUser = (data) => call('users', 'POST', data)
export const editUser = (uid, data) => call(`users/${uid}`, 'PATCH', data)
export const resetPassword = null // Firebase sends reset emails instead
export const suspendUser = (uid, on) => call(`users/${uid}/suspend`, 'POST', { on })
export const removeUser = (uid) => call(`users/${uid}`, 'DELETE')
export const saveSettings = (data) => call('settings', 'PATCH', data)
export const uploadLogo = (file) => call('logo', 'PUT', file, file.type)
