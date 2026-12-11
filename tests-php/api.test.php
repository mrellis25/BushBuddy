<?php
// Run: php tests-php/api.test.php
declare(strict_types=1);
$root = dirname(__DIR__) . '/infinityfree/htdocs/api/lib/';
foreach (['core', 'schema', 'roles', 'auth', 'images', 'discord', 'routes'] as $l) {
    require $root . "$l.php";
}

$tmp = sys_get_temp_dir() . '/bb-test-' . getmypid();
@mkdir($tmp . '/uploads', 0755, true);
$passed = 0; $failed = 0; $jars = [];

function reset_world(array $extra = []): void
{
    global $tmp, $jars;
    static $n = 0;
    $n++; // a fresh file per test; the old connection is simply abandoned
    $db = getenv('BB_TEST_MYSQL')
        ? ['host' => '127.0.0.1', 'port' => 3307, 'name' => 'if0_test', 'user' => 'bb', 'pass' => 'bbpass']
        : ['driver' => 'sqlite', 'path' => "$tmp/db-$n.sqlite"];
    $GLOBALS['BB_CONFIG'] = array_merge([
        'db' => $db, 'site_url' => 'https://bb.test', 'upload_dir' => "$tmp/uploads",
        'discord' => ['client_id' => 'cid', 'client_secret' => 'sec'], 'console_key' => '', 'session_days' => 30, 'owner_session_hours' => 8,
    ], $extra);
    unset($GLOBALS['BB_HTTP']);
    $jars = [];
    if (getenv('BB_TEST_MYSQL')) {
        foreach (schema_tables() as $t) { db()->exec("DROP TABLE IF EXISTS $t"); }
    }
    install_schema();
}
/** One request as a named browser, with its own cookie jar. */
function call(string $who, string $method, string $path, ?array $body = null, array $o = []): array
{
    global $jars;
    $raw = $o['raw'] ?? ($body === null ? '' : json_encode($body));
    $headers = ['x-bb' => '1', 'x-bb-scope' => $o['scope'] ?? 'member'] + ($o['headers'] ?? []);
    if (($o['noheader'] ?? false)) {
        unset($headers['x-bb']);
    }
    $req = new Req($method, $path, $o['query'] ?? [], $headers, $jars[$who] ?? [], $raw, $o['ip'] ?? '10.0.0.1');
    [$status, $data] = handle($req);
    foreach ($req->outCookies as [$name, $value, $opt]) {
        if ($value === '') {
            unset($jars[$who][$name]);
        } else {
            $jars[$who][$name] = $value;
        }
    }
    return [$status, json_decode(json_encode($data), true), $req];
}
function ok(bool $cond, string $label): void
{
    global $passed, $failed;
    if ($cond) { $passed++; return; }
    $failed++;
    echo "  FAIL: $label\n";
}
function eq(mixed $a, mixed $b, string $label): void
{
    ok($a === $b, $label . ' (got ' . json_encode($a) . ', want ' . json_encode($b) . ')');
}
function test(string $name, callable $fn): void
{
    echo "- $name\n";
    reset_world();
    try { $fn(); } catch (Throwable $e) { global $failed; $failed++; echo '  ERROR: ' . $e->getMessage() . ' @ ' . basename($e->getFile()) . ':' . $e->getLine() . "\n"; }
}
function seed_owner(string $email = 'boss@x.co', string $pw = 'bosspassword'): array
{
    return new_user('Boss', $email, $pw, 'owner');
}
function seed(string $name, string $role, string $pw = 'password123'): array
{
    return new_user($name, strtolower($name) . '@x.co', $pw, $role);
}
function login(string $who, string $email, string $pw = 'password123'): array
{
    return call($who, 'POST', 'auth/login', ['email' => $email, 'password' => $pw]);
}
function owner_login(string $who = 'owner'): array
{
    return call($who, 'POST', 'owner/login', ['email' => 'boss@x.co', 'password' => 'bosspassword'], ['scope' => 'owner']);
}
function oc(string $method, string $path, ?array $body = null, array $o = []): array
{
    return call('owner', $method, $path, $body, ['scope' => 'owner'] + $o);
}

