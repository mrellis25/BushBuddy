<?php
declare(strict_types=1);

foreach (['core', 'schema', 'roles', 'auth', 'images', 'discord', 'routes'] as $lib) {
    require __DIR__ . "/lib/$lib.php";
}

$req = Req::fromGlobals();
[$status, $data] = handle($req);
foreach ($req->outCookies as [$name, $value, $options]) {
    setcookie($name, $value, $options);
}
http_response_code($status);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
