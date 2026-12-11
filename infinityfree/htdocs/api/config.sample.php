<?php
// Copy this file to config.php (same folder) and fill it in. Never share config.php.
return [
    // From InfinityFree: Control panel > MySQL Databases
    'db' => [
        'host' => 'sqlXXX.infinityfree.com',
        'name' => 'if0_XXXXXXXX_bushbuddies',
        'user' => 'if0_XXXXXXXX',
        'pass' => 'YOUR_DATABASE_PASSWORD',
    ],

    // Your site address with no trailing slash, e.g. https://bushbuddies.rf.gd
    'site_url' => 'https://YOURSITE.rf.gd',

    // Discord developer portal > your application > OAuth2. Leave blank to turn Discord login off.
    'discord' => ['client_id' => '', 'client_secret' => ''],

    // Extra password for the owner console (typed on its login screen). Leave '' to use email + password only.
    'console_key' => '',

    // A long random phrase. Only needed once, for install.php. Pick your own and remember it.
    'install_key' => 'CHANGE-THIS-TO-A-LONG-RANDOM-PHRASE',

    'session_days' => 30,
    'owner_session_hours' => 8,
];