test('signup, session, logout', function () {
    [$s, $d] = call('a', 'POST', 'auth/signup', ['email' => 'New@X.co', 'password' => 'longenough', 'name' => 'Newbie']);
    eq($s, 200, 'signup ok'); eq($d['user']['role'], 'pending', 'starts pending'); eq($d['user']['email'], 'new@x.co', 'email lowercased');
    [, $d] = call('a', 'GET', 'session'); eq($d['user']['displayName'], 'Newbie', 'session survives');
    call('a', 'POST', 'auth/logout');
    [, $d] = call('a', 'GET', 'session'); eq($d['user'], null, 'logged out');
    [$s] = call('b', 'POST', 'auth/signup', ['email' => 'new@x.co', 'password' => 'longenough', 'name' => 'Dup']); eq($s, 409, 'duplicate email');
    [$s] = call('b', 'POST', 'auth/signup', ['email' => 'bad', 'password' => 'longenough', 'name' => 'X']); eq($s, 400, 'bad email');
    [$s] = call('b', 'POST', 'auth/signup', ['email' => 'ok@x.co', 'password' => 'short', 'name' => 'X']); eq($s, 400, 'short password');
});

test('approval setting controls the starting role', function () {
    kv_set('settings', ['approvalRequired' => false]);
    [, $d] = call('a', 'POST', 'auth/signup', ['email' => 'a@x.co', 'password' => 'longenough', 'name' => 'A']);
    eq($d['user']['role'], 'member', 'member when approval is off');
});

test('login limits and suspended accounts', function () {
    seed('Bob', 'member');
    for ($i = 0; $i < 8; $i++) { [$s] = login('x', 'bob@x.co', 'wrongpassword'); eq($s, 401, "bad login $i"); }
    [$s] = login('x', 'bob@x.co'); eq($s, 429, 'locked out after 8 failures');
    [$s] = call('y', 'POST', 'auth/login', ['email' => 'nobody@x.co', 'password' => 'whatever123'], ['ip' => '10.9.9.9']); eq($s, 401, 'unknown email looks the same');
    reset_world(); $u = seed('Sue', 'suspended'); [$s] = login('z', 'sue@x.co'); eq($s, 403, 'suspended cannot log in');
});

test('csrf header and foreign origins are refused', function () {
    seed('Bob', 'member');
    [$s] = call('a', 'POST', 'auth/login', ['email' => 'bob@x.co', 'password' => 'password123'], ['noheader' => true]); eq($s, 403, 'missing header');
    [$s] = call('a', 'POST', 'auth/login', ['email' => 'bob@x.co', 'password' => 'password123'], ['headers' => ['origin' => 'https://evil.test']]); eq($s, 403, 'foreign origin');
    [$s] = call('a', 'POST', 'auth/login', ['email' => 'bob@x.co', 'password' => 'password123'], ['headers' => ['origin' => 'https://bb.test']]); eq($s, 200, 'own origin');
    [$s] = call('a', 'POST', 'auth/login', ['email' => 'bob@x.co', 'password' => 'password123'], ['headers' => ['origin' => 'https://www.bb.test', 'host' => 'www.bb.test']]); eq($s, 200, 'origin matching the Host header');
    [$s] = call('a', 'POST', 'auth/login', ['email' => 'bob@x.co', 'password' => 'password123'], ['headers' => ['origin' => 'https://evil.test', 'host' => 'bb.test']]); eq($s, 403, 'foreign origin with our Host');
});

test('data visibility by role', function () {
    $p = seed('Pen', 'pending'); seed('Mem', 'member'); seed('Mod', 'moderator');
    kv_set('secret', ['mapRoomName' => 'Room', 'mapRoomPassword' => 'pw']);
    login('pen', 'pen@x.co'); login('mem', 'mem@x.co'); login('mod', 'mod@x.co');
    [, $d] = call('pen', 'GET', 'sync', null, ['query' => ['names' => 'users,checkIns,zones,secret,settings']]);
    eq($d['users'], [], 'pending sees no users'); eq($d['secret'], [], 'pending sees no secret');
    [, $d] = call('mem', 'GET', 'sync', null, ['query' => ['names' => 'users,secret']]);
    eq(count($d['users']), 2, 'member sees members only (not pending)'); eq($d['secret']['mapRoomName'], 'Room', 'member sees map room');
    [, $d] = call('mod', 'GET', 'sync', null, ['query' => ['names' => 'users']]); eq(count($d['users']), 3, 'moderator sees everyone');
    [, $d] = call('anon', 'GET', 'sync', null, ['query' => ['names' => 'users,settings']]); eq($d['users'], [], 'signed-out sees no users'); ok(isset($d['settings']), 'settings are public');
    ok(!array_key_exists('email', $d['users'][0] ?? []), 'no emails in lists');
});

