import { useEffect, useState } from 'react'
import * as api from '@backend'
import { DEFAULT_SETTINGS } from '@/data/isleData'

export function useSession() {
  const [user, setUser] = useState(undefined) // undefined = loading
  useEffect(() => api.watchSession(setUser), [])
  return user
}
export function useWatch(name, initial = []) {
  const [value, setValue] = useState(initial)
  useEffect(() => api.watch(name, setValue), [name])
  return value
}
export const useSettings = () => useWatch('settings', DEFAULT_SETTINGS)
