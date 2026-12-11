import { test } from 'node:test'
import assert from 'node:assert/strict'
import { encode, decode, toFields, fromFields } from '../worker/lib/fs.js'
import { handleOwner } from '../worker/owner-api.js'
import { discordLogin } from '../worker/auth-routes.js'
import { guardUserChange } from '../src/lib/roles.js'
import { buildStats } from '../src/lib/stats.js'

function fakeFirebase(seed = {}) {
  const db = new Map(Object.entries(seed))
  const calls = { authUpdate: [], authRemove: [], invites: [] }
  const direct = (c) => [...db].filter(([p]) => p.split('/').length === 2 && p.startsWith(c + '/')).map(([p, d]) => ({ ...d, id: p.split('/')[1] }))
  return {
    db, calls, sa: { client_email: 'x' },
    get: async (p) => (db.has(p) ? { ...db.get(p), id: p.split('/').pop() } : null),
    patch: async (p, d) => db.set(p, { ...(db.get(p) || {}), ...d }),
    add: async (c, d) => db.set(`${c}/${crypto.randomUUID()}`, d),
    del: async (p) => db.delete(p),
    list: async (c) => direct(c),
    where: async (c, f, v) => direct(c).filter((d) => d[f] === v),
    recent: async (c) => direct(c).sort((a, b) => b.at - a.at),
    emails: async () => Object.fromEntries([...db].filter(([p]) => p.endsWith('/private/account')).map(([p, d]) => [p.split('/')[1], d.email])),
    auth: {
      create: async () => ({ localId: 'new1' }),
      update: async (b) => calls.authUpdate.push(b),
      remove: async (id) => calls.authRemove.push(id),
      invite: async (e) => calls.invites.push(e),
    },
  }
}
const people = () => ({
  'users/o1': { displayName: 'Boss', role: 'owner' },
  'users/m1': { displayName: 'Member', role: 'member' },
  'users/pt': { displayName: 'Peter', role: 'member' },
})
const env = { ALLOW_NO_ACCESS: 'true', FIREBASE_PROJECT_ID: 'p' }
const as = (sub) => ({ verifyFirebase: async () => ({ sub }) })
const req = (path, method = 'GET', body) => new Request(`https://owner.test/api/owner/${path}`, { method, headers: { authorization: 'Bearer t', 'content-type': 'application/json' }, body: body && JSON.stringify(body) })
const status = (p) => p.then((r) => r.status, (e) => e.status)

test('firestore encoding round-trips', () => {
  const v = { a: 'x', b: 3, c: 1.5, d: true, e: ['q', 2], f: { g: null } }
  assert.deepEqual(fromFields(toFields(v)), v)
  assert.deepEqual(encode(4), { integerValue: '4' })
  assert.equal(decode({ timestampValue: '2026-01-01T00:00:00Z' }), Date.parse('2026-01-01T00:00:00Z'))
})

test('role guard protects the last owner and yourself', () => {
  const owner = { uid: 'o1', role: 'owner' }
  assert.match(guardUserChange({ actorId: 'o1', target: owner, nextRole: 'admin', ownerCount: 1 }), /last owner/)
  assert.equal(guardUserChange({ actorId: 'o1', target: owner, nextRole: 'admin', ownerCount: 2 }), null)
  assert.match(guardUserChange({ actorId: 'o1', target: { uid: 'o1', role: 'admin' }, remove: true, ownerCount: 2 }), /own account/)
  assert.match(guardUserChange({ actorId: 'o1', target: { uid: 'x', role: 'member' }, nextRole: 'king', ownerCount: 2 }), /Unknown/)
})

test('owner API refuses non-owners and bad sessions', async () => {
  const fb = fakeFirebase(people())
  assert.equal(await status(handleOwner(req('overview'), env, fb, as('m1'))), 403)
  assert.equal(await status(handleOwner(req('overview'), env, fb, { verifyFirebase: async () => { throw new Error('bad') } })), 401)
  assert.equal(await status(handleOwner(req('overview'), { ...env, ALLOW_NO_ACCESS: 'false', ACCESS_TEAM: 't', ACCESS_AUD: 'a' }, fb, { ...as('o1'), verifyAccess: async () => { throw new Error('no') } })), 403)
  assert.equal((await handleOwner(req('overview'), env, fb, as('o1'))).status, 200)
})