test('check-ins, approvals and zones need the right rank', function () {
    $pen = seed('Pen', 'pending'); $mem = seed('Mem', 'member'); seed('Mod', 'moderator');
    login('pen', 'pen@x.co'); login('mem', 'mem@x.co'); login('mod', 'mod@x.co');
    [$s] = call('pen', 'POST', 'checkin', ['species' => 'Troodon']); eq($s, 403, 'pending cannot check in');
    [$s] = call('mem', 'POST', 'checkin', ['species' => 'Troodon', 'growth' => 'Adult', 'region' => 'East', 'note' => 'hi']); eq($s, 200, 'member checks in');
    [$s] = call('mem', 'POST', 'checkin', ['species' => 'Stegosaurus']); eq($s, 200, 'updates in place');
    [, $d] = call('mem', 'GET', 'sync', null, ['query' => ['names' => 'checkIns']]); eq(count($d['checkIns']), 1, 'one entry per member'); eq($d['checkIns'][0]['species'], 'Stegosaurus', 'latest wins');
    [$s] = call('pen', 'DELETE', 'checkin/' . $mem['uid']); eq($s, 403, 'pending cannot remove');
    [$s] = call('mem', 'POST', 'users/' . $pen['uid'] . '/review', ['ok' => true]); eq($s, 403, 'member cannot approve');
    [$s] = call('mod', 'POST', 'users/' . $pen['uid'] . '/review', ['ok' => true]); eq($s, 200, 'moderator approves');
    eq(load_user($pen['uid'])['role'], 'member', 'role is member');
    [$s] = call('mod', 'POST', 'users/' . $pen['uid'] . '/review', ['ok' => false]); eq($s, 409, 'cannot re-review');
    [$s] = call('mem', 'PUT', 'zones', ['name' => 'Z', 'type' => 'pin', 'x' => 1, 'y' => 2, 'r' => 0, 'color' => '#ffffff']); eq($s, 403, 'member cannot add zones');
    [$s, $z] = call('mod', 'PUT', 'zones', ['name' => 'Nest', 'type' => 'circle', 'x' => 5000, 'y' => 2, 'r' => 80, 'color' => '#ffffff']); eq($s, 200, 'moderator adds zone');
    [, $d] = call('mod', 'GET', 'sync', null, ['query' => ['names' => 'zones']]); eq($d['zones'][0]['x'], 1000, 'coordinates clamped');
    [$s] = call('mod', 'PUT', 'zones', ['name' => 'Bad', 'type' => 'circle', 'x' => 1, 'y' => 1, 'r' => 1, 'color' => 'red']); eq($s, 400, 'bad colour');
    [$s] = call('mod', 'DELETE', 'zones/' . $z['id']); eq($s, 200, 'moderator deletes zone');
});

