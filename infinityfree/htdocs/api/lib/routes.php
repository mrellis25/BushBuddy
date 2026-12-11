<?php
declare(strict_types=1);

const MODULE_KEYS = ['checkins', 'directory', 'territory', 'liveIntel'];

function session_payload(?array $u): array
{
    return ['user' => $u ? public_user($u, true) : null];
}
function owner_actor(Req $r): array
{
    $u = current_user($r, 'owner');
    return require_rank($u, 'owner', 'Owners only.');
}
function load_user(string $uid): array
{
    $u = one('SELECT * FROM users WHERE uid = ?', [$uid]);
    return $u ?: fail(404, 'User not found.');
}
function owner_count(): int
{
    return (int) one("SELECT COUNT(*) AS n FROM users WHERE role = 'owner'")['n'];
}
function new_user(string $name, ?string $email, ?string $password, string $role, ?string $discordId = null): array
{
    $uid = new_id('u');
    q('INSERT INTO users (uid, display_name, email, password_hash, role, discord_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [$uid, $name, $email, $password ? password_hash($password, PASSWORD_DEFAULT) : null, $role, $discordId, now_ms()]);
    return load_user($uid);
}
function signup_role(): string
{
    return approval_required() ? 'pending' : 'member';
}

// ---- accounts ----------------------------------------------------------------------------------------------------

function h_session(Req $r): array
{
    return session_payload(current_user($r));
}
function h_signup(Req $r): array
{
    $b = $r->json();
    $email = valid_email($b['email'] ?? '');
    $password = valid_password($b['password'] ?? '');
    $name = clean($b['name'] ?? '', 32);
    if ($name === '') {
        fail(400, 'Enter a display name.');
    }
    rate_check('signup:' . $r->ip, 5, 3_600_000);
    if (one('SELECT 1 AS x FROM users WHERE email = ?', [$email])) {
        fail(409, 'An account with that email already exists.');
    }
    rate_hit('signup:' . $r->ip);
    $u = new_user($name, $email, $password, signup_role());
    start_session($r, $u['uid'], 'member');
    return session_payload($u);
}
function h_login(Req $r): array
{
    $b = $r->json();
    $email = strtolower(trim((string) ($b['email'] ?? '')));
    $password = is_string($b['password'] ?? null) ? $b['password'] : '';
    $keys = ["login:$email", 'login-ip:' . $r->ip];
    foreach ($keys as $k) {
        rate_check($k);
    }
    $u = $email !== '' ? one('SELECT * FROM users WHERE email = ?', [$email]) : null;
    $ok = password_verify($password, $u['password_hash'] ?? DUMMY_HASH) && $u && $u['password_hash'];
    if (!$ok) {
        foreach ($keys as $k) {
            rate_hit($k);
        }
        fail(401, 'Wrong email or password.');
    }
    if ($u['role'] === 'suspended') {
        fail(403, 'This account is suspended. Contact an owner.');
    }
    foreach ($keys as $k) {
        rate_clear($k);
    }
    start_session($r, $u['uid'], 'member');
    return session_payload($u);
}
function h_logout(Req $r): array
{
    end_session($r, scope_of($r));
    return ['ok' => true];
}
function h_change_password(Req $r): array
{
    $u = require_rank(current_user($r), 'pending');
    $b = $r->json();
    if (!$u['password_hash']) {
        fail(409, 'This account signs in with Discord and has no password.');
    }
    rate_check('pw:' . $u['uid']);
    if (!password_verify((string) ($b['current'] ?? ''), $u['password_hash'])) {
        rate_hit('pw:' . $u['uid']);
        fail(401, 'Your current password is not right.');
    }
    $next = valid_password($b['next'] ?? '');
    q('UPDATE users SET password_hash = ? WHERE uid = ?', [password_hash($next, PASSWORD_DEFAULT), $u['uid']]);
    drop_sessions($u['uid'], (string) ($r->cookies[cookie_for(scope_of($r))] ?? ''));
    return ['ok' => true];
}

function h_discord_start(Req $r): array
{
    if (scope_of($r) === 'owner') {
        fail(403, 'Use email and password for the owner console.');
    }
    if (!discord_ready()) {
        fail(503, 'Discord login is not set up on this site.');
    }
    $state = bin2hex(random_bytes(16));
    $r->setCookie('bb_oauth', $state, time() + 600);
    return ['url' => 'https://discord.com/oauth2/authorize?' . http_build_query([
        'client_id' => cfg('discord')['client_id'], 'response_type' => 'code', 'scope' => 'identify',
        'redirect_uri' => redirect_uri(), 'state' => $state,
    ])];
}
function h_discord_callback(Req $r): array
{
    if (scope_of($r) === 'owner' || !discord_ready()) {
        fail(403, 'Discord login is not available here.');
    }
    $b = $r->json();
    $expected = (string) ($r->cookies['bb_oauth'] ?? '');
    $r->setCookie('bb_oauth', '', time() - 3600);
    if ($expected === '' || !is_string($b['state'] ?? null) || !hash_equals($expected, $b['state']) || !is_string($b['code'] ?? null)) {
        fail(400, 'Discord sign-in expired. Try again.');
    }
    $who = discord_identity($b['code']);
    $linked = one('SELECT * FROM users WHERE discord_id = ?', [$who['id']]);
    $me = current_user($r);
    if ($me) { // linking from a signed-in account
        if ($linked && $linked['uid'] !== $me['uid']) {
            fail(409, 'That Discord account is already linked to another member.');
        }
        q('UPDATE users SET discord_id = ? WHERE uid = ?', [$who['id'], $me['uid']]);
        return session_payload(load_user($me['uid']));
    }
    $u = $linked ?: new_user($who['name'], null, null, signup_role(), $who['id']);
    if ($u['role'] === 'suspended') {
        fail(403, 'This account is suspended. Contact an owner.');
    }
    start_session($r, $u['uid'], 'member');
    return session_payload($u);
}

function h_owner_login(Req $r): array
{
    $b = $r->json();
    $email = strtolower(trim((string) ($b['email'] ?? '')));
    $keys = ["owner:$email", 'owner-ip:' . $r->ip];
    foreach ($keys as $k) {
        rate_check($k, 5);
    }
    $u = $email !== '' ? one("SELECT * FROM users WHERE email = ? AND role = 'owner'", [$email]) : null;
    $pw = is_string($b['password'] ?? null) ? $b['password'] : '';
    $ok = password_verify($pw, $u['password_hash'] ?? DUMMY_HASH) && $u && $u['password_hash'];
    $consoleKey = (string) cfg('console_key', '');
    if ($consoleKey !== '') {
        $ok = hash_equals($consoleKey, (string) ($b['key'] ?? '')) && $ok;
    }
    if (!$ok) {
        foreach ($keys as $k) {
            rate_hit($k);
        }
        fail(401, 'Wrong email, password or console key.');
    }
    foreach ($keys as $k) {
        rate_clear($k);
    }
    start_session($r, $u['uid'], 'owner');
    audit($u, 'Signed in to owner console', 'Owner console');
    return session_payload($u);
}

// ---- profile and member features ---------------------------------------------------------------------------------

function h_profile(Req $r): array
{
    $u = require_rank(current_user($r), 'pending');
    $b = $r->json();
    $name = array_key_exists('displayName', $b) ? clean($b['displayName'], 32) : $u['display_name'];
    if ($name === '') {
        fail(400, 'Display name cannot be empty.');
    }
    q('UPDATE users SET display_name = ?, favourite = ?, timezone = ?, bio = ? WHERE uid = ?', [
        $name, clean($b['favourite'] ?? $u['favourite'], 40), clean($b['timezone'] ?? $u['timezone'], 20),
        clean($b['bio'] ?? $u['bio'], 280), $u['uid'],
    ]);
    return ['ok' => true];
}
function h_avatar(Req $r): array
{
    $u = require_rank(current_user($r), 'pending');
    [$bytes, $ext] = process_image($r->raw, 256, true);
    $url = store_image('avatars', $u['uid'], $bytes, $ext);
    q('UPDATE users SET avatar_url = ? WHERE uid = ?', [$url, $u['uid']]);
    return ['url' => $url];
}
function h_checkin(Req $r): array
{
    $u = require_rank(current_user($r), 'member');
    $b = $r->json();
    $species = clean($b['species'] ?? '', 40);
    if ($species === '') {
        fail(400, 'Pick a species.');
    }
    put('check_ins', 'uid', [
        'uid' => $u['uid'], 'species' => $species, 'growth' => clean($b['growth'] ?? '', 20), 'region' => clean($b['region'] ?? '', 30),
        'note' => clean($b['note'] ?? '', 80), 'at_ms' => now_ms(),
    ]);
    return ['ok' => true];
}
function h_checkout(Req $r, array $m): array
{
    $u = require_rank(current_user($r), 'member');
    if ($m[1] !== $u['uid']) {
        require_rank($u, 'moderator', 'Only moderators can remove other check-ins.');
    }
    q('DELETE FROM check_ins WHERE uid = ?', [$m[1]]);
    return ['ok' => true];
}
function h_review(Req $r, array $m): array
{
    $mod = require_rank(current_user($r), 'moderator');
    $target = load_user($m[1]);
    if ($target['role'] !== 'pending') {
        fail(409, 'That request was already handled.');
    }
    $ok = ($r->json()['ok'] ?? false) === true;
    q('UPDATE users SET role = ? WHERE uid = ?', [$ok ? 'member' : 'denied', $target['uid']]);
    audit($mod, $ok ? 'Approved join request' : 'Denied join request', $target['display_name']);
    return ['ok' => true];
}
function h_zone_save(Req $r): array
{
    require_rank(current_user($r), 'moderator');
    $b = $r->json();
    $name = clean($b['name'] ?? '', 40);
    $type = $b['type'] ?? '';
    $color = (string) ($b['color'] ?? '');
    if ($name === '' || !in_array($type, ['circle', 'pin'], true) || !preg_match('/^#[0-9a-f]{6}$/i', $color)) {
        fail(400, 'Zone needs a name, a type and a colour.');
    }
    $num = fn($k, $lo, $hi) => max($lo, min($hi, (int) ($b[$k] ?? 0)));
    $id = is_string($b['id'] ?? null) && preg_match('/^[\w-]{1,32}$/', $b['id']) ? $b['id'] : new_id('z');
    put('zones', 'id', ['id' => $id, 'name' => $name, 'type' => $type, 'x' => $num('x', 0, 1000), 'y' => $num('y', 0, 1000), 'r' => $num('r', 0, 300), 'color' => $color]);
    return ['id' => $id];
}
function h_zone_delete(Req $r, array $m): array
{
    require_rank(current_user($r), 'moderator');
    q('DELETE FROM zones WHERE id = ?', [$m[1]]);
    return ['ok' => true];
}

/** Validates and saves site settings. $full is true for owners. Returns the changed keys. */
function apply_settings(array $b, bool $full): array
{
    $next = [];
    if (array_key_exists('announcement', $b)) {
        $next['announcement'] = clean($b['announcement'], 500);
    }
    if (array_key_exists('inviteUrl', $b)) {
        $link = clean($b['inviteUrl'], 200);
        if ($link !== '' && !str_starts_with($link, 'https://')) {
            fail(400, 'Invite link must start with https://');
        }
        $next['inviteUrl'] = $link;
    }
    if (array_key_exists('approvalRequired', $b)) {
        $next['approvalRequired'] = $b['approvalRequired'] === true;
    }
    if ($full) {
        if (array_key_exists('siteName', $b)) {
            $next['siteName'] = clean($b['siteName'], 40);
        }
        if (array_key_exists('accent', $b)) {
            if (!is_string($b['accent']) || !preg_match('/^#[0-9a-f]{6}$/i', $b['accent'])) {
                fail(400, 'Accent must be a hex colour.');
            }
            $next['accent'] = $b['accent'];
        }
        if (isset($b['modules']) && is_array($b['modules'])) {
            $mods = kv_get('settings')['modules'] ?? [];
            foreach (MODULE_KEYS as $k) {
                if (array_key_exists($k, $b['modules'])) {
                    $mods[$k] = $b['modules'][$k] === true;
                }
            }
            $next['modules'] = $mods;
        }
    }
    if (!$next) {
        fail(400, 'Nothing to change.');
    }
    kv_set('settings', array_merge(kv_get('settings'), $next));
    return array_keys($next);
}
function h_settings(Req $r): array
{
    $u = require_rank(current_user($r), 'admin');
    $keys = apply_settings($r->json(), false);
    audit($u, 'Updated settings', implode(', ', $keys));
    return ['ok' => true];
}
function h_secret(Req $r): array
{
    $u = require_rank(current_user($r), 'admin');
    $b = $r->json();
    kv_set('secret', ['mapRoomName' => clean($b['mapRoomName'] ?? '', 40), 'mapRoomPassword' => clean($b['mapRoomPassword'] ?? '', 80)]);
    audit($u, 'Updated map room', 'Live intel');
    return ['ok' => true];
}

/** One request that returns every list the page is watching, to keep the daily hit count low. */
function h_sync(Req $r): array
{
    $u = current_user($r);
    $rank = rank_of($u);
    $loaders = [
        'users' => function () use ($rank) {
            $rows = $rank >= ROLE_RANK['moderator']
                ? all('SELECT * FROM users ORDER BY created_at DESC LIMIT 2000')
                : all("SELECT * FROM users WHERE role IN ('member','moderator','admin','owner') ORDER BY created_at DESC LIMIT 2000");
            return $rank >= 1 ? array_map('public_user', $rows) : [];
        },
        'checkIns' => fn() => $rank < 1 ? [] : array_map(fn($c) => [
            'uid' => $c['uid'], 'displayName' => $c['display_name'], 'species' => $c['species'], 'growth' => $c['growth'],
            'region' => $c['region'], 'note' => $c['note'], 'at' => (int) $c['at_ms'],
        ], all('SELECT c.*, u.display_name FROM check_ins c JOIN users u ON u.uid = c.uid ORDER BY c.at_ms DESC')),
        'zones' => fn() => $rank < 1 ? [] : array_map(fn($z) => [
            'id' => $z['id'], 'name' => $z['name'], 'type' => $z['type'], 'x' => (int) $z['x'], 'y' => (int) $z['y'], 'r' => (int) $z['r'], 'color' => $z['color'],
        ], all('SELECT * FROM zones ORDER BY name')),
        'settings' => fn() => (object) kv_get('settings'),
        'secret' => fn() => $rank < 1 ? (object) [] : (object) kv_get('secret'),
    ];
    $out = [];
    foreach (explode(',', (string) ($r->query['names'] ?? '')) as $name) {
        if (isset($loaders[$name])) {
            $out[$name] = $loaders[$name]();
        }
    }
    return $out;
}

// ---- owner console -----------------------------------------------------------------------------------------------

function h_owner_overview(Req $r): array
{
    owner_actor($r);
    $users = array_map(fn($u) => public_user($u, true), all('SELECT * FROM users ORDER BY created_at DESC LIMIT 2000'));
    $checkIns = h_sync(new Req('GET', 'sync', ['names' => 'checkIns,zones'], ['x-bb-scope' => 'owner'], $r->cookies));
    return [
        'users' => $users, 'checkIns' => $checkIns['checkIns'], 'zones' => $checkIns['zones'],
        'audit' => array_map(fn($a) => ['id' => $a['id'], 'at' => (int) $a['at_ms'], 'actor' => $a['actor'], 'action' => $a['action'], 'target' => $a['target']],
            all('SELECT * FROM audit ORDER BY at_ms DESC LIMIT 50')),
        'settings' => (object) kv_get('settings'),
    ];
}
function h_owner_add_user(Req $r): array
{
    $actor = owner_actor($r);
    $b = $r->json();
    $name = clean($b['displayName'] ?? '', 32);
    $email = valid_email($b['email'] ?? '');
    if ($name === '') {
        fail(400, 'A name and a valid email are required.');
    }
    if (!in_array($b['role'] ?? '', ASSIGNABLE, true)) {
        fail(400, 'Unknown role.');
    }
    if (one('SELECT 1 AS x FROM users WHERE email = ?', [$email])) {
        fail(409, 'An account with that email already exists.');
    }
    $temp = temp_password();
    $u = new_user($name, $email, $temp, $b['role']);
    audit($actor, 'Added user', $name);
    return ['uid' => $u['uid'], 'tempPassword' => $temp];
}
function h_owner_edit_user(Req $r, array $m): array
{
    $actor = owner_actor($r);
    $target = load_user($m[1]);
    $b = $r->json();
    $name = array_key_exists('displayName', $b) ? clean($b['displayName'], 32) : $target['display_name'];
    if ($name === '') {
        fail(400, 'Display name cannot be empty.');
    }
    $role = isset($b['role']) && is_string($b['role']) ? $b['role'] : null;
    if ($role !== null) {
        $err = guard_user_change($actor['uid'], $target, $role, false, false, owner_count());
        if ($err) {
            fail(409, $err);
        }
    }
    q('UPDATE users SET display_name = ?, favourite = ?, timezone = ?, bio = ?, role = ?, role_before_suspend = ? WHERE uid = ?', [
        $name, clean($b['favourite'] ?? $target['favourite'], 40), clean($b['timezone'] ?? $target['timezone'], 20),
        clean($b['bio'] ?? $target['bio'], 280), $role ?? $target['role'], $role !== null ? null : $target['role_before_suspend'], $target['uid'],
    ]);
    audit($actor, $role !== null && $role !== $target['role'] ? "Changed role to $role" : 'Edited profile', $target['display_name']);
    return ['ok' => true];
}
function h_owner_suspend(Req $r, array $m): array
{
    $actor = owner_actor($r);
    $target = load_user($m[1]);
    $on = ($r->json()['on'] ?? false) === true;
    $err = guard_user_change($actor['uid'], $target, null, false, $on, owner_count());
    if ($err) {
        fail(409, $err);
    }
    if ($on) {
        q("UPDATE users SET role = 'suspended', role_before_suspend = ? WHERE uid = ?", [$target['role'], $target['uid']]);
        drop_sessions($target['uid']);
        q('DELETE FROM check_ins WHERE uid = ?', [$target['uid']]);
    } else {
        q('UPDATE users SET role = ?, role_before_suspend = NULL WHERE uid = ?', [$target['role_before_suspend'] ?: 'member', $target['uid']]);
    }
    audit($actor, $on ? 'Suspended user' : 'Restored user', $target['display_name']);
    return ['ok' => true];
}
function h_owner_delete_user(Req $r, array $m): array
{
    $actor = owner_actor($r);
    $target = load_user($m[1]);
    $err = guard_user_change($actor['uid'], $target, null, true, false, owner_count());
    if ($err) {
        fail(409, $err);
    }
    drop_sessions($target['uid']);
    q('DELETE FROM check_ins WHERE uid = ?', [$target['uid']]);
    q('DELETE FROM users WHERE uid = ?', [$target['uid']]);
    remove_images('avatars', $target['uid']);
    audit($actor, 'Deleted user', $target['display_name']);
    return ['ok' => true];
}
function h_owner_reset_password(Req $r, array $m): array
{
    $actor = owner_actor($r);
    $target = load_user($m[1]);
    if (!$target['email']) {
        fail(409, 'This member signs in with Discord only and has no password.');
    }
    $temp = temp_password();
    q('UPDATE users SET password_hash = ? WHERE uid = ?', [password_hash($temp, PASSWORD_DEFAULT), $target['uid']]);
    drop_sessions($target['uid']);
    audit($actor, 'Reset password', $target['display_name']);
    return ['tempPassword' => $temp];
}
function h_owner_settings(Req $r): array
{
    $actor = owner_actor($r);
    $keys = apply_settings($r->json(), true);
    audit($actor, 'Updated settings', implode(', ', $keys));
    return ['ok' => true];
}
function h_owner_logo(Req $r): array
{
    $actor = owner_actor($r);
    [$bytes, $ext] = process_image($r->raw, 512, false);
    $url = store_image('', 'logo', $bytes, $ext);
    kv_set('settings', array_merge(kv_get('settings'), ['logoUrl' => $url]));
    audit($actor, 'Updated logo', 'Branding');
    return ['url' => $url];
}

// ---- routing -----------------------------------------------------------------------------------------------------

function route_table(): array
{
    return [
        ['GET', '#^session$#', 'h_session'],
        ['GET', '#^sync$#', 'h_sync'],
        ['POST', '#^auth/signup$#', 'h_signup'],
        ['POST', '#^auth/login$#', 'h_login'],
        ['POST', '#^auth/logout$#', 'h_logout'],
        ['POST', '#^auth/password$#', 'h_change_password'],
        ['GET', '#^auth/discord/start$#', 'h_discord_start'],
        ['POST', '#^auth/discord$#', 'h_discord_callback'],
        ['PATCH', '#^profile$#', 'h_profile'],
        ['PUT', '#^avatar$#', 'h_avatar'],
        ['POST', '#^checkin$#', 'h_checkin'],
        ['DELETE', '#^checkin/([a-z0-9]+)$#', 'h_checkout'],
        ['POST', '#^users/([a-z0-9]+)/review$#', 'h_review'],
        ['PUT', '#^zones$#', 'h_zone_save'],
        ['DELETE', '#^zones/([\w-]+)$#', 'h_zone_delete'],
        ['PATCH', '#^settings$#', 'h_settings'],
        ['PATCH', '#^secret$#', 'h_secret'],
        ['POST', '#^owner/login$#', 'h_owner_login'],
        ['GET', '#^owner/overview$#', 'h_owner_overview'],
        ['POST', '#^owner/users$#', 'h_owner_add_user'],
        ['PATCH', '#^owner/users/([a-z0-9]+)$#', 'h_owner_edit_user'],
        ['POST', '#^owner/users/([a-z0-9]+)/suspend$#', 'h_owner_suspend'],
        ['POST', '#^owner/users/([a-z0-9]+)/reset-password$#', 'h_owner_reset_password'],
        ['DELETE', '#^owner/users/([a-z0-9]+)$#', 'h_owner_delete_user'],
        ['PATCH', '#^owner/settings$#', 'h_owner_settings'],
        ['PUT', '#^owner/logo$#', 'h_owner_logo'],
    ];
}

/** Runs one request. Returns [status, data]. Cookies are queued on $r->outCookies. */
function handle(Req $r): array
{
    try {
        guard_csrf($r);
        foreach (route_table() as [$method, $pattern, $fn]) {
            if ($method === $r->method && preg_match($pattern, $r->path, $m)) {
                if (str_starts_with($r->path, 'owner/')) { // owner routes always use the owner session
                    $r->headers['x-bb-scope'] = 'owner';
                }
                return [200, $fn($r, $m)];
            }
        }
        fail(404, 'Not found.');
    } catch (HttpError $e) {
        return [$e->status, ['error' => $e->getMessage()]];
    } catch (Throwable $e) {
        error_log('Bush Buddies: ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
        return [500, ['error' => 'Something went wrong on the server.']];
    }
}