test('promote, demote and audit', async () => {
  const fb = fakeFirebase(people())
  await handleOwner(req('users/m1', 'PATCH', { role: 'moderator' }), env, fb, as('o1'))
  assert.equal(fb.db.get('users/m1').role, 'moderator')
  assert.ok([...fb.db].some(([p, d]) => p.startsWith('auditLog/') && d.action === 'Changed role to moderator' && d.target === 'Member'))
  assert.equal(await status(handleOwner(req('users/o1', 'PATCH', { role: 'admin' }), env, fb, as('o1'))), 409) // last owner
  assert.equal(await status(handleOwner(req('users/m1', 'PATCH', { role: 'god' }), env, fb, as('o1'))), 409)
})

test('suspend, restore and delete', async () => {
  const fb = fakeFirebase({ ...people(), 'checkIns/m1': { species: 'Troodon' }, 'discordLinks/77': { uid: 'm1' }, 'users/m1/private/account': { email: 'a@b.co' } })
  await handleOwner(req('users/m1/suspend', 'POST', { on: true }), env, fb, as('o1'))
  assert.equal(fb.db.get('users/m1').role, 'suspended')
  assert.equal(fb.calls.authUpdate[0].disableUser, true)
  assert.ok(!fb.db.has('checkIns/m1'))
  await handleOwner(req('users/m1/suspend', 'POST', { on: false }), env, fb, as('o1'))
  assert.equal(fb.db.get('users/m1').role, 'member')
  await handleOwner(req('users/m1', 'DELETE'), env, fb, as('o1'))
  assert.ok(!fb.db.has('users/m1') && !fb.db.has('discordLinks/77') && !fb.db.has('users/m1/private/account'))
  assert.deepEqual(fb.calls.authRemove, ['m1'])
  assert.equal(await status(handleOwner(req('users/o1', 'DELETE'), env, fb, as('o1'))), 409)
})

test('add user creates the account, profile and invite', async () => {
  const fb = fakeFirebase(people())
  await handleOwner(req('users', 'POST', { displayName: 'Fern', email: 'Fern@Example.com', role: 'member' }), env, fb, as('o1'))
  assert.equal(fb.db.get('users/new1').role, 'member')
  assert.equal(fb.db.get('users/new1/private/account').email, 'fern@example.com')
  assert.deepEqual(fb.calls.invites, ['fern@example.com'])
  assert.equal(await status(handleOwner(req('users', 'POST', { displayName: 'X', email: 'nope', role: 'member' }), env, fb, as('o1'))), 400)
})

test('settings are validated and modules merge', async () => {
  const fb = fakeFirebase(people())
  assert.equal(await status(handleOwner(req('settings', 'PATCH', { accent: 'red' }), env, fb, as('o1'))), 400)
  assert.equal(await status(handleOwner(req('settings', 'PATCH', { inviteUrl: 'javascript:alert(1)' }), env, fb, as('o1'))), 400)
  await handleOwner(req('settings', 'PATCH', { modules: { liveIntel: false, bogus: true } }), env, fb, as('o1'))
  const s = fb.db.get('siteConfig/settings')
  assert.equal(s.modules.liveIntel, false)
  assert.equal(s.modules.checkins, true)
  assert.ok(!('bogus' in s.modules))
})

test('discord login creates, reuses and links accounts', async () => {
  const fb = fakeFirebase({ 'discordLinks/9': { uid: 'u9' } })
  const deps = { identify: async (code) => ({ id: code, name: 'Dino' }), mint: async (_, uid) => `tok:${uid}`, verify: async () => ({ sub: 'me1' }) }
  const call = (code, headers = {}) => discordLogin(new Request('https://x.test/api/auth/discord', { method: 'POST', headers, body: JSON.stringify({ code }) }), env, fb, deps).then((r) => r.json())
  assert.equal((await call('5')).token, 'tok:discord_5')
  assert.equal(fb.db.get('discordLinks/5').uid, 'discord_5')
  assert.equal((await call('9')).token, 'tok:u9')
  await assert.rejects(call('9', { authorization: 'Bearer t' }), /already linked/)
  assert.equal((await call('6', { authorization: 'Bearer t' })).token, 'tok:me1')
  assert.equal(fb.db.get('discordLinks/6').uid, 'me1')
})

test('stats count sign-ups and tallies', () => {
  const now = Date.now()
  const s = buildStats([{ role: 'member', createdAt: now - 1000 }, { role: 'pending', createdAt: now - 1000 }], [{ species: 'Troodon', region: 'East' }, { species: 'Troodon', region: 'West' }], now)
  assert.equal(s.pending, 1); assert.equal(s.members, 1); assert.deepEqual(s.species[0], ['Troodon', 2])
  assert.equal(s.signups.at(-1).value, 2)
})
