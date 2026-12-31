<?php
// Lo que muestra la web pública: productos activos y ofertas del sistema central. Es público: nunca salen costos, ventas ni el stock exacto.
declare(strict_types=1);
require __DIR__ . '/central.php';
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

try {
    $n = negocio_de_la_web();
    $foto = fn ($r) => is_string($r) && preg_match('#^fotos/([0-9a-f-]{36})\.webp$#D', $r, $m) && is_file(CARPETA_FOTOS . "/$n/{$m[1]}.webp") ? "/$r" : null;
    $productos = [];
    foreach (consulta('SELECT p.id, p.nombre, p.marca, p.descripcion, p.precio, p.categoria, p.genero, p.emoji, p.imagen, p.colores,
            (SELECT COALESCE(SUM(m.cantidad), 0) FROM movimientos_stock m WHERE m.negocio_id = p.negocio_id AND m.producto_id = p.id) AS stock
            FROM productos p WHERE p.negocio_id = ? AND p.activo = 1 AND p.precio > 0 ORDER BY p.creado_en DESC, p.nombre', [$n])->fetchAll() as $p) {
        $colores = array_filter(json_decode($p['colores'], true) ?: [], fn ($c) => is_array($c) && is_string($c['nombre'] ?? null));
        $productos[$p['id']] = [
            'id' => $p['id'], 'name' => $p['nombre'], 'brand' => $p['marca'], 'description' => $p['descripcion'], 'price' => (int) $p['precio'],
            'category' => $p['categoria'], 'gender' => $p['genero'], 'emoji' => $p['emoji'], 'image_url' => $foto($p['imagen']),
            'stock' => max(0, min(20, (int) $p['stock'])), // Alcanza para saber si hay. El número exacto no se publica.
            'variants' => array_values(array_map(fn ($c) => ['id' => $c['nombre'], 'color_name' => $c['nombre'], 'color_hex' => $c['hex'] ?? '#cccccc', 'image_url' => $foto($c['imagen'] ?? null), 'title' => $c['titulo'] ?? null], $colores)),
        ];
    }
    $ofertas = [];
    foreach (consulta('SELECT id, producto_id, precio, termina_en FROM ofertas WHERE negocio_id = ? AND (termina_en IS NULL OR termina_en > ?) ORDER BY creado_en DESC', [$n, gmdate('Y-m-d\TH:i:s.000\Z')])->fetchAll() as $o) {
        $p = $productos[$o['producto_id']] ?? null;
        if (!$p || $o['precio'] >= $p['price'] || !$p['stock']) continue;
        $ofertas[] = ['id' => 'oferta-' . $o['id'], 'product_id' => $p['id'], 'sale_price' => (int) $o['precio'], 'ends_at' => $o['termina_en'], 'is_active' => true] + $p;
    }
    header('Cache-Control: public, max-age=60');
    echo json_encode(['productos' => array_values($productos), 'ofertas' => $ofertas], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
} catch (Throwable $e) {
    error_log('Aura Poty, web: ' . $e);
    http_response_code(503);
    header('Cache-Control: no-store');
    echo '{"error":"No disponible"}';
}
