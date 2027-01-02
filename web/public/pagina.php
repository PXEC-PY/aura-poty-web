<?php
// Entrega index.html con el título, la descripción y el contenido de cada dirección, para que Google y las vistas previas
// de WhatsApp los vean sin ejecutar la web. Cuando carga React, reemplaza este contenido por la página completa.
declare(strict_types=1);
require __DIR__ . '/central.php';

const SITIO = 'https://aurapoty.com';
$ruta = '/' . trim((string) parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH), '/');
$h = fn ($t) => htmlspecialchars((string) $t, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
$gs = fn (int $n) => 'Gs. ' . number_format($n, 0, ',', '.');
$html = (string) file_get_contents(__DIR__ . '/index.html');
$textos = json_decode((string) file_get_contents(__DIR__ . '/textos.json'), true) ?: ['categorias' => [], 'preguntas' => [], 'inicio' => ['titulo' => 'Aura Poty', 'h1' => 'Aura Poty', 'descripcion' => '', 'intro' => '']];
$productos = $visibles = [];
$falla = false;
try {
    $productos = productos_de_la_web(negocio_de_la_web());
    $visibles = con_stock($productos);
} catch (Throwable $e) {
    $falla = true; // La web abre igual y ofrece probar de nuevo.
    error_log('Aura Poty, página: ' . $e);
}

/** La misma regla que zonaDe() en web/src/lib/portada.js. */
function zona_de(array $p, array $zonas): ?string
{
    $n = strtr(mb_strtolower($p['name']), ['á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'ü' => 'u', 'ñ' => 'n']);
    if (!in_array($p['category'], ['Maquillaje', 'Skincare', 'Cuidado personal'], true) || preg_match('/toallita|cabello|bincha|vincha|calor/', $n)) return null;
    foreach ($zonas as $z => $c) if (preg_match("/{$c['patron']}/", $n)) return $z;
    return null;
}

$zonas = $textos['zonas'] ?? [];
$tienda = ['@type' => 'OnlineStore', '@id' => SITIO . '/#tienda', 'name' => 'Aura Poty', 'alternateName' => ['AuraPoty', 'aurapoty', 'Aura Poty Paraguay'], 'url' => SITIO . '/', 'logo' => SITIO . '/logo.jpeg', 'image' => SITIO . '/logo.jpeg',
    'description' => $textos['inicio']['descripcion'], 'areaServed' => ['@type' => 'Country', 'name' => 'Paraguay'], 'currenciesAccepted' => 'PYG', 'sameAs' => ['https://instagram.com/aurapoty_py'],
    'contactPoint' => ['@type' => 'ContactPoint', 'telephone' => '+595994442400', 'contactType' => 'customer service', 'areaServed' => 'PY', 'availableLanguage' => 'es']];
$grafo = [$tienda];
$estado = 200;
$indexar = true;
$imagen = SITIO . '/logo.jpeg';
$lista = [];
$cuerpo = '';
$t = null;

if ($ruta === '/') {
    $t = $textos['inicio'];
    $lista = array_slice($visibles, 0, 12);
    $grafo[] = ['@type' => 'WebSite', 'name' => 'Aura Poty', 'alternateName' => ['AuraPoty', 'aurapoty', 'aurapoty.com'], 'url' => SITIO . '/', 'inLanguage' => 'es-PY', 'publisher' => ['@id' => SITIO . '/#tienda']];
    foreach ($textos['preguntas'] as [$p, $r]) $cuerpo .= '<h2 class="text-white font-medium mt-6">' . $h($p) . '</h2><p class="text-white/70">' . $h($r) . '</p>';
} elseif (in_array($ruta, ['/catalogo', '/ofertas', '/combo'], true)) {
    $t = $textos[substr($ruta, 1)] ?? $textos['inicio'];
    if ($ruta === '/catalogo') $lista = $visibles;
} elseif ($ruta === '/envios' && isset($textos['envios'])) {
    $t = $textos['envios'];
    foreach ($t['secciones'] as [$p, $r]) $cuerpo .= '<h2 class="text-white font-medium mt-6">' . $h($p) . '</h2><p class="text-white/70">' . $h($r) . '</p>';
} elseif ($ruta === '/carrito') {
    $t = ['titulo' => 'Tu carrito | Aura Poty', 'h1' => 'Tu carrito', 'descripcion' => '', 'intro' => ''];
    $indexar = false;
} elseif (preg_match('#^/catalogo/([a-z-]{1,40})$#D', $ruta, $m)) {
    if (isset($zonas[$m[1]])) {
        $t = $zonas[$m[1]] + ['descripcion' => $zonas[$m[1]]['intro']];
        $lista = array_filter($visibles, fn ($p) => zona_de($p, $zonas) === $m[1]);
        $indexar = (bool) $lista;
    }
    foreach ($textos['categorias'] as $nombre => $c) if ($c['slug'] === $m[1]) {
        $t = $c + ['descripcion' => $c['intro']];
        $lista = array_filter($visibles, fn ($p) => $p['category'] === $nombre);
        $indexar = (bool) $lista;
    }
} elseif (preg_match('#^/producto/[a-z0-9-]*?([0-9a-f]{12})$#D', $ruta, $m)) {
    foreach ($productos as $p) if (str_starts_with(str_replace('-', '', $p['id']), $m[1])) {
        if ($p['url'] !== $ruta) { header('Location: ' . $p['url'], true, 301); exit; } // Le cambiaron el nombre.
        $completo = con_marca($p['name'], $p['brand']);
        $detalle = trim((string) preg_replace('/\s+/u', ' ', (string) $p['description']));
        $bloques = preg_split('/\n\s*\n/', trim(str_replace("\r", '', (string) $p['description'])));
        $inicio = trim((string) preg_replace('/\s+/u', ' ', (string) array_shift($bloques)));
        $t = ['titulo' => "$completo en Paraguay | Aura Poty", 'h1' => $p['name'], 'intro' => $inicio,
            'descripcion' => "$completo a {$gs($p['price'])}, con envíos a todo el Paraguay. " . ($inicio !== '' ? $inicio : 'Pedilo por WhatsApp.')];
        $t['descripcion'] = mb_strimwidth($t['descripcion'], 0, 158, '…');
        if ($p['image_url']) $imagen = SITIO . str_replace('.webp', '.jpg', $p['image_url']);
        $opciones = array_values(array_filter([$p['main_option'], ...array_column($p['variants'], 'color_name')]));
        $fotos = array_values(array_unique(array_filter([$p['image_url'], ...array_column($p['variants'], 'image_url')])));
        $cat = $textos['categorias'][$p['category']] ?? null;
        $grafo[] = array_filter(['@type' => 'Product', 'name' => $p['name'], 'description' => $detalle ?: null, 'sku' => $p['id'], 'category' => $p['category'],
            'image' => array_map(fn ($f) => SITIO . $f, $fotos) ?: null, 'brand' => $p['brand'] ? ['@type' => 'Brand', 'name' => $p['brand']] : null, 'color' => in_array($p['option_type'], ['Color', 'Tono'], true) ? implode(', ', $opciones) ?: null : null,
            'offers' => ['@type' => 'Offer', 'url' => SITIO . $ruta, 'priceCurrency' => 'PYG', 'price' => $p['price'], 'itemCondition' => 'https://schema.org/NewCondition',
                'availability' => 'https://schema.org/' . ($p['stock'] ? 'InStock' : 'OutOfStock'), 'seller' => ['@id' => SITIO . '/#tienda']]]);
        $pasos = [['Inicio', '/'], ['Catálogo', '/catalogo'], ...($cat ? [[$p['category'], '/catalogo/' . $cat['slug']]] : []), [$p['name'], $ruta]];
        $grafo[] = ['@type' => 'BreadcrumbList', 'itemListElement' => array_map(fn ($x, $i) => ['@type' => 'ListItem', 'position' => $i + 1, 'name' => $x[0], 'item' => SITIO . $x[1]], $pasos, array_keys($pasos))];
        $cuerpo = ($p['image_url'] ? '<img src="' . $h($p['image_url']) . '" alt="' . $h($completo) . '" width="400" height="400" class="rounded-3xl my-6" />' : '')
            . '<p class="text-gold font-semibold text-lg">' . $gs($p['price']) . ($p['stock'] ? '' : ' (agotado)') . '</p>'
            . ($p['variants'] ? '<p class="text-white/70">' . $h(['Color' => 'Colores', 'Sabor' => 'Sabores', 'Tono' => 'Tonos', 'Aroma' => 'Aromas'][$p['option_type']] ?? 'Modelos') . ': ' . $h(implode(', ', $opciones)) . '</p>' : '');
        foreach ($bloques as $b) {
            $lineas = explode("\n", $b);
            if (count($lineas) > 1) $cuerpo .= '<h2 class="text-white font-medium mt-6">' . $h(array_shift($lineas)) . '</h2>';
            foreach ($lineas as $l) $cuerpo .= '<p class="text-white/70">' . $h($l) . '</p>';
        }
        $lista = array_slice(array_filter($visibles, fn ($x) => $x['category'] === $p['category'] && $x['id'] !== $p['id']), 0, 8);
        break;
    }
}
if (!$t) {
    $estado = $falla ? 503 : 404;
    $t = ['titulo' => 'Página no encontrada | Aura Poty', 'h1' => 'Esa página no está', 'descripcion' => '', 'intro' => 'Puede que el producto ya no esté disponible.'];
    $indexar = false;
}

$enlaces = '';
foreach ($lista as $p) {
    $enlaces .= '<li><a href="' . $h($p['url']) . '" class="block rounded-2xl bg-dark-700 border border-white/10 p-3 text-white text-sm">'
        . $h(con_marca($p['name'], $p['brand'], ', ')) . '<span class="block text-gold font-semibold mt-1">' . $gs($p['price']) . '</span></a></li>';
}
$menu = '';
foreach ($textos['categorias'] as $nombre => $c) $menu .= '<a href="/catalogo/' . $h($c['slug']) . '" class="text-white/70 text-sm">' . $h($nombre) . '</a> ';
foreach ($zonas as $z => $c) $menu .= '<a href="/catalogo/' . $h($z) . '" class="text-white/70 text-sm">' . $h($c['h1']) . '</a> ';
$menu .= '<a href="/envios" class="text-white/70 text-sm">Envíos, pagos y cambios</a> ';
$previa = '<main class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-16 min-h-screen"><h1 class="font-display text-4xl md:text-5xl text-white font-light">' . $h($t['h1']) . '</h1>'
    . '<p class="text-white/65 mt-3 max-w-2xl">' . $h($t['intro']) . "</p>$cuerpo" . ($enlaces ? "<ul class=\"grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 mt-8 list-none\">$enlaces</ul>" : '')
    . '<nav class="flex flex-wrap gap-4 mt-10"><a href="/catalogo" class="text-gold text-sm">Catálogo</a> ' . $menu . '</nav></main>';

$cabeza = '<title>' . $h($t['titulo']) . '</title>'
    . ($t['descripcion'] !== '' ? '<meta name="description" content="' . $h($t['descripcion']) . '" />' : '')
    . ($indexar && $estado === 200 ? '<link rel="canonical" href="' . SITIO . $h($ruta) . '" />' : '<meta name="robots" content="noindex" />')
    . '<meta property="og:site_name" content="Aura Poty" /><meta property="og:locale" content="es_PY" /><meta property="og:type" content="website" />'
    . '<meta property="og:title" content="' . $h($t['titulo']) . '" /><meta property="og:description" content="' . $h($t['descripcion']) . '" />'
    . '<meta property="og:url" content="' . SITIO . $h($ruta) . '" /><meta property="og:image" content="' . $h($imagen) . '" /><meta name="twitter:card" content="summary_large_image" />'
    . '<script type="application/ld+json">' . json_encode(['@context' => 'https://schema.org', '@graph' => $grafo], JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_INVALID_UTF8_SUBSTITUTE) . '</script>';

http_response_code($estado);
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache');
header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: default-src 'none'; script-src 'self' https://www.googletagmanager.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://www.googletagmanager.com https://*.google-analytics.com; font-src 'self'; connect-src 'self' https://www.googletagmanager.com https://*.google-analytics.com https://*.google.com; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
$html = preg_replace_callback('#<!--cabeza-->.*?<!--/cabeza-->#s', fn () => $cabeza, $html);
echo str_replace('<div id="root"></div>', '<div id="root">' . $previa . '</div>', $html);
