<?php
// Mapa del sitio para Google: páginas fijas, categorías con productos y todos los productos con stock.
declare(strict_types=1);
require __DIR__ . '/central.php';
header('X-Content-Type-Options: nosniff');

try {
    $productos = con_stock(productos_de_la_web(negocio_de_la_web()));
    $textos = json_decode((string) file_get_contents(__DIR__ . '/textos.json'), true, 16, JSON_THROW_ON_ERROR);
    $rutas = [['/'], ['/catalogo'], ['/ofertas'], ['/combo'], ['/envios']];
    foreach (array_keys($textos['zonas'] ?? []) as $z) $rutas[] = ['/catalogo/' . $z];
    foreach (array_unique(array_column($productos, 'category')) as $c) if (isset($textos['categorias'][$c])) $rutas[] = ['/catalogo/' . $textos['categorias'][$c]['slug']];
    foreach ($productos as $p) $rutas[] = [$p['url'], $p['image_url']];
    header('Content-Type: application/xml; charset=utf-8');
    header('Cache-Control: public, max-age=3600');
    echo '<?xml version="1.0" encoding="UTF-8"?>', "\n", '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">', "\n";
    foreach ($rutas as $r) echo '<url><loc>https://aurapoty.com', $r[0], '</loc>', isset($r[1]) ? "<image:image><image:loc>https://aurapoty.com{$r[1]}</image:loc></image:image>" : '', "</url>\n";
    echo "</urlset>\n";
} catch (Throwable $e) {
    error_log('Aura Poty, sitemap: ' . $e);
    http_response_code(503);
    header('Cache-Control: no-store');
}