test('profile, password change and avatar', function () {
    $u = seed('Mem', 'member'); login('mem', 'mem@x.co');
    [$s] = call('mem', 'PATCH', 'profile', ['displayName' => 'Memo', 'bio' => 'hello', 'favourite' => 'Troodon', 'timezone' => 'SAST']); eq($s, 200, 'profile saved');
    eq(load_user($u['uid'])['display_name'], 'Memo', 'name changed');
    [$s] = call('mem', 'PATCH', 'profile', ['displayName' => '   ']); eq($s, 400, 'empty name refused');
    login('other', 'mem@x.co');
    [$s] = call('mem', 'POST', 'auth/password', ['current' => 'nope', 'next' => 'brandnewpass']); eq($s, 401, 'wrong current password');
    [$s] = call('mem', 'POST', 'auth/password', ['current' => 'password123', 'next' => 'brandnewpass']); eq($s, 200, 'password changed');
    [, $d] = call('other', 'GET', 'session'); eq($d['user'], null, 'other sessions signed out');
    [, $d] = call('mem', 'GET', 'session'); ok($d['user'] !== null, 'this session stays');
    [$s] = login('new', 'mem@x.co', 'brandnewpass'); eq($s, 200, 'new password works');
    $im = imagecreatetruecolor(400, 300); imagefill($im, 0, 0, imagecolorallocate($im, 200, 30, 30)); ob_start(); imagepng($im); $png = ob_get_clean();
    [$s, $d] = call('mem', 'PUT', 'avatar', null, ['raw' => $png, 'headers' => ['content-type' => 'image/png']]); eq($s, 200, 'avatar saved');
    ok(str_starts_with($d['url'], '/uploads/avatars/' . $u['uid']), 'avatar url');
    $file = uploads_dir() . '/avatars/' . $u['uid'] . '.' . (function_exists('imagewebp') ? 'webp' : 'png');
    ok(is_file($file), 'file written'); $info = getimagesize($file); eq([$info[0], $info[1]], [256, 256], 'cropped square');
    [$s] = call('mem', 'PUT', 'avatar', null, ['raw' => '<?php echo 1;']); eq($s, 415, 'non-image refused');
    [$s] = call('mem', 'PUT', 'avatar', null, ['raw' => str_repeat('a', 3_000_000)]); eq($s, 413, 'too big refused');
});

test('owner console login is separate', function () {
    seed_owner(); seed('Mem', 'member'); seed('Adm', 'admin');
    [$s] = call('o', 'POST', 'owner/login', ['email' => 'mem@x.co', 'password' => 'password123'], ['scope' => 'owner']); eq($s, 401, 'member cannot sign in to console');
    [$s] = call('o', 'POST', 'owner/login', ['email' => 'adm@x.co', 'password' => 'password123'], ['scope' => 'owner']); eq($s, 401, 'admin cannot sign in to console');
    login('site', 'boss@x.co', 'bosspassword');
    [$s] = call('site', 'GET', 'owner/overview', null, ['scope' => 'owner']); eq($s, 401, 'site session is not a console session');
    [$s] = owner_login(); eq($s, 200, 'owner signs in'); [$s, $d] = oc('GET', 'owner/overview'); eq($s, 200, 'overview'); ok(isset($d['users'][0]['email']), 'owner sees emails');
    [$s] = call('site', 'GET', 'owner/overview'); eq($s, 401, 'member cookie cannot read console data');
    $GLOBALS['BB_CONFIG']['console_key'] = 'sesame';
    [$s] = owner_login('o2'); eq($s, 401, 'console key required when set');
    [$s] = call('o3', 'POST', 'owner/login', ['email' => 'boss@x.co', 'password' => 'bosspassword', 'key' => 'sesame'], ['scope' => 'owner']); eq($s, 200, 'console key accepted');
    for ($i = 0; $i < 5; $i++) { call('brute', 'POST', 'owner/login', ['email' => 'boss@x.co', 'password' => 'x', 'key' => 'x'], ['scope' => 'owner']); }
    [$s] = call('brute', 'POST', 'owner/login', ['email' => 'boss@x.co', 'password' => 'bosspassword', 'key' => 'sesame'], ['scope' => 'owner']); eq($s, 429, 'console login is rate limited');
});

test('owner demoted mid-session loses the console', function () {
    $boss = seed_owner(); $other = seed('Two', 'owner'); owner_login();
    q("UPDATE users SET role = 'admin' WHERE uid = ?", [$boss['uid']]);
    [$s] = oc('GET', 'owner/overview'); eq($s, 401, 'session ends when role is no longer owner');
});

