// Firebase Admin features over REST, using only WebCrypto so it runs on Workers.
import { encode, toFields, fromDoc, fromFields } from './fs.js'

const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const enc = (o) => b64url(new TextEncoder().encode(JSON.stringify(o)))
const decodePart = (s) => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))))

async function importKey(pem) {
  const body = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')
  return crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(body), (c) => c.charCodeAt(0)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
}
async function signJwt(sa, claims) {
  const head = `${enc({ alg: 'RS256', typ: 'JWT' })}.${enc(claims)}`
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', await importKey(sa.private_key), new TextEncoder().encode(head))
  return `${head}.${b64url(sig)}`
}

export async function verifyWithJwks(token, jwksUrl, check) {
  const [h, p, s] = token.split('.')
  if (!s) throw new Error('Malformed token')
  const header = decodePart(h), payload = decodePart(p)
  const { keys } = await (await fetch(jwksUrl, { cf: { cacheTtl: 3600 } })).json()
  const jwk = keys.find((k) => k.kid === header.kid)
  if (!jwk || header.alg !== 'RS256') throw new Error('Unknown signing key')
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)), new TextEncoder().encode(`${h}.${p}`))
  if (!ok) throw new Error('Bad signature')
  if (payload.exp * 1000 < Date.now()) throw new Error('Token expired')
  check(payload)
  return payload
}

export const verifyFirebaseToken = (token, projectId) =>
  verifyWithJwks(token, 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com', (p) => {
    if (p.aud !== projectId || p.iss !== `https://securetoken.google.com/${projectId}` || !p.sub) throw new Error('Wrong project')
  })

export const verifyAccessToken = (token, { team, aud }) =>
  verifyWithJwks(token, `https://${team}.cloudflareaccess.com/cdn-cgi/access/certs`, (p) => {
    if (![].concat(p.aud).includes(aud) || p.iss !== `https://${team}.cloudflareaccess.com`) throw new Error('Wrong Access application')
  })

export async function createCustomToken(sa, uid) {
  const now = Math.floor(Date.now() / 1000)
  return signJwt(sa, {
    iss: sa.client_email, sub: sa.client_email, uid, iat: now, exp: now + 3000,
    aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit',
  })
}

/** Firebase client bound to one project and service account. */
export function firebase(env, fetcher = fetch) {
  const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT)
  const project = env.FIREBASE_PROJECT_ID
  const root = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`
  let cached
  const bearer = async () => {
    if (cached && cached.exp > Date.now()) return cached.token
    const now = Math.floor(Date.now() / 1000)
    const assertion = await signJwt(sa, { iss: sa.client_email, scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/identitytoolkit', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })
    const res = await fetcher('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) })
    const { access_token } = await res.json()
    if (!access_token) throw new Error('Could not authorise with Google')
    cached = { token: access_token, exp: Date.now() + 3_000_000 }
    return access_token
  }
  const call = async (url, init = {}) => {
    const res = await fetcher(url, { ...init, headers: { authorization: `Bearer ${await bearer()}`, 'content-type': 'application/json' } })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(body.error?.message || `Google API ${res.status}`)
    return body
  }
  const mask = (keys) => keys.map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&')

  return {
    sa,
    async get(path) {
      const res = await fetcher(`${root}/${path}`, { headers: { authorization: `Bearer ${await bearer()}` } })
      if (res.status === 404) return null
      if (!res.ok) throw new Error(`Firestore ${res.status}`)
      return fromDoc(await res.json())
    },
    /** Merge: only the given top-level keys are written. */
    async patch(path, data) {
      const keys = Object.keys(data)
      await call(`${root}/${path}?${mask(keys)}`, { method: 'PATCH', body: JSON.stringify({ fields: toFields(data) }) })
    },
    async add(collection, data) {
      return call(`${root}/${collection}`, { method: 'POST', body: JSON.stringify({ fields: toFields(data) }) })
    },
    async del(path) {
      await call(`${root}/${path}`, { method: 'DELETE' })
    },
    where: (collection, field, value) => call(`${root}:runQuery`, { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId: collection }], where: { fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: encode(value) } } } }) })
      .then((rows) => rows.filter((r) => r.document).map((r) => fromDoc(r.document))),
    recent: (collection, field, limit = 50) => call(`${root}:runQuery`, { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId: collection }], orderBy: [{ field: { fieldPath: field }, direction: 'DESCENDING' }], limit } }) })
      .then((rows) => rows.filter((r) => r.document).map((r) => fromDoc(r.document))),
    /** Map of uid -> email from users/{uid}/private/account. */
    emails: () => call(`${root}:runQuery`, { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'private', allDescendants: true }], limit: 1000 } }) })
      .then((rows) => Object.fromEntries(rows.filter((r) => r.document).map((r) => [r.document.name.split('/')[6], fromFields(r.document.fields).email]))),
    list: (collection, limit = 500) => call(`${root}:runQuery`, { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId: collection }], limit } }) })
      .then((rows) => rows.filter((r) => r.document).map((r) => fromDoc(r.document))),
    auth: {
      create: (body) => call(`https://identitytoolkit.googleapis.com/v1/projects/${project}/accounts`, { method: 'POST', body: JSON.stringify(body) }),
      update: (body) => call(`https://identitytoolkit.googleapis.com/v1/projects/${project}/accounts:update`, { method: 'POST', body: JSON.stringify(body) }),
      remove: (localId) => call(`https://identitytoolkit.googleapis.com/v1/projects/${project}/accounts:delete`, { method: 'POST', body: JSON.stringify({ localId }) }),
      /** Emails the user a "set your password" link. Needs the web API key. */
      async invite(email) {
        if (!env.FIREBASE_API_KEY) return
        await fetcher(`https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${env.FIREBASE_API_KEY}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ requestType: 'PASSWORD_RESET', email }) })
      },
    },
    fromFields,
  }
}
