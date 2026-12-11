<?php
// One-time installer. Open /install.php in your browser, then it deletes itself (delete it by hand if it cannot).
declare(strict_types=1);
foreach (['core', 'schema', 'roles', 'auth', 'images', 'discord', 'routes'] as $lib) {
    require __DIR__ . "/api/lib/$lib.php";
}
header('X-Robots-Tag: noindex');
header('Cache-Control: no-store');

$h = fn($s) => htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
function page(string $body): never
{
    echo '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Install Bush Buddies</title>'
        . '<style>body{font:16px/1.5 system-ui,sans-serif;background:#04060f;color:#eef3ff;max-width:34rem;margin:3rem auto;padding:0 1rem}'
        . 'input,button{font:inherit;width:100%;padding:.6rem .8rem;margin:.25rem 0 1rem;border-radius:.5rem;border:1px solid #1a2a63;background:#0a1024;color:inherit;box-sizing:border-box}'
        . 'button{background:#2f5bff;border:0;font-weight:600;cursor:pointer}.bad{color:#ff8b8b}.ok{color:#8be28b}a{color:#2bc4ec}code{background:#0a1024;padding:.1rem .3rem;border-radius:.25rem}</style>'
        . '<h1>Bush Buddies setup</h1>' . $body;
    exit;
}

try {
    $cfg = cfg();
    db();
} catch (HttpError $e) {
    page('<p class="bad">' . $h($e->getMessage()) . '</p>');
} catch (Throwable $e) {
    page('<p class="bad">Could not connect to the database. Check the host, name, user and password in <code>api/config.php</code>.</p>');
}
$key = (string) cfg('install_key', '');
if (strlen($key) < 12 || str_starts_with($key, 'CHANGE-THIS')) {
    page('<p class="bad">Set <code>install_key</code> in <code>api/config.php</code> to your own long phrase first.</p>');
}

$error = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    try {
        if (!hash_equals($key, (string) ($_POST['install_key'] ?? ''))) {
            fail(403, 'The install key does not match config.php.');
        }
        $name = clean($_POST['name'] ?? '', 32);
        if ($name === '') {
            fail(400, 'Enter a display name.');
        }
        $email = valid_email($_POST['email'] ?? '');
        $password = valid_password($_POST['password'] ?? '');
        install_schema();
        if (owner_count() > 0) {
            fail(409, 'Already installed. Delete install.php from your site.');
        }
        new_user($name, $email, $password, 'owner');
        if (!kv_get('settings')) {
            kv_set('settings', ['approvalRequired' => true]);
        }
        foreach (['', 'avatars'] as $d) {
            @mkdir(uploads_dir() . ($d ? "/$d" : ''), 0755, true);
        }
        $gone = @unlink(__FILE__);
        page('<p class="ok">Installed. Your owner account is ready.</p>'
            . ($gone ? '<p>This installer deleted itself.</p>' : '<p class="bad">Delete <code>install.php</code> from your site now.</p>')
            . '<p><a href="/owner/">Open the owner console</a> · <a href="/">Open the site</a></p>');
    } catch (HttpError $e) {
        $error = $e->getMessage();
    } catch (Throwable $e) {
        error_log($e->getMessage());
        $error = 'Setup failed. Check your database details and try again.';
    }
}
page(($error ? '<p class="bad">' . $h($error) . '</p>' : '') . '<p>The database connection works. Create the first owner account.</p>'
    . '<form method="post"><label>Install key (from config.php)<input name="install_key" type="password" required></label>'
    . '<label>Display name<input name="name" required maxlength="32"></label>'
    . '<label>Owner email<input name="email" type="email" required></label>'
    . '<label>Password (8+ characters)<input name="password" type="password" required minlength="8"></label>'
    . '<button>Install</button></form>');