test('owner manages users', function () {
    $boss = seed_owner(); $m = seed('Mem', 'member'); owner_login();
    [$s, $d] = oc('POST', 'owner/users', ['displayName' => 'Fern', 'email' => 'Fern@X.co', 'role' => 'moderator']); eq($s, 200, 'add user');
    eq(strlen($d['tempPassword']), 12, 'temp password');
    [$s] = login('fern', 'fern@x.co', $d['tempPassword']); eq($s, 200, 'new user can sign in');
    [$s] = oc('POST', 'owner/users', ['displayName' => 'Dup', 'email' => 'fern@x.co', 'role' => 'member']); eq($s, 409, 'duplicate email');
    [$s] = oc('POST', 'owner/users', ['displayName' => 'X', 'email' => 'x@x.co', 'role' => 'god']); eq($s, 400, 'unknown role');
    [$s] = oc('PATCH', 'owner/users/' . $m['uid'], ['role' => 'admin']); eq($s, 200, 'promote'); eq(load_user($m['uid'])['role'], 'admin', 'now admin');
    [$s] = oc('PATCH', 'owner/users/' . $m['uid'], ['role' => 'member', 'displayName' => 'Memory']); eq($s, 200, 'demote and rename'); eq(load_user($m['uid'])['display_name'], 'Memory', 'renamed');
    [$s] = oc('PATCH', 'owner/users/' . $boss['uid'], ['role' => 'admin']); eq($s, 409, 'last owner cannot be demoted');
    [$s] = oc('POST', 'owner/users/' . $boss['uid'] . '/suspend', ['on' => true]); eq($s, 409, 'cannot suspend self/last owner');
    [$s] = oc('DELETE', 'owner/users/' . $boss['uid']); eq($s, 409, 'cannot delete self/last owner');
    login('mem', 'mem@x.co'); call('mem', 'POST', 'checkin', ['species' => 'Troodon']);
    [$s] = oc('POST', 'owner/users/' . $m['uid'] . '/suspend', ['on' => true]); eq($s, 200, 'suspend');
    [, $d2] = call('mem', 'GET', 'session'); eq($d2['user'], null, 'suspended session ends');
    eq((int) one('SELECT COUNT(*) AS n FROM check_ins')['n'], 0, 'check-in removed');
    [$s] = login('mem2', 'mem@x.co'); eq($s, 403, 'suspended cannot log in');
    [$s] = oc('POST', 'owner/users/' . $m['uid'] . '/suspend', ['on' => false]); eq($s, 200, 'restore'); eq(load_user($m['uid'])['role'], 'member', 'restored to previous role');
    [$s, $d3] = oc('POST', 'owner/users/' . $m['uid'] . '/reset-password'); eq($s, 200, 'reset');
    [$s] = login('mem3', 'mem@x.co', $d3['tempPassword']); eq($s, 200, 'temp password works');
    [$s] = oc('DELETE', 'owner/users/' . $m['uid']); eq($s, 200, 'delete'); ok(!one('SELECT 1 AS x FROM users WHERE uid = ?', [$m['uid']]), 'gone');
    [, $log] = oc('GET', 'owner/overview'); $acts = array_column($log['audit'], 'action');
    ok(in_array('Added user', $acts, true) && in_array('Suspended user', $acts, true) && in_array('Deleted user', $acts, true) && in_array('Changed role to admin', $acts, true), 'audit log records actions');
    $two = seed('Second', 'owner');
    [$s] = oc('PATCH', 'owner/users/' . $two['uid'], ['role' => 'admin']); eq($s, 200, 'can demote an owner when another remains');
});

test('settings validation and staff limits', function () {
    seed_owner(); seed('Adm', 'admin'); seed('Mod', 'moderator'); owner_login(); login('adm', 'adm@x.co'); login('mod', 'mod@x.co');
    [$s] = oc('PATCH', 'owner/settings', ['accent' => 'red']); eq($s, 400, 'bad accent');
    [$s] = oc('PATCH', 'owner/settings', ['inviteUrl' => 'javascript:alert(1)']); eq($s, 400, 'bad invite link');
    [$s] = oc('PATCH', 'owner/settings', ['modules' => ['liveIntel' => false, 'bogus' => true], 'siteName' => 'Buddies']); eq($s, 200, 'saved');
    $st = kv_get('settings'); eq($st['modules'], ['liveIntel' => false], 'unknown module ignored'); eq($st['siteName'], 'Buddies', 'name saved');
    [$s] = call('adm', 'PATCH', 'settings', ['announcement' => 'Hello', 'siteName' => 'Hacked']); eq($s, 200, 'admin can set announcement');
    $st = kv_get('settings'); eq($st['siteName'], 'Buddies', 'admin cannot change site name'); eq($st['announcement'], 'Hello', 'announcement saved');
    [$s] = call('mod', 'PATCH', 'settings', ['announcement' => 'x']); eq($s, 403, 'moderator cannot edit settings');
    [$s] = call('adm', 'PATCH', 'secret', ['mapRoomName' => 'R', 'mapRoomPassword' => 'P']); eq($s, 200, 'admin sets map room');
});

