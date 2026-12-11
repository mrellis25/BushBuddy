// Owner console Worker, served at owner.<your-domain> behind Cloudflare Access.
import { firebase } from './lib/google.js'
import { HttpError, json } from './lib/http.js'
import { handleOwner } from './owner-api.js'
import { discordLogin } from './auth-routes.js'

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    try {
      if (url.pathname === '/api/auth/discord' && request.method === 'POST') return await discordLogin(request, env, firebase(env))
      if (url.pathname.startsWith('/api/owner/')) return await handleOwner(request, env, firebase(env))
      if (url.pathname.startsWith('/api/')) throw new HttpError(404, 'Not found')
      return env.ASSETS.fetch(request)
    } catch (e) {
      if (!(e instanceof HttpError)) console.error(e)
      return json({ error: e instanceof HttpError ? e.message : 'Something went wrong.' }, e.status || 500)
    }
  },
}
