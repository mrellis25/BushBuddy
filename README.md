# Bush Buddies

Community site for a The Isle: Evrima Discord. Two apps and two Cloudflare Workers:

| Part | What it is | Where it runs |
|---|---|---|
| Member site (`src/`) | Check-in board, directory, profiles, map, staff tools | `bush-buddies` Worker (`wrangler.jsonc`) |
| Owner console (`owner-app/`) | Separate build and login for owners: analytics, add/remove users, promote/demote, branding, add-on switches, audit log | `bush-buddies-owner` Worker (`wrangler.owner.jsonc`) at `owner.<domain>`, behind Cloudflare Access |
| Workers (`worker/`) | Discord sign-in, avatar and logo storage (R2), the owner API | Cloudflare |
| Data and logins | Firebase Auth + Firestore (`firestore.rules`) | Firebase |

Owner actions run only in the owner Worker. It checks the Cloudflare Access login, then the user's `owner` role in Firestore, on every call. Firestore rules block clients from granting roles, so hiding a button is never the only protection.

## Try it without any accounts
```bash
npm install
npm run demo         # member site with sample data, http://localhost:5173
npm run demo:owner   # owner console, http://localhost:5174
```
Switch persona with `?as=owner`, `?as=moderator`, `?as=member` or `?as=pending`. Demo code is swapped in at build time and is not in production builds.

## Go live
1. **Firebase** (Spark plan is enough, no Cloud Functions are used)
   - Create a project. Enable Authentication → Email/Password, and Firestore.
   - Add a Web app and copy its config into `.env` (copy `.env.example`).
   - Authentication → Settings → Authorized domains: add your domain and `owner.<domain>`.
   - Project settings → Service accounts → Generate new private key (keep this file private).
   - Put your project ID in `.firebaserc`, run `npx firebase-tools login`, then `npm run deploy:rules` to publish `firestore.rules`. (Or paste the file into Firestore → Rules in the console.)
2. **Discord**: developer portal → New application → OAuth2. Copy the client ID and secret. Add redirects `https://<domain>/auth/discord/callback` and `https://owner.<domain>/auth/discord/callback`.
3. **Cloudflare** (`npx wrangler login`)
   - `npx wrangler r2 bucket create bush-buddies-media`
   - Put your real values in the `vars` of both wrangler files (marked `YOUR_...`).
   - Secrets for the member Worker: `npx wrangler secret put DISCORD_CLIENT_SECRET` and `npx wrangler secret put FIREBASE_SERVICE_ACCOUNT` (paste the key file contents).
   - Same two for the owner Worker, adding `-c wrangler.owner.jsonc`, plus `FIREBASE_API_KEY` (the web API key) so invited users get a set-password email.
   - `npm run deploy` then `npm run deploy:owner`. Attach `<domain>` and `owner.<domain>` to the Workers (dashboard → Settings → Domains).
4. **Cloudflare Access** (Zero Trust → Access → Applications → Self-hosted): protect `owner.<domain>` with a policy that allows only your owners' emails. Copy the application's AUD tag and your team name into `ACCESS_AUD` and `ACCESS_TEAM`, then redeploy the owner Worker. Without these the owner API refuses every request.
5. **First owner**: sign up on the member site, then in the Firestore console set `users/<your-uid>.role` to `owner`. After that, owners manage everyone from the console. The app never lets a client grant `owner`.
6. Open the owner console → Content → Publish changes once, so the settings document exists.

## Branding
Colours, name and logo: `src/theme/theme.config.js` and `public/logo.png`. Owners can also change the accent colour, site name and logo live in the console. Replace `public/gateway-map.svg` with a square map image of the real island.

## Roles
| | pending | member | moderator | admin | owner |
|---|---|---|---|---|---|
| Edit own profile | yes | yes | yes | yes | yes |
| Directory, maps, check in | | yes | yes | yes | yes |
| Approve or deny joins, edit zones, remove check-ins | | | yes | yes | yes |
| Announcement, invite link, map room password | | | | yes | yes |
| Owner console: add, remove, suspend, promote, demote, branding, add-ons, audit log | | | | | yes |

The last owner cannot be demoted, suspended or deleted, and nobody can suspend or delete themselves. Deleting is permanent, so suspend first.

## Tests
`npm test` covers the owner API (permissions, role changes, safeguards, audit log), Discord sign-in linking, settings validation and the Firestore encoding.

## Not yet run against live services
The Workers are unit tested with fakes and bundle with `wrangler deploy --dry-run`. The Firestore rules, Discord sign-in, Access and R2 uploads have not been exercised against real Firebase, Discord or Cloudflare, so do a full pass on a test project first.

## Layout
```
src/                member app (pages, components, theme, data layer)
  lib/api/          firebase.js (live) and demo.js + sample.js (preview)
owner-app/          owner console
worker/             app.js, owner.js, owner-api.js, auth-routes.js, lib/
tests/              worker.test.js
firestore.rules     security rules
wrangler.jsonc  wrangler.owner.jsonc
```

