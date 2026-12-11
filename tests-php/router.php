<?php
// Local stand-in for the .htaccess rules: php -S 127.0.0.1:8080 -t infinityfree/htdocs tests-php/router.php
$root = dirname(__DIR__) . '/infinityfree/htdocs';
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (str_starts_with($path, '/api/')) {
    $_SERVER['SCRIPT_NAME'] = '/api/index.php';
    $GLOBALS['BB_CONFIG'] = require __DIR__ . '/e2e-config.php';
    require $root . '/api/index.php';
    return true;
}
$file = $root . $path;
if ($path !== '/' && is_file($file)) {
    return false;
}
if ($path === '/install.php') {
    return false;
}
readfile($root . (str_starts_with($path, '/owner') ? '/owner/index.html' : '/index.html'));
