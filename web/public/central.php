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
