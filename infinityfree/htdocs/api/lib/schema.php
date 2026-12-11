<?php
declare(strict_types=1);

/** Portable table definitions (MySQL for the host, SQLite for the tests). */
function schema_sql(string $driver): array
{
    $t = $driver === 'mysql' ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci' : '';
    return [
        "CREATE TABLE IF NOT EXISTS users (
            uid VARCHAR(32) NOT NULL PRIMARY KEY, display_name VARCHAR(64) NOT NULL,
            email VARCHAR(190) NULL UNIQUE, password_hash VARCHAR(255) NULL,
            role VARCHAR(16) NOT NULL DEFAULT 'pending', role_before_suspend VARCHAR(16) NULL,
            favourite VARCHAR(40) NOT NULL DEFAULT '', timezone VARCHAR(20) NOT NULL DEFAULT '',
            bio VARCHAR(300) NOT NULL DEFAULT '', avatar_url VARCHAR(200) NOT NULL DEFAULT '',
            discord_id VARCHAR(32) NULL UNIQUE, created_at BIGINT NOT NULL)$t",
        "CREATE TABLE IF NOT EXISTS sessions (
            token_hash CHAR(64) NOT NULL PRIMARY KEY, uid VARCHAR(32) NOT NULL, scope VARCHAR(8) NOT NULL,
            created_at BIGINT NOT NULL, expires_at BIGINT NOT NULL)$t",
        "CREATE TABLE IF NOT EXISTS check_ins (
            uid VARCHAR(32) NOT NULL PRIMARY KEY, species VARCHAR(40) NOT NULL, growth VARCHAR(20) NOT NULL,
            region VARCHAR(30) NOT NULL, note VARCHAR(80) NOT NULL DEFAULT '', at_ms BIGINT NOT NULL)$t",
        "CREATE TABLE IF NOT EXISTS zones (
            id VARCHAR(32) NOT NULL PRIMARY KEY, name VARCHAR(40) NOT NULL, type VARCHAR(8) NOT NULL,
            x INT NOT NULL, y INT NOT NULL, r INT NOT NULL, color VARCHAR(7) NOT NULL)$t",
        "CREATE TABLE IF NOT EXISTS kv (k VARCHAR(32) NOT NULL PRIMARY KEY, v MEDIUMTEXT NOT NULL)$t",
        "CREATE TABLE IF NOT EXISTS audit (
            id VARCHAR(32) NOT NULL PRIMARY KEY, at_ms BIGINT NOT NULL, actor VARCHAR(64) NOT NULL,
            actor_uid VARCHAR(32) NOT NULL, action VARCHAR(80) NOT NULL, target VARCHAR(120) NOT NULL)$t",
        "CREATE TABLE IF NOT EXISTS attempts (k VARCHAR(64) NOT NULL, at_ms BIGINT NOT NULL)$t",
    ];
}
function schema_tables(): array
{
    return ['users', 'sessions', 'check_ins', 'zones', 'kv', 'audit', 'attempts'];
}
function install_schema(): void
{
    $driver = db()->getAttribute(PDO::ATTR_DRIVER_NAME);
    foreach (schema_sql($driver === 'mysql' ? 'mysql' : 'sqlite') as $sql) {
        db()->exec($sql);
    }
}
