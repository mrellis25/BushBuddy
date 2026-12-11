// Invented sample data for demo mode and client previews.
import { ALL_SPECIES, REGIONS, GROWTH, DEFAULT_SETTINGS } from '@/data/isleData'

const names = ['SampleOwner', 'FernStalker', 'MossBack', 'RiverTooth', 'DuskRunner', 'ThornHide', 'AshClaw', 'ReedWader', 'CanopyKid', 'StoneCrest', 'MudSnout', 'NightFrond', 'SunSpine', 'BrambleJaw', 'TideCaller', 'PineShadow']
const DAY = 86_400_000
const now = Date.now()

export const users = names.map((name, i) => ({
  uid: `u${i}`, displayName: name, email: `${name.toLowerCase()}@example.com`,
  role: i === 0 ? 'owner' : i === 1 ? 'admin' : i < 4 ? 'moderator' : i > 13 ? 'pending' : 'member',
  favourite: ALL_SPECIES[(i * 5) % ALL_SPECIES.length], timezone: ['SAST', 'GMT', 'CET', 'EST'][i % 4],
  bio: 'Sample profile. Usually on after dinner, happy to group up.',
  createdAt: now - ((i * 7) % 13) * DAY - 3_600_000, avatarUrl: '',
}))
export const checkIns = users.slice(1, 11).map((u, i) => ({
  uid: u.uid, displayName: u.displayName, species: ALL_SPECIES[[0, 7, 7, 14, 1, 7, 8, 14, 0, 11][i]],
  region: REGIONS[[4, 4, 1, 4, 5, 7, 4, 1, 6, 5][i]], growth: GROWTH[(i * 3 + 1) % 4],
  note: i % 3 === 0 ? 'Looking for pack' : '', at: now - (i * 23 + 4) * 60_000,
}))
export const zones = [
  { id: 'z1', name: 'Home nest', type: 'circle', x: 430, y: 560, r: 90, color: '#f2c230' },
  { id: 'z2', name: 'Hunting grounds', type: 'circle', x: 650, y: 380, r: 120, color: '#e0262b' },
  { id: 'z3', name: 'Safe water', type: 'pin', x: 300, y: 330, r: 0, color: '#2bc4ec' },
]
export const settings = { ...DEFAULT_SETTINGS, announcement: 'Group night this Saturday, 20:00 SAST. Check in before you spawn.', inviteUrl: '#' }
export const secret = { mapRoomName: 'BushBuddies', mapRoomPassword: 'sample-password' }
export const audit = [
  { id: 'a1', at: now - 40 * 60_000, actor: 'SampleOwner', action: 'Promoted to moderator', target: 'RiverTooth' },
  { id: 'a2', at: now - 5 * 3_600_000, actor: 'SampleOwner', action: 'Updated announcement', target: 'Site settings' },
  { id: 'a3', at: now - DAY, actor: 'SampleOwner', action: 'Added user', target: 'PineShadow' },
  { id: 'a4', at: now - 2 * DAY, actor: 'SampleOwner', action: 'Suspended user', target: 'GrimTalon' },
  { id: 'a5', at: now - 3 * DAY, actor: 'SampleOwner', action: 'Enabled add-on', target: 'Live intel' },
]
