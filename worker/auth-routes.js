// Shared by both Workers: Discord sign-in and the media files in R2.
import { createCustomToken, verifyFirebaseToken } from './lib/google.js'
import { discordIdentity } from './lib/discord.js'
import { HttpError, IMAGE_TYPES, bearer, json, readImage } from './lib/http.js'

/** POST /api/auth/discord { code }. With a signed-in bearer token the Discord account is linked to that user. */
export async function discordLogin(request, env, fb, deps = {}) {
  const { code } = await request.json().catch(() => ({}))
  if (!code || typeof code !== 'string') throw new HttpError(400, 'Missing code.')
  const identify = deps.identify || discordIdentity
  const redirect = `${new URL(request.url).origin}/auth/discord/callback`
  const who = await identify(code, redirect, env)

  const link = await fb.get(`discordLinks/${who.id}`)
  let uid = link?.uid
  const token = bearer(request)
  if (token) {
    const me = await (deps.verify || verifyFirebaseToken)(token, env.FIREBASE_PROJECT_ID).catch(() => { throw new HttpError(401, 'Please sign in again.') })
    if (link && link.uid !== me.sub) throw new HttpError(409, 'That Discord account is already linked to another member.')
    uid = me.sub
  }
  if (!uid) uid = `discord_${who.id}`
  if (!link || link.uid !== uid) await fb.patch(`discordLinks/${who.id}`, { uid, linkedAt: Date.now() })
  return json({ token: await (deps.mint || createCustomToken)(fb.sa, uid), name: who.name })
}

export async function putAvatar(request, env, verify = verifyFirebaseToken) {
  const me = await verify(bearer(request), env.FIREBASE_PROJECT_ID).catch(() => { throw new HttpError(401, 'Please sign in again.') })
  const { body, type } = await readImage(request)
  const version = Date.now()
  await env.MEDIA.put(`avatars/${me.sub}`, body, { httpMetadata: { contentType: type } })
  return json({ url: `/media/avatars/${me.sub}?v=${version}` })
}

export async function getMedia(url, env) {
  const key = url.pathname.replace(/^\/media\//, '')
  if (!/^(avatars\/[\w-]+|logo)$/.test(key)) return new Response('Not found', { status: 404 })
  const obj = await env.MEDIA.get(key)
  if (!obj) return new Response('Not found', { status: 404 })
  return new Response(obj.body, { headers: { 'content-type': obj.httpMetadata?.contentType || 'image/png', 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' } })
}
export { IMAGE_TYPES }
