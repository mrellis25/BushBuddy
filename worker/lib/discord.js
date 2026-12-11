import { HttpError } from './http.js'

/** Exchanges an OAuth code for the Discord account behind it (identify scope only). */
export async function discordIdentity(code, redirectUri, env, fetcher = fetch) {
  const tokenRes = await fetcher('https://discord.com/api/oauth2/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.DISCORD_CLIENT_ID, client_secret: env.DISCORD_CLIENT_SECRET, grant_type: 'authorization_code', code, redirect_uri: redirectUri }),
  })
  if (!tokenRes.ok) throw new HttpError(400, 'Discord rejected the sign-in. Try again.')
  const { access_token } = await tokenRes.json()
  const me = await fetcher('https://discord.com/api/users/@me', { headers: { authorization: `Bearer ${access_token}` } })
  if (!me.ok) throw new HttpError(502, 'Could not read your Discord profile.')
  const u = await me.json()
  return { id: u.id, name: u.global_name || u.username }
}
