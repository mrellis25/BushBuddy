import { request } from '@/lib/api/php'
import { DEFAULT_SETTINGS } from '@/data/isleData'

export async function overview() {
  const d = await request('owner/overview')
  return { ...d, settings: { ...DEFAULT_SETTINGS, ...d.settings, modules: { ...DEFAULT_SETTINGS.modules, ...d.settings?.modules } } }
}
export const addUser = (data) => request('owner/users', { method: 'POST', body: data })
export const editUser = (uid, data) => request(`owner/users/${uid}`, { method: 'PATCH', body: data })
export const suspendUser = (uid, on) => request(`owner/users/${uid}/suspend`, { method: 'POST', body: { on } })
export const removeUser = (uid) => request(`owner/users/${uid}`, { method: 'DELETE' })
export const resetPassword = (uid) => request(`owner/users/${uid}/reset-password`, { method: 'POST', body: {} })
export const saveSettings = (data) => request('owner/settings', { method: 'PATCH', body: data })
export const uploadLogo = (file) => request('owner/logo', { method: 'PUT', raw: file })
