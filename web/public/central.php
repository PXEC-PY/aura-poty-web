<?php
// Une esta web con el sistema central, que está en otra carpeta del mismo hosting.
declare(strict_types=1);
if (basename($_SERVER['SCRIPT_FILENAME'] ?? '') === 'central.php') {
    http_response_code(404);
    exit;
}
foreach (['aura-sistema', 'aura'] as $carpeta) {
    if (is_file(__DIR__ . "/../$carpeta/api/privado/base.php")) {
        require __DIR__ . "/../$carpeta/api/privado/base.php";
        break;
    }
}
ini_set('display_errors', '0');
header_remove('X-Powered-By');

/** Con un solo negocio en la base es ese. Con más de uno, esta web tiene que indicar cuál. */
function negocio_de_la_web(): string
{
    $n = consulta('SELECT negocio_id FROM negocios LIMIT 2')->fetchAll(PDO::FETCH_COLUMN);
    if (count($n) !== 1) throw new RuntimeException('Hay que indicar de qué negocio es esta web');
    return $n[0];
}

/** Lo agotado no aparece en las listas ni en el buscador. Su página sigue abriendo, para quien tiene el enlace, y vuelve solo con stock. */
function con_stock(array $productos): array
{
    return array_filter($productos, fn ($p) => $p['stock'] > 0);
}

/** Productos activos, por id. Nunca salen costos, ventas ni el stock exacto. */
function productos_de_la_web(string $n): array
{
    $foto = fn ($r) => is_string($r) && preg_match('#^fotos/([0-9a-f-]{36})\.webp$#D', $r, $m) && is_file(CARPETA_FOTOS . "/$n/{$m[1]}.webp") ? "/$r" : null;
    $productos = [];
    foreach (consulta('SELECT p.id, p.nombre, p.marca, p.descripcion, p.precio, p.categoria, p.genero, p.emoji, p.imagen, p.colores,
            (SELECT COALESCE(SUM(m.cantidad), 0) FROM movimientos_stock m WHERE m.negocio_id = p.negocio_id AND m.producto_id = p.id) AS stock
            FROM productos p WHERE p.negocio_id = ? AND p.activo = 1 AND p.precio > 0 ORDER BY p.creado_en DESC, p.nombre', [$n])->fetchAll() as $p) {
        $colores = array_filter(json_decode($p['colores'], true) ?: [], fn ($c) => is_array($c) && is_string($c['nombre'] ?? null));
        // Si la foto de portada es la de un color, ese color es el elegido al abrir y no se repite en la lista.
        // Si varios colores tienen la misma foto, es la de todos juntos: no es ninguno en particular.
        $portada = null;
        $conEsa = count(array_filter($colores, fn ($c) => ($c['imagen'] ?? null) === $p['imagen']));
        foreach ($colores as $k => $c) if ($p['imagen'] && $conEsa === 1 && ($c['imagen'] ?? null) === $p['imagen']) { $portada = $c['nombre']; unset($colores[$k]); break; }
        $tipo = array_values(array_filter(array_column($colores, 'tipo'), 'is_string'))[0] ?? 'Color';
        $productos[$p['id']] = [
            'id' => $p['id'], 'url' => direccion($p), 'name' => $p['nombre'], 'brand' => $p['marca'], 'description' => $p['descripcion'], 'price' => (int) $p['precio'],
            'category' => $p['categoria'], 'gender' => $p['genero'], 'emoji' => $p['emoji'], 'image_url' => $foto($p['imagen']),
            'stock' => max(0, min(20, (int) $p['stock'])), // Alcanza para saber si hay. El número exacto no se publica.
            'main_option' => $portada, 'option_type' => $tipo,
            'variants' => array_values(array_map(fn ($c) => ['id' => $c['nombre'], 'color_name' => $c['nombre'], 'color_hex' => $c['hex'] ?? '#cccccc', 'image_url' => $foto($c['imagen'] ?? null), 'title' => $c['titulo'] ?? null], $colores)),
        ];
    }
    return $productos;
}

/** /producto/perfume-yara-1a2b3c4d5e6f: el nombre es para la gente y Google, el final dice cuál es. */
function direccion(array $p): string
{
    $t = strtr(mb_strtolower(con_marca($p['nombre'], $p['marca'])), ['á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' => 'u', 'ü' => 'u', 'ñ' => 'n', 'ã' => 'a', 'õ' => 'o', 'ẽ' => 'e', 'ĩ' => 'i', 'ũ' => 'u', 'ỹ' => 'y', 'ç' => 'c']);
    $t = substr(trim((string) preg_replace('/[^a-z0-9]+/', '-', $t), '-'), 0, 70);
    return '/producto/' . trim($t, '-') . '-' . substr(str_replace('-', '', $p['id']), 0, 12);
}

/** "Crema corporal" + "Origem". Si el nombre ya trae la marca, no se repite. */
function con_marca(string $nombre, ?string $marca, string $entre = ' '): string
{
    $marca = trim((string) $marca);
    return $marca === '' || mb_stripos($nombre, $marca) !== false ? trim($nombre) : trim($nombre) . $entre . $marca;
}
