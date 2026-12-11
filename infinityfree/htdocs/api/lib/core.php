<?php
declare(strict_types=1);

final class HttpError extends Exception
{
    public function __construct(public int $status, string $message)
    {
        parent::__construct($message);
    }
}
function fail(int $status, string $message): never
{
    throw new HttpError($status, $message);
}

/** Config lives in api/config.php (see config.sample.php). Tests can set $GLOBALS['BB_CONFIG'] instead. */
function cfg(?string $key = null, mixed $default = null): mixed
{
    static $c = null;
    if (isset($GLOBALS['BB_CONFIG'])) {
        $c = $GLOBALS['BB_CONFIG'];
    } elseif ($c === null) {
        $file = __DIR__ . '/../config.php';
        if (!is_file($file)) {
            fail(503, 'Not set up yet. Copy api/config.sample.php to api/config.php and fill it in.');
        }
        $c = require $file;
    }
    return $key === null ? $c : ($c[$key] ?? $default);
}

function db(): PDO
{
    static $pdo = null, $for = null;
    $d = cfg('db');
    $id = json_encode($d);
    if ($pdo !== null && $for === $id) {
        return $pdo;
    }
    if (($d['driver'] ?? 'mysql') === 'sqlite') {
        $pdo = new PDO('sqlite:' . $d['path']);
    } else {
        $port = isset($d['port']) ? ";port={$d['port']}" : '';
        $pdo = new PDO("mysql:host={$d['host']}{$port};dbname={$d['name']};charset=utf8mb4", $d['user'], $d['pass']);
    }
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $for = $id;
    return $pdo;
}
function q(string $sql, array $p = []): PDOStatement
{
    $s = db()->prepare($sql);
    $s->execute($p);
    return $s;
}
function one(string $sql, array $p = []): ?array
{
    $r = q($sql, $p)->fetch();
    return $r ?: null;
}
function all(string $sql, array $p = []): array
{
    return q($sql, $p)->fetchAll();
}
/** Insert or update one row by key. Table and column names come from code only. */
function put(string $table, string $keyCol, array $data): void
{
    $key = $data[$keyCol];
    if (one("SELECT 1 AS x FROM $table WHERE $keyCol = ?", [$key])) {
        $cols = array_values(array_diff(array_keys($data), [$keyCol]));
        if ($cols) {
            q("UPDATE $table SET " . implode(', ', array_map(fn($c) => "$c = ?", $cols)) . " WHERE $keyCol = ?",
                [...array_map(fn($c) => $data[$c], $cols), $key]);
        }
        return;
    }
    q("INSERT INTO $table (" . implode(', ', array_keys($data)) . ') VALUES (' . implode(', ', array_fill(0, count($data), '?')) . ')',
        array_values($data));
}

function now_ms(): int
{
    return (int) round(microtime(true) * 1000);
}
function new_id(string $prefix = ''): string
{
    return $prefix . bin2hex(random_bytes(10));
}
function clean(mixed $v, int $max): string
{
    return is_string($v) ? mb_substr(trim($v), 0, $max) : '';
}

final class Req
{
    public array $outCookies = [];
    public array $memo = [];
    private ?array $json = null;

    public function __construct(
        public string $method,
        public string $path,
        public array $query = [],
        public array $headers = [],
        public array $cookies = [],
        public string $raw = '',
        public string $ip = '0.0.0.0',
        public bool $https = true,
    ) {
        $this->headers = array_change_key_case($this->headers, CASE_LOWER);
    }

    public static function fromGlobals(): self
    {
        $uri = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
        $base = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/index.php')), '/');
        $path = trim(str_starts_with($uri, $base) ? substr($uri, strlen($base)) : $uri, '/');
        $headers = [];
        foreach ($_SERVER as $k => $v) {
            if (str_starts_with($k, 'HTTP_')) {
                $headers[strtolower(str_replace('_', '-', substr($k, 5)))] = $v;
            }
        }
        if (isset($_SERVER['CONTENT_TYPE'])) {
            $headers['content-type'] = $_SERVER['CONTENT_TYPE'];
        }
        $forwarded = $headers['x-forwarded-for'] ?? '';
        $ip = trim(explode(',', $forwarded)[0] ?: ($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0'));
        $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($headers['x-forwarded-proto'] ?? '') === 'https';
        return new self($_SERVER['REQUEST_METHOD'] ?? 'GET', $path, $_GET, $headers, $_COOKIE, file_get_contents('php://input') ?: '', $ip, $https);
    }

    public function header(string $name): ?string
    {
        return $this->headers[strtolower($name)] ?? null;
    }
    public function json(): array
    {
        if ($this->json === null) {
            $d = json_decode($this->raw, true);
            $this->json = is_array($d) ? $d : [];
        }
        return $this->json;
    }
    public function setCookie(string $name, string $value, int $expires, string $sameSite = 'Lax'): void
    {
        $this->outCookies[] = [$name, $value, [
            'expires' => $expires, 'path' => '/api', 'secure' => $this->https, 'httponly' => true, 'samesite' => $sameSite,
        ]];
    }
}

/** Failed-attempt limiter. $key is hashed, so emails are not stored in the clear. */
function rate_check(string $key, int $limit = 8, int $windowMs = 900_000): void
{
    $k = substr(hash('sha256', $key), 0, 40);
    $n = (int) (one('SELECT COUNT(*) AS n FROM attempts WHERE k = ? AND at_ms > ?', [$k, now_ms() - $windowMs])['n'] ?? 0);
    if ($n >= $limit) {
        fail(429, 'Too many attempts. Wait 15 minutes and try again.');
    }
}
function rate_hit(string $key): void
{
    q('INSERT INTO attempts (k, at_ms) VALUES (?, ?)', [substr(hash('sha256', $key), 0, 40), now_ms()]);
    if (random_int(1, 50) === 1) {
        q('DELETE FROM attempts WHERE at_ms < ?', [now_ms() - 3_600_000]);
    }
}
function rate_clear(string $key): void
{
    q('DELETE FROM attempts WHERE k = ?', [substr(hash('sha256', $key), 0, 40)]);
}
