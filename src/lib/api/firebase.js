import { initializeApp } from 'firebase/app'
import * as A from 'firebase/auth'
import * as F from 'firebase/firestore'
import { DEFAULT_SETTINGS } from '@/data/isleData'

export const demo = false
export const kind = 'firebase'
export const changePassword = null // Firebase uses emailed reset links
const env = import.meta.env
const app = initializeApp({
  apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID, appId: env.VITE_FIREBASE_APP_ID,
})
export const auth = A.getAuth(app)
const db = F.getFirestore(app)
const ref = (...p) => F.doc(db, ...p)
const row = (d) => ({ ...d.data(), id: d.id })

/** Creates the profile on first sign-in. The rules decide which role is allowed. */
async function ensureProfile(user, name) {
  const mine = ref('users', user.uid)
  if ((await F.getDoc(mine)).exists()) return
  const settings = (await F.getDoc(ref('siteConfig', 'settings'))).data()
  await F.setDoc(mine, {
    uid: user.uid, displayName: name || user.displayName || user.email?.split('@')[0] || 'New member',
    role: settings?.approvalRequired === false ? 'member' : 'pending',
    favourite: '', timezone: '', bio: '', avatarUrl: user.photoURL || '', createdAt: Date.now(),
  })
  if (user.email) await F.setDoc(ref('users', user.uid, 'private', 'account'), { email: user.email })
}

export function watchSession(cb) {
  let stop = () => {}
  const off = A.onAuthStateChanged(auth, async (user) => {
    stop()
    if (!user) return cb(null)
    await ensureProfile(user)
    stop = F.onSnapshot(ref('users', user.uid), (d) => cb(d.exists() ? d.data() : null), () => cb(null))
  })
  return () => { off(); stop() }
}

const sources = {
  users: () => F.collection(db, 'users'),
  checkIns: () => F.query(F.collection(db, 'checkIns'), F.orderBy('at', 'desc')),
  zones: () => F.collection(db, 'mapZones'),
  settings: () => ref('siteConfig', 'settings'),
  secret: () => ref('siteConfig', 'private'),
}
export function watch(name, cb) {
  const single = name === 'settings' || name === 'secret'
  const fallback = name === 'settings' ? DEFAULT_SETTINGS : {}
  return F.onSnapshot(
    sources[name](),
    (s) => cb(single ? { ...fallback, ...s.data() } : s.docs.map(row)),
    (e) => { console.warn(name, e.code); cb(single ? fallback : []) },
  )
}

export const signInEmail = (email, password) => A.signInWithEmailAndPassword(auth, email, password)
export async function signUpEmail(email, password, name) {
  const { user } = await A.createUserWithEmailAndPassword(auth, email, password)
  await ensureProfile(user, name)
}
export const resetPassword = (email) => A.sendPasswordResetEmail(auth, email)
export const signOut = () => A.signOut(auth)

export function startDiscord() {
  const state = crypto.randomUUID()
  sessionStorage.setItem('discordState', state)
  location.assign('https://discord.com/oauth2/authorize?' + new URLSearchParams({
    client_id: env.VITE_DISCORD_CLIENT_ID, response_type: 'code', scope: 'identify',
    redirect_uri: `${location.origin}/auth/discord/callback`, state,
  }))
}
export async function completeDiscord(code, state) {
  const expected = sessionStorage.getItem('discordState')
  sessionStorage.removeItem('discordState')
  if (!code || !state || state !== expected) throw new Error('Discord sign-in expired. Try again.')
  await auth.authStateReady()
  const res = await fetch('/api/auth/discord', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(auth.currentUser && { authorization: `Bearer ${await auth.currentUser.getIdToken()}` }) },
    body: JSON.stringify({ code }),
  })
  const body = await res.json()
  if (!res.ok) throw new Error(body.error)
  const { user } = await A.signInWithCustomToken(auth, body.token)
  await ensureProfile(user, body.name)
}

export const updateProfile = (uid, data) => F.updateDoc(ref('users', uid), data)
export async function uploadAvatar(file) {
  const res = await fetch('/api/avatar', { method: 'PUT', headers: { authorization: `Bearer ${await auth.currentUser.getIdToken()}`, 'content-type': file.type }, body: file })
  const body = await res.json()
  if (!res.ok) throw new Error(body.error)
  await updateProfile(auth.currentUser.uid, { avatarUrl: body.url })
}
export async function checkIn(data) {
  const uid = auth.currentUser.uid
  const me = (await F.getDoc(ref('users', uid))).data()
  await F.setDoc(ref('checkIns', uid), { ...data, uid, displayName: me.displayName, at: Date.now() })
}
export const checkOut = (uid) => F.deleteDoc(ref('checkIns', uid))
export const review = (uid, ok) => F.updateDoc(ref('users', uid), { role: ok ? 'member' : 'denied' })
export const saveZone = ({ id, ...zone }) => F.setDoc(id ? ref('mapZones', id) : F.doc(F.collection(db, 'mapZones')), zone)
export const deleteZone = (id) => F.deleteDoc(ref('mapZones', id))
export const saveSettings = (data) => F.setDoc(ref('siteConfig', 'settings'), data, { merge: true })
export const saveSecret = (data) => F.setDoc(ref('siteConfig', 'private'), data, { merge: true })