test('owner logo upload', function () {
    seed_owner(); owner_login();
    $im = imagecreatetruecolor(900, 300); ob_start(); imagepng($im); $png = ob_get_clean();
    [$s, $d] = oc('PUT', 'owner/logo', null, ['raw' => $png]); eq($s, 200, 'logo saved');
    eq(kv_get('settings')['logoUrl'], $d['url'], 'url stored'); $file = uploads_dir() . '/logo.' . (function_exists('imagewebp') ? 'webp' : 'png');
    $info = getimagesize($file); eq([$info[0], $info[1]], [512, 171], 'fits inside 512 keeping ratio');
});

test('discord sign-in creates, reuses and links', function () {
    $GLOBALS['BB_HTTP'] = function (string $url, ?array $post) {
        if (str_contains($url, 'oauth2/token')) { return [200, ['access_token' => 'tok-' . $post['code']]]; }
        return [200, ['id' => 'D' . substr($GLOBALS['code'] ?? 'x', 0), 'global_name' => 'Dino']];
    };
    [$s, $d, $req] = call('a', 'GET', 'auth/discord/start'); eq($s, 200, 'start'); ok(str_contains($d['url'], 'client_id=cid') && str_contains($d['url'], urlencode('https://bb.test/auth/discord/callback')), 'authorize url');
    $state = $req->outCookies[0][1];
    $GLOBALS['code'] = '1';
    [$s] = call('a', 'POST', 'auth/discord', ['code' => 'c1', 'state' => 'wrong']); eq($s, 400, 'state mismatch refused');
    call('a', 'GET', 'auth/discord/start'); $state = $GLOBALS['jars']['a']['bb_oauth'];
    [$s, $d] = call('a', 'POST', 'auth/discord', ['code' => 'c1', 'state' => $state]); eq($s, 200, 'login'); eq($d['user']['role'], 'pending', 'new discord user pending'); eq($d['user']['displayName'], 'Dino', 'name from discord');
    $uid = $d['user']['uid']; call('a', 'POST', 'auth/logout');
    call('a', 'GET', 'auth/discord/start'); $state = $GLOBALS['jars']['a']['bb_oauth'];
    [, $d] = call('a', 'POST', 'auth/discord', ['code' => 'c2', 'state' => $state]); eq($d['user']['uid'], $uid, 'same discord account, same user');
    call('a', 'POST', 'auth/logout');
    $m = seed('Mem', 'member'); login('m', 'mem@x.co'); $GLOBALS['code'] = '2';
    call('m', 'GET', 'auth/discord/start'); $state = $GLOBALS['jars']['m']['bb_oauth'];
    [$s] = call('m', 'POST', 'auth/discord', ['code' => 'c3', 'state' => $state]); eq($s, 200, 'link ok'); eq(load_user($m['uid'])['discord_id'], 'D2', 'linked');
    $other = seed('Other', 'member'); login('o', 'other@x.co');
    call('o', 'GET', 'auth/discord/start'); $state = $GLOBALS['jars']['o']['bb_oauth'];
    [$s] = call('o', 'POST', 'auth/discord', ['code' => 'c4', 'state' => $state]); eq($s, 409, 'already linked elsewhere');
    [$s] = call('o', 'GET', 'auth/discord/start', null, ['scope' => 'owner']); eq($s, 403, 'no discord for the console');
});

test('routing basics', function () {
    [$s] = call('a', 'GET', 'nope'); eq($s, 404, 'unknown route');
    [$s] = call('a', 'POST', 'sync'); eq($s, 404, 'wrong method');
    [$s] = call('a', 'PATCH', 'profile', ['displayName' => 'x']); eq($s, 401, 'signed out');
    eq(guard_user_change('a', ['uid' => 'a', 'role' => 'member'], null, true, false, 3), 'You cannot remove or suspend your own account.', 'guard self');
});

echo "\n$passed passed, $failed failed\n";
exit($failed ? 1 : 0);
