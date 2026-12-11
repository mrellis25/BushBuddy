// Member site Worker: static assets (SPA) plus /api/* and /media/*.
import { firebase } from './lib/google.js'
import { HttpError, json } from './lib/http.js'
import { discordLogin, getMedia, putAvatar } from './auth-routes.js'

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    try {
      if (url.pathname.startsWith('/media/')) return await getMedia(url, env)
      if (url.pathname === '/api/auth/discord' && request.method === 'POST') return await discordLogin(request, env, firebase(env))
      if (url.pathname === '/api/avatar' && request.method === 'PUT') return await putAvatar(request, env)
      if (url.pathname.startsWith('/api/')) throw new HttpError(404, 'Not found')
      return env.ASSETS.fetch(request)
    } catch (e) {
      if (!(e instanceof HttpError)) console.error(e)
      return json({ error: e instanceof HttpError ? e.message : 'Something went wrong.' }, e.status || 500)
    }
  },
}
