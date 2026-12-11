<?php
declare(strict_types=1);

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

function uploads_dir(): string
{
    return rtrim((string) cfg('upload_dir', dirname(__DIR__, 2) . '/uploads'), '/');
}

/** Decodes and re-encodes an uploaded picture, so only real image data is ever stored. Returns [bytes, ext]. */
function process_image(string $bytes, int $box, bool $square): array
{
    if (strlen($bytes) > MAX_UPLOAD_BYTES) {
        fail(413, 'Image must be under 2 MB.');
    }
    $info = @getimagesizefromstring($bytes);
    if (!$info || !in_array($info[2], [IMAGETYPE_PNG, IMAGETYPE_JPEG, IMAGETYPE_WEBP], true)) {
        fail(415, 'Use a PNG, JPG or WebP image.');
    }
    [$w, $h] = $info;
    if ($w < 1 || $h < 1 || $w > 4096 || $h > 4096) {
        fail(413, 'Image is too large. Keep it under 4096 pixels.');
    }
    $src = @imagecreatefromstring($bytes);
    if (!$src) {
        fail(415, 'That image could not be read.');
    }
    if ($square) {
        $side = min($w, $h);
        [$sx, $sy, $sw, $sh, $dw, $dh] = [intdiv($w - $side, 2), intdiv($h - $side, 2), $side, $side, $box, $box];
    } else {
        $scale = min(1, $box / max($w, $h));
        [$sx, $sy, $sw, $sh, $dw, $dh] = [0, 0, $w, $h, max(1, (int) round($w * $scale)), max(1, (int) round($h * $scale))];
    }
    $dst = imagecreatetruecolor($dw, $dh);
    imagealphablending($dst, false);
    imagesavealpha($dst, true);
    imagefill($dst, 0, 0, imagecolorallocatealpha($dst, 0, 0, 0, 127));
    imagecopyresampled($dst, $src, 0, 0, $sx, $sy, $dw, $dh, $sw, $sh);
    ob_start();
    if (function_exists('imagewebp')) {
        imagewebp($dst, null, 85);
        $ext = 'webp';
    } else {
        imagepng($dst);
        $ext = 'png';
    }
    return [ob_get_clean(), $ext];
}

/** Saves a processed image as uploads/<folder>/<name>.<ext>, removing older versions. Returns the public URL. */
function store_image(string $folder, string $name, string $bytes, string $ext): string
{
    $dir = uploads_dir() . ($folder === '' ? '' : "/$folder");
    if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
        fail(500, 'Could not save the image. Check that the uploads folder is writable.');
    }
    foreach (['webp', 'png', 'jpg'] as $old) {
        @unlink("$dir/$name.$old");
    }
    if (file_put_contents("$dir/$name.$ext", $bytes) === false) {
        fail(500, 'Could not save the image. Check that the uploads folder is writable.');
    }
    return '/uploads/' . ($folder === '' ? '' : "$folder/") . "$name.$ext?v=" . now_ms();
}
function remove_images(string $folder, string $name): void
{
    foreach (['webp', 'png', 'jpg'] as $ext) {
        @unlink(uploads_dir() . "/$folder/$name.$ext");
    }
}
