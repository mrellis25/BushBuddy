<?php
declare(strict_types=1);

const ROLE_RANK = ['suspended' => -2, 'denied' => -1, 'pending' => 0, 'member' => 1, 'moderator' => 2, 'admin' => 3, 'owner' => 4];
const ASSIGNABLE = ['member', 'moderator', 'admin', 'owner'];
const STAFF_VISIBLE_ROLES = ['member', 'moderator', 'admin', 'owner'];

function rank_of(?array $user): int
{
    return $user ? (ROLE_RANK[$user['role']] ?? -9) : -9;
}
function require_rank(?array $user, string $role, string $message = 'You do not have permission to do that.'): array
{
    if (!$user) {
        fail(401, 'Please sign in.');
    }
    if (rank_of($user) < ROLE_RANK[$role]) {
        fail(403, $message);
    }
    return $user;
}

/** Same rules as src/lib/roles.js. Returns an error message or null. */
function guard_user_change(string $actorUid, array $target, ?string $nextRole, bool $remove, bool $suspend, int $ownerCount): ?string
{
    $losesOwner = $target['role'] === 'owner' && ($remove || $suspend || ($nextRole !== null && $nextRole !== 'owner'));
    if ($losesOwner && $ownerCount <= 1) {
        return 'The last owner cannot be removed, suspended or demoted.';
    }
    if ($target['uid'] === $actorUid && ($remove || $suspend)) {
        return 'You cannot remove or suspend your own account.';
    }
    if ($nextRole !== null && !in_array($nextRole, ASSIGNABLE, true)) {
        return 'Unknown role.';
    }
    return null;
}
