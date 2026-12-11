// Shared by the app and the Workers. firestore.rules mirrors these ranks.
export const RANK = { suspended: -2, denied: -1, pending: 0, member: 1, moderator: 2, admin: 3, owner: 4 }
export const ASSIGNABLE = ['member', 'moderator', 'admin', 'owner']
export const atLeast = (user, role) => (RANK[user?.role] ?? -9) >= RANK[role]

/** Returns an error message if the change is not allowed, otherwise null. */
export function guardUserChange({ actorId, target, nextRole, remove, suspend, ownerCount }) {
  const losesOwner = target.role === 'owner' && (remove || suspend || (nextRole && nextRole !== 'owner'))
  if (losesOwner && ownerCount <= 1) return 'The last owner cannot be removed, suspended or demoted.'
  if (target.uid === actorId && (remove || suspend)) return 'You cannot remove or suspend your own account.'
  if (nextRole && !ASSIGNABLE.includes(nextRole)) return 'Unknown role.'
  return null
}
