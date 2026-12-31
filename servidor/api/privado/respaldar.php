<?php
// Copia diaria de la base, para el cron del hosting: php .../api/privado/respaldar.php /ruta/fuera/de/la/web
// Deja aura-AAAA-MM-DD.sql.gz y guarda las últimas 30. Para volver atrás se importa en phpMyAdmin.
// Las fotos y config.php no van: config.php tiene la llave de los códigos de 6 números, hay que cuidarlo aparte.
declare(strict_types=1);
if (isset($_SERVER['REQUEST_METHOD'])) { http_response_code(404); exit; }
require __DIR__ . '/base.php';

$carpeta = rtrim($argv[1] ?? '', '/');
if ($carpeta === '' || !is_dir($carpeta)) { fwrite(STDERR, "Falta la carpeta para las copias\n"); exit(1); }
umask(0077);
$final = "$carpeta/aura-" . date('Y-m-d') . '.sql.gz';
$parcial = "$final.parcial";
$gz = gzopen($parcial, 'wb9');
$anotar = function (string $t) use ($gz) { if (gzwrite($gz, $t) !== strlen($t)) throw new RuntimeException('No se pudo escribir la copia'); };
$pdo = db();
$pdo->exec('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ');
$pdo->exec('START TRANSACTION WITH CONSISTENT SNAPSHOT'); // Todas las tablas del mismo instante, sin frenar las ventas.
$anotar("SET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS = 0;\n");
foreach ($pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN) as $tabla) {
    $crear = $pdo->query("SHOW CREATE TABLE `$tabla`")->fetch(PDO::FETCH_NUM)[1];
    $anotar("\nDROP TABLE IF EXISTS `$tabla`;\n$crear;\n");
    $filas = $pdo->query("SELECT * FROM `$tabla`");
    while ($f = $filas->fetch()) {
        $anotar("INSERT INTO `$tabla` (`" . implode('`, `', array_keys($f)) . '`) VALUES (' . implode(', ', array_map(fn ($v) => $v === null ? 'NULL' : (is_int($v) || is_float($v) ? (string) $v : $pdo->quote((string) $v)), $f)) . ");\n");
    }
}
$anotar("\nSET FOREIGN_KEY_CHECKS = 1;\n");
if (!gzclose($gz) || !rename($parcial, $final)) { fwrite(STDERR, "No se pudo guardar la copia\n"); exit(1); }
$copias = glob("$carpeta/aura-????-??-??.sql.gz") ?: [];
sort($copias);
foreach (array_slice($copias, 0, -30) as $vieja) unlink($vieja);
