<?php
// Cambia fotos de productos y de sus opciones (foto vieja => foto nueva). No toca precio, stock ni textos. Se usa una vez y se borra del hosting.
// Va junto a "api", con fotos-datos.php al lado (código y dirección del paquete). Pasos: ver, copia, fotos, guardar. Repetirlos no cambia nada.
declare(strict_types=1);
require __DIR__ . '/api/privado/base.php';
require __DIR__ . '/api/privado/tablas.php';
ini_set('display_errors', '0');
ini_set('memory_limit', '512M');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
$c = require __DIR__ . '/fotos-datos.php';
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
try {
    $negocios = consulta('SELECT negocio_id FROM negocios')->fetchAll(PDO::FETCH_COLUMN);
    if (count($negocios) !== 1) throw new RuntimeException('Tiene que haber un solo negocio');
    $n = $negocios[0];
    $paso = $_POST['paso'] ?? 'ver';
    $cambios = json_decode(bajar($c['base'] . '/cambios.json'), true, 8, JSON_THROW_ON_ERROR); // "fotos/vieja.webp" => "fotos/nueva.webp"
    // También vale "id del producto|Opción" (o "id|" para la portada) => foto nueva.
    foreach ($cambios as $v => $f) if (!preg_match('#^(fotos/[0-9a-f-]{36}\.webp|[0-9a-f-]{36}\|.{0,40})$#Du', (string) $v) || !preg_match('#^fotos/[0-9a-f-]{36}\.webp$#D', $f)) throw new RuntimeException('Nombre raro');
    $carpeta = CARPETA_FOTOS . "/$n";
    $fotos = array_flip(array_map('basename', $cambios));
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
    transaccion(function () use ($n, $cambios, $paso, $c, $faltan, &$r) {
        consulta('SELECT ultimo_cambio FROM negocios WHERE negocio_id = ? FOR UPDATE', [$n])->fetchColumn();
        $ahora = gmdate('Y-m-d\TH:i:s.000\Z');
        $productos = []; $usadas = [];
        foreach (consulta('SELECT * FROM productos WHERE negocio_id = ?', [$n])->fetchAll() as $p) {
            $f = array_intersect_key($p, TABLAS['productos']);
            foreach (['precio', 'costo', 'activo', 'stock_minimo'] as $k) $f[$k] = (int) $f[$k];
            $toca = false;
            $id = $f['id'] . '|';
            if (isset($cambios[$id])) { $usadas[$id] = true; $toca = $f['imagen'] !== $cambios[$id]; $f['imagen'] = $cambios[$id]; }
            elseif (isset($cambios[$f['imagen'] ?? ''])) { $usadas[$f['imagen']] = true; $f['imagen'] = $cambios[$f['imagen']]; $toca = true; }
            $ops = json_decode($f['colores'] ?: '[]', true, 16, JSON_THROW_ON_ERROR);
            foreach ($ops as &$o) if (is_array($o) && isset($cambios[$id . ($o['nombre'] ?? '')]) && ($o['nombre'] ?? '') !== '') { $k = $id . $o['nombre']; $usadas[$k] = true; $toca = $toca || $o['imagen'] !== $cambios[$k]; $o['imagen'] = $cambios[$k]; }
            elseif (is_array($o) && isset($cambios[$o['imagen'] ?? ''])) { $usadas[$o['imagen']] = true; $o['imagen'] = $cambios[$o['imagen']]; $toca = true; }
            unset($o);
            if (!$toca) continue;
            $f['colores'] = json_encode($ops, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            $f['actualizado_en'] = $ahora;
            $productos[] = $f;
        }
        $r += ['productos_a_cambiar' => count($productos), 'fotos' => count($cambios), 'no_usadas' => array_values(array_diff(array_keys($cambios), array_keys($usadas))), 'fotos_que_faltan' => $faltan,
            'unidades' => (int) consulta('SELECT SUM(cantidad) FROM movimientos_stock WHERE negocio_id = ?', [$n])->fetchColumn(), 'ferias_abiertas' => (int) consulta("SELECT COUNT(*) FROM ferias WHERE negocio_id = ? AND estado = 'abierta'", [$n])->fetchColumn()];
        if ($paso !== 'guardar') return;
        if (!is_file($c['copia'])) throw new RuntimeException('Primero la copia');
        if ($faltan) throw new RuntimeException('Faltan fotos');
        if ($productos) guardar_lote($n, ['productos' => $productos], true);
        $r['guardado'] = true;
    });
    echo json_encode($r, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()], JSON_UNESCAPED_UNICODE);
}
