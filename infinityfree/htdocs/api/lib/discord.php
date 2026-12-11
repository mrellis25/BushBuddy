<?php
declare(strict_types=1);

function discord_ready(): bool
{
    return (string) (cfg('discord')['client_id'] ?? '') !== '' && (string) (cfg('discord')['client_secret'] ?? '') !== '';
}
function redirect_uri(): string
{
    return rtrim((string) cfg('site_url'), '/') . '/auth/discord/callback';
}
function http_form(string $url, ?array $post, array $headers = []): array
{
    if (isset($GLOBALS['BB_HTTP'])) { // test stub
        return ($GLOBALS['BB_HTTP'])($url, $post, $headers);
    }
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10, CURLOPT_CONNECTTIMEOUT => 6,
        CURLOPT_HTTPHEADER => $headers, CURLOPT_USERAGENT => 'BushBuddies/1.0',
    ]);
    if ($post !== null) {
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, http_build_query($post));
    }
    $body = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    return [$status, is_string($body) ? (json_decode($body, true) ?: []) : []];
}

/** Exchanges the OAuth code for the Discord account behind it (identify scope only). */
function discord_identity(string $code): array
{
    [$status, $token] = http_form('https://discord.com/api/oauth2/token', [
        'client_id' => cfg('discord')['client_id'], 'client_secret' => cfg('discord')['client_secret'],
        'grant_type' => 'authorization_code', 'code' => $code, 'redirect_uri' => redirect_uri(),
    ]);
    if ($status !== 200 || empty($token['access_token'])) {
        fail(400, 'Discord rejected the sign-in. Try again.');
    }
    [$status, $me] = http_form('https://discord.com/api/users/@me', null, ['Authorization: Bearer ' . $token['access_token']]);
    if ($status !== 200 || empty($me['id'])) {
        fail(502, 'Could not read your Discord profile.');
    }
    return ['id' => (string) $me['id'], 'name' => clean($me['global_name'] ?? $me['username'] ?? 'New member', 32) ?: 'New member'];
}
