<?php
// Carga el stock de skincare del PDF del 01/01/2027: deja todo lo anterior en cero (no borra nada) y carga 118 productos. Se usa una sola vez y se borra del hosting.
// Va junto a "api", con cargar-datos.php al lado (código y dirección del paquete). Pasos: ver, copia, fotos, guardar. Repetirlos no duplica nada.
declare(strict_types=1);
require __DIR__ . '/api/privado/base.php';
require __DIR__ . '/api/privado/tablas.php';
ini_set('display_errors', '0');
ini_set('memory_limit', '512M');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
$c = require __DIR__ . '/cargar-datos.php';
if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !hash_equals($c['codigo'], (string) ($_POST['codigo'] ?? ''))) { http_response_code(404); exit; }
function bajar(string $url): string
{
    if (is_file($url)) return file_get_contents($url); // Para probarlo sin internet.
    $h = curl_init($url);
    curl_setopt_array($h, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 60]);
    $r = curl_exec($h);
    if ($r === false || curl_getinfo($h, CURLINFO_RESPONSE_CODE) !== 200) throw new RuntimeException('No bajó ' . basename($url));
    return $r;
}
function copia(string $final): int
{
    umask(0077);
    $gz = gzopen("$final.parcial", 'wb9');
    $pdo = db();
    $pdo->exec('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    $pdo->exec('START TRANSACTION WITH CONSISTENT SNAPSHOT');
    $t = "SET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS = 0;\n";
    foreach ($pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN) as $tabla) {
        $t .= "\nDROP TABLE IF EXISTS `$tabla`;\n" . $pdo->query("SHOW CREATE TABLE `$tabla`")->fetch(PDO::FETCH_NUM)[1] . ";\n";
        foreach ($pdo->query("SELECT * FROM `$tabla`") as $f) $t .= "INSERT INTO `$tabla` (`" . implode('`, `', array_keys($f)) . '`) VALUES (' . implode(', ', array_map(fn ($v) => $v === null ? 'NULL' : (is_int($v) || is_float($v) ? (string) $v : $pdo->quote((string) $v)), $f)) . ");\n";
        if (gzwrite($gz, $t) !== strlen($t)) throw new RuntimeException('No se pudo escribir la copia');
        $t = '';
    }
    gzwrite($gz, "\nSET FOREIGN_KEY_CHECKS = 1;\n");
    $pdo->exec('COMMIT');
    if (!gzclose($gz) || !rename("$final.parcial", $final)) throw new RuntimeException('No se guardó la copia');
    return (int) filesize($final);
}
function fijo(string $de): string
{
    $x = sha1("aura-skincare:$de");
    return substr($x, 0, 8) . '-' . substr($x, 8, 4) . '-5' . substr($x, 13, 3) . '-a' . substr($x, 17, 3) . '-' . substr($x, 20, 12);
}
try {
    $negocios = consulta('SELECT negocio_id FROM negocios')->fetchAll(PDO::FETCH_COLUMN);
    if (count($negocios) !== 1) throw new RuntimeException('Tiene que haber un solo negocio');
    $n = $negocios[0];
    $paso = $_POST['paso'] ?? 'ver';
    $lista = json_decode(bajar($c['base'] . '/carga.json'), true, 64, JSON_THROW_ON_ERROR);
    $stocks = array_map('intval', explode(',', $c['stock'])); // El stock exacto no va en el repo, que es público.
    if (count($stocks) !== count($lista)) throw new RuntimeException('El stock no coincide con la lista');
    foreach ($lista as $i => &$x) $x['stock'] = $stocks[$i];
    unset($x);
    $carpeta = CARPETA_FOTOS . "/$n";
    $fotos = [];
    foreach ($lista as $x) foreach (array_merge([$x['imagen'] ?? null], array_column($x['opciones'] ?? [], 'imagen')) as $f) if ($f) $fotos[basename($f)] = true;
    $r = ['paso' => $paso, 'copia' => is_file($c['copia']) ? filesize($c['copia']) : 0];
    if ($paso === 'copia' && !$r['copia']) $r['copia'] = copia($c['copia']);
    if ($paso === 'fotos') {
        $tmp = tempnam(sys_get_temp_dir(), 'aura');
        file_put_contents($tmp, bajar($c['base'] . '/fotos.zip'));
        $z = new ZipArchive();
        if ($z->open($tmp) !== true) throw new RuntimeException('El zip no abre');
        for ($i = 0; $i < $z->numFiles; $i++) {
            $a = $z->getNameIndex($i);
            if (!isset($fotos[$a]) || !preg_match('/^[0-9a-f-]{36}\.webp$/D', $a) || is_file("$carpeta/$a")) continue;
            $d = $z->getFromIndex($i);
            if (!str_starts_with($d, 'RIFF') || file_put_contents("$carpeta/$a.parcial", $d) !== strlen($d) || !rename("$carpeta/$a.parcial", "$carpeta/$a")) throw new RuntimeException("No se guardó $a");
            chmod("$carpeta/$a", 0644);
        }
        $z->close();
        unlink($tmp);
    }
    $faltan = array_values(array_filter(array_keys($fotos), fn ($f) => !is_file("$carpeta/$f")));
    transaccion(function () use ($n, $lista, $paso, $c, $faltan, &$r) {
        consulta('SELECT ultimo_cambio FROM negocios WHERE negocio_id = ? FOR UPDATE', [$n])->fetchColumn();
        $hay = []; $stock = [];
        foreach (consulta('SELECT * FROM productos WHERE negocio_id = ?', [$n])->fetchAll() as $p) $hay[$p['id']] = $p;
        foreach (consulta('SELECT producto_id, SUM(cantidad) AS s FROM movimientos_stock WHERE negocio_id = ? GROUP BY producto_id', [$n])->fetchAll() as $m) $stock[$m['producto_id']] = (int) $m['s'];
        $ya = (bool) consulta('SELECT 1 FROM movimientos_stock WHERE negocio_id = ? AND id = ?', [$n, fijo('listo')])->fetchColumn();
        $ahora = time();
        $iso = fn (int $t) => gmdate('Y-m-d\TH:i:s.000\Z', $t);
        $objetivo = array_fill_keys(array_keys($hay), 0);
        $productos = [];
        foreach ($lista as $x) {
            if (isset($x['existente'])) {
                $v = array_values(array_filter(array_keys($hay), fn ($id) => str_starts_with($id, $x['existente'])));
                if (count($v) !== 1) throw new RuntimeException("No está {$x['nombre']}");
                $f = array_intersect_key($hay[$v[0]], TABLAS['productos']);
                foreach (['precio', 'costo', 'activo', 'stock_minimo'] as $k) $f[$k] = (int) $f[$k];
                $f['precio'] = $x['precio']; $f['activo'] = 1; $f['actualizado_en'] = $iso($ahora);
            } else {
                $f = ['id' => $x['id'], 'nombre' => $x['nombre'], 'marca' => $x['marca'], 'descripcion' => $x['descripcion'], 'precio' => $x['precio'], 'costo' => (int) ($hay[$x['id']]['costo'] ?? 0), 'categoria' => $x['categoria'], 'genero' => $x['genero'],
                    'emoji' => '✨', 'imagen' => $x['imagen'], 'colores' => json_encode($x['opciones'] ?? [], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), 'activo' => 1, 'stock_minimo' => 1, 'creado_en' => $hay[$x['id']]['creado_en'] ?? $iso($ahora - $x['orden']), 'actualizado_en' => $iso($ahora)];
            }
            $objetivo[$f['id']] = $x['stock'];
            $productos[] = $f;
        }
        $mov = [];
        foreach ($objetivo as $id => $quiero) {
            $d = $quiero - ($stock[$id] ?? 0);
            if ($d !== 0) $mov[] = ['id' => $mov ? fijo("stock:$id") : fijo('listo'), 'producto_id' => $id, 'cantidad' => $d, 'tipo' => isset($hay[$id]) ? 'ajuste' : 'inicial', 'motivo' => 'Stock desde cero 01/01/2027', 'venta_id' => null, 'creado_en' => $iso($ahora)];
        }
        $r += ['ya_cargado' => $ya, 'productos_hoy' => count($hay), 'unidades_hoy' => array_sum($stock), 'nuevos' => count(array_filter($lista, fn ($x) => !isset($x['existente']) && !isset($hay[$x['id']]))), 'existentes' => count(array_filter($lista, fn ($x) => isset($x['existente']))),
            'quedan_en_cero' => count(array_filter($objetivo, fn ($q) => $q === 0)), 'movimientos' => count($mov), 'unidades_despues' => array_sum($objetivo), 'fotos_que_faltan' => $faltan,
            'ferias_abiertas' => (int) consulta("SELECT COUNT(*) FROM ferias WHERE negocio_id = ? AND estado = 'abierta'", [$n])->fetchColumn(), 'ventas' => (int) consulta('SELECT COUNT(*) FROM ventas WHERE negocio_id = ?', [$n])->fetchColumn(),
            'antes' => array_map(fn ($p) => [$p['nombre'], $stock[$p['id']] ?? 0], array_values($hay))];
        if ($paso !== 'guardar') return;
        if ($ya) throw new RuntimeException('Ya estaba cargado: no se toca nada');
        if (!is_file($c['copia'])) throw new RuntimeException('Primero la copia');
        if ($faltan) throw new RuntimeException('Faltan fotos');
        guardar_lote($n, ['productos' => $productos, 'movimientos_stock' => $mov], true);
        $r['guardado'] = true;
        $r['unidades_reales'] = (int) consulta('SELECT SUM(cantidad) FROM movimientos_stock WHERE negocio_id = ?', [$n])->fetchColumn();
    });
    echo json_encode($r, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()], JSON_UNESCAPED_UNICODE);
}
