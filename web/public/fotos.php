<?php
// /fotos/ID.webp: solo fotos de productos que se muestran en la web. El navegador y Cloudflare las guardan.
declare(strict_types=1);
require __DIR__ . '/central.php';
header('X-Content-Type-Options: nosniff');

try {
    $id = is_string($_GET['id'] ?? null) ? $_GET['id'] : '';
    $n = negocio_de_la_web();
    $archivo = CARPETA_FOTOS . "/$n/$id.webp";
    if (!preg_match('/^[0-9a-f-]{36}$/D', $id) || !is_file($archivo)
        || !consulta('SELECT 1 FROM productos WHERE negocio_id = ? AND activo = 1 AND (imagen = ? OR colores LIKE ?) LIMIT 1', [$n, "fotos/$id.webp", "%fotos/$id.webp%"])->fetch()) {
        http_response_code(404);
        header('Cache-Control: no-store');
        exit;
    }
    // En JPEG, para la vista previa al compartir: no todas las apps muestran WebP.
    if (isset($_GET['jpg']) && ($img = @imagecreatefromwebp($archivo))) {
        header('Content-Type: image/jpeg');
        header('Cache-Control: public, max-age=31536000, immutable');
        imagejpeg($img, null, 85);
        exit;
    }
    header('Content-Type: image/webp');
    header('Content-Length: ' . filesize($archivo));
    header('Cache-Control: public, max-age=31536000, immutable'); // Una foto nueva tiene otro nombre.
    readfile($archivo);
} catch (Throwable $e) {
    error_log('Aura Poty, foto: ' . $e);
    http_response_code(503);
    header('Cache-Control: no-store');
}
