<?php
// Corrige nombres, marcas, descripciones y colores de productos ya cargados. Se usa una sola vez y se borra del hosting.
// Va junto a "api", con corregir-datos.php al lado (código y cambios). paso=ver no guarda nada; paso=guardar sí. Repetirlo no cambia nada más.
declare(strict_types=1);
require __DIR__ . '/api/privado/base.php';
require __DIR__ . '/api/privado/tablas.php';
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
$c = require __DIR__ . '/corregir-datos.php';
if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !hash_equals($c['codigo'], (string) ($_POST['codigo'] ?? ''))) { http_response_code(404); exit; }
try {
    $negocios = consulta('SELECT negocio_id FROM negocios')->fetchAll(PDO::FETCH_COLUMN);
    if (count($negocios) !== 1) throw new RuntimeException('Tiene que haber un solo negocio');
    $n = $negocios[0];
    $r = ['cambios' => [], 'saltados' => []];
    $hacer = function () use ($n, $c, &$r) {
        $filas = [];
        foreach (json_decode($c['cambios'], true, 64, JSON_THROW_ON_ERROR) as $id => $x) {
            $hay = consulta('SELECT * FROM productos WHERE negocio_id = ? AND id LIKE ? FOR UPDATE', [$n, "$id%"])->fetchAll();
            if (count($hay) !== 1) { $r['saltados'][] = "$id: hay " . count($hay); continue; }
            $p = $hay[0];
            $colores = json_decode($p['colores'], true) ?: [];
            if (isset($x['opciones'])) {
                // Si alguien ya los cambió a mano, no se tocan.
                if (array_column($colores, 'nombre') !== $x['antes']) { $r['saltados'][] = "{$p['nombre']}: opciones " . json_encode(array_column($colores, 'nombre'), JSON_UNESCAPED_UNICODE); continue; }
                $nuevos = [];
                $una = fn ($o, $foto) => array_filter(['id' => sprintf('%s-%s-4%s-a%s-%s', bin2hex(random_bytes(4)), bin2hex(random_bytes(2)), substr(bin2hex(random_bytes(2)), 1), substr(bin2hex(random_bytes(2)), 1), bin2hex(random_bytes(6))),
                    'nombre' => $o[0], 'tipo' => $x['tipo'] ?? 'Color', 'imagen' => $foto, 'hex' => $o[1]], fn ($v) => $v !== null);
                if (isset($x['portada'])) $nuevos[] = $una($x['portada'], $p['imagen']);
                foreach ($x['opciones'] as $i => $o) $nuevos[] = $una($o, $colores[$i]['imagen'] ?? null);
                $colores = $nuevos;
            }
            $f = array_intersect_key($p, TABLAS['productos']);
            foreach (['precio', 'costo', 'activo', 'stock_minimo'] as $k) $f[$k] = (int) $f[$k];
            $f = array_intersect_key($x, ['nombre' => 1, 'marca' => 1, 'descripcion' => 1]) + $f;
            $f['colores'] = json_encode($colores, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            $f['actualizado_en'] = gmdate('Y-m-d\TH:i:s.000\Z');
            $filas[] = $f;
            $r['cambios'][] = ['id' => $p['id'], 'antes' => array_intersect_key($p, ['nombre' => 1, 'marca' => 1, 'descripcion' => 1, 'colores' => 1]), 'despues' => array_intersect_key($f, ['nombre' => 1, 'marca' => 1, 'descripcion' => 1, 'colores' => 1])];
        }
        if (($_POST['paso'] ?? 'ver') === 'guardar') { guardar_lote($n, ['productos' => $filas], true); $r['guardados'] = count($filas); }
    };
    transaccion($hacer);
    echo json_encode($r, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()], JSON_UNESCAPED_UNICODE);
}
