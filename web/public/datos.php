<?php
// Lo que muestra la web pública: productos activos y ofertas del sistema central. Es público: nunca salen costos, ventas ni el stock exacto.
declare(strict_types=1);
require __DIR__ . '/central.php';
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');

try {
    $n = negocio_de_la_web();
    $productos = productos_de_la_web($n);
    $ofertas = [];
    foreach (consulta('SELECT id, producto_id, precio, termina_en FROM ofertas WHERE negocio_id = ? AND (termina_en IS NULL OR termina_en > ?) ORDER BY creado_en DESC', [$n, gmdate('Y-m-d\TH:i:s.000\Z')])->fetchAll() as $o) {
        $p = $productos[$o['producto_id']] ?? null;
        if (!$p || $o['precio'] >= $p['price'] || !$p['stock']) continue;
        $ofertas[] = ['id' => 'oferta-' . $o['id'], 'product_id' => $p['id'], 'sale_price' => (int) $o['precio'], 'ends_at' => $o['termina_en'], 'is_active' => true] + $p;
    }
    // Delivery gratis: solo si un administrador lo activó en el sistema.
    $envio = null;
    try {
        $e = json_decode((string) consulta("SELECT valor FROM ajustes_web WHERE negocio_id = ? AND clave = 'envio'", [$n])->fetchColumn(), true);
        if ($e['activo'] ?? false) $envio = ['desde' => (int) $e['desde'], 'cosmeticos' => (int) $e['cosmeticos'], 'ciudades' => (string) $e['ciudades']];
    } catch (PDOException) { /* El sistema todavía no tiene esa tabla. */ }
    header('Cache-Control: public, max-age=60');
    echo json_encode(['productos' => array_values($productos), 'ofertas' => $ofertas, 'envio' => $envio], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
} catch (Throwable $e) {
    error_log('Aura Poty, web: ' . $e);
    http_response_code(503);
    header('Cache-Control: no-store');
    echo '{"error":"No disponible"}';
}
