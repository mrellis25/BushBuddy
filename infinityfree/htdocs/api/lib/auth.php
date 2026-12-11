<?php
declare(strict_types=1);

const DUMMY_HASH = '$2y$10$4.IbJj2ExVwZSLMjQzbDGucvJqBRc28pWt5yr.Zc.ua8RKb2Q07Ba';

function scope_of(Req $r): string
{
    return $r->header('x-bb-scope') === 'owner' ? 'owner' : 'member';
}
function cookie_for(string $scope): string
{
    return $scope === 'owner' ? 'bb_owner' : 'bb_session';
}

/** Requests that change anything must carry our header, and any Origin must be this site. */
function guard_csrf(Req $r): void
{
    if ($r->method === 'GET' || $r->method === 'HEAD') {
        return;
    }
    if ($r->header('x-bb') !== '1') {
        fail(403, 'Blocked request.');
    }
    $origin = $r->header('origin');
    if ($origin !== null && $origin !== '' && $origin !== 'null') {
        // Same-site means the Origin matches the address the request was sent to (or the configured site address).
        $from = (string) parse_url($origin, PHP_URL_HOST);
        $sent = (string) parse_url('//' . ($r->header('host') ?? ''), PHP_URL_HOST);
        $site = (string) parse_url((string) cfg('site_url'), PHP_URL_HOST);
        if ($from === '' || (strcasecmp($from, $site) !== 0 && ($sent === '' || strcasecmp($from, $sent) !== 0))) {
            fail(403, 'Blocked request.');
        }
    }
}

function current_user(Req $r, ?string $scope = null): ?array
{
    $scope ??= scope_of($r);
    if (array_key_exists($scope, $r->memo)) {
        return $r->memo[$scope];
    }
    $user = null;
    $token = $r->cookies[cookie_for($scope)] ?? '';
    if (is_string($token) && preg_match('/^[a-f0-9]{64}$/', $token)) {
        $user = one('SELECT u.* FROM sessions s JOIN users u ON u.uid = s.uid WHERE s.token_hash = ? AND s.scope = ? AND s.expires_at > ?',
            [hash('sha256', $token), $scope, now_ms()]);
        if ($user && $scope === 'owner' && $user['role'] !== 'owner') {
            $user = null; // demoted since the session started
        }
        if ($user && $user['role'] === 'suspended') {
            $user = null;
        }
    }
    return $r->memo[$scope] = $user;
}

function start_session(Req $r, string $uid, string $scope): void
{
    $token = bin2hex(random_bytes(32));
    $ttl = $scope === 'owner' ? (int) cfg('owner_session_hours', 8) * 3_600_000 : (int) cfg('session_days', 30) * 86_400_000;
    q('INSERT INTO sessions (token_hash, uid, scope, created_at, expires_at) VALUES (?, ?, ?, ?, ?)',
        [hash('sha256', $token), $uid, $scope, now_ms(), now_ms() + $ttl]);
    $r->setCookie(cookie_for($scope), $token, (int) ((now_ms() + $ttl) / 1000), $scope === 'owner' ? 'Strict' : 'Lax');
    unset($r->memo[$scope]);
    if (random_int(1, 40) === 1) {
        q('DELETE FROM sessions WHERE expires_at < ?', [now_ms()]);
    }
}
function end_session(Req $r, string $scope): void
{
    $token = $r->cookies[cookie_for($scope)] ?? '';
    if (is_string($token) && $token !== '') {
        q('DELETE FROM sessions WHERE token_hash = ?', [hash('sha256', $token)]);
    }
    $r->setCookie(cookie_for($scope), '', time() - 3600);
    unset($r->memo[$scope]);
}
function drop_sessions(string $uid, ?string $exceptToken = null): void
{
    if ($exceptToken) {
        q('DELETE FROM sessions WHERE uid = ? AND token_hash <> ?', [$uid, hash('sha256', $exceptToken)]);
    } else {
        q('DELETE FROM sessions WHERE uid = ?', [$uid]);
    }
}

function valid_password(mixed $p): string
{
    if (!is_string($p) || mb_strlen($p) < 8 || strlen($p) > 200) {
        fail(400, 'Password must be at least 8 characters.');
    }
    return $p;
}
function valid_email(mixed $e): string
{
    $e = strtolower(trim((string) $e));
    if (!filter_var($e, FILTER_VALIDATE_EMAIL) || strlen($e) > 190) {
        fail(400, 'Enter a valid email address.');
    }
    return $e;
}
function temp_password(): string
{
    $alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    $out = '';
    for ($i = 0; $i < 12; $i++) {
        $out .= $alphabet[random_int(0, strlen($alphabet) - 1)];
    }
    return $out;
}

function public_user(array $u, bool $withEmail = false): array
{
    $out = [
        'uid' => $u['uid'], 'displayName' => $u['display_name'], 'role' => $u['role'], 'favourite' => $u['favourite'],
        'timezone' => $u['timezone'], 'bio' => $u['bio'], 'avatarUrl' => $u['avatar_url'], 'createdAt' => (int) $u['created_at'],
    ];
    return $withEmail ? $out + ['email' => $u['email'] ?? ''] : $out;
}

// ---- site settings and audit -------------------------------------------------------------------------------------

function kv_get(string $key): array
{
    $row = one('SELECT v FROM kv WHERE k = ?', [$key]);
    $d = $row ? json_decode($row['v'], true) : [];
    return is_array($d) ? $d : [];
}
function kv_set(string $key, array $value): void
{
    put('kv', 'k', ['k' => $key, 'v' => json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)]);
}
function approval_required(): bool
{
    return (kv_get('settings')['approvalRequired'] ?? true) !== false;
}
function audit(array $actor, string $action, string $target): void
{
    q('INSERT INTO audit (id, at_ms, actor, actor_uid, action, target) VALUES (?, ?, ?, ?, ?, ?)',
        [new_id(), now_ms(), $actor['display_name'], $actor['uid'], mb_substr($action, 0, 80), mb_substr($target, 0, 120)]);
}
