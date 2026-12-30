<?php
// API de Aura Poty. Todas las llamadas son a api/?r=ACCION
// El aparato manda su permiso en la cabecera X-Aura-Token (algunos hostings borran "Authorization").
declare(strict_types=1);

require __DIR__ . '/privado/base.php';
require __DIR__ . '/privado/tablas.php';

ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

// La app de la tablet se sirve desde https://localhost y la de prueba desde http://localhost:5180.
$origen = $_SERVER['HTTP_ORIGIN'] ?? '';
if (preg_match('#^https?://localhost(:\d+)?$#D', $origen)) {
    header("Access-Control-Allow-Origin: $origen");
    header('Vary: Origin');
    header('Access-Control-Allow-Headers: Content-Type, X-Aura-Token');
    header('Access-Control-Allow-Methods: GET, POST');
    header('Access-Control-Max-Age: 86400');
}
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

function cuerpo(): array
{
    $d = json_decode((string) file_get_contents('php://input'), true);
    if (!is_array($d)) throw new Aviso('Pedido no válido');
    return $d;
}

function sesion(?string $tipo = null): array
{
    $token = $_SERVER['HTTP_X_AURA_TOKEN'] ?? '';
    $huella = hash('sha256', $token);
    $s = $token === '' ? false : consulta('SELECT s.*, u.usuario FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
        WHERE s.huella = ? AND s.usado_en > UTC_TIMESTAMP() - INTERVAL 180 DAY', [$huella])->fetch();
    if (!$s) throw new Aviso('Hay que volver a entrar con usuario y contraseña.', 401);
    if ($tipo !== null && $s['tipo'] !== $tipo) throw new Aviso('Este aparato solo puede consultar.', 403);
    consulta('UPDATE sesiones SET usado_en = UTC_TIMESTAMP() WHERE huella = ?', [$huella]);
    return $s;
}

function entrar(): array
{
    $d = cuerpo();
    $texto = fn (string $k, int $max) => is_string($d[$k] ?? null) ? mb_substr(trim($d[$k]), 0, $max) : '';
    $usuario = mb_strtolower($texto('usuario', 60));
    $clave = is_string($d['clave'] ?? null) ? $d['clave'] : '';
    $tipo = ($d['tipo'] ?? '') === 'vende' ? 'vende' : 'consulta';
    $ip = $_SERVER['REMOTE_ADDR'] ?? '';

    consulta('DELETE FROM intentos WHERE creado_en < UTC_TIMESTAMP() - INTERVAL 1 DAY');
    $fallos = (int) consulta('SELECT COUNT(*) FROM intentos WHERE ip = ? AND creado_en > UTC_TIMESTAMP() - INTERVAL 15 MINUTE', [$ip])->fetchColumn();
    if ($fallos >= 8) throw new Aviso('Demasiados intentos. Esperá 15 minutos y probá de nuevo.', 429);

    $u = consulta('SELECT u.*, n.nombre FROM usuarios u JOIN negocios n ON n.negocio_id = u.negocio_id WHERE u.usuario = ?', [$usuario])->fetch();
    // Si el usuario no existe se compara igual, para que no se note por la demora.
    $bien = password_verify($clave, $u['clave'] ?? '$2y$10$usesomesillystringfore7hnbRJHxXVLeakoG8K30oukPsA.ztMG');
    if (!$u || !$bien) {
        consulta('INSERT INTO intentos (negocio_id, ip, usuario, creado_en) VALUES (?, ?, ?, UTC_TIMESTAMP())', [$u['negocio_id'] ?? null, $ip, $usuario]);
        throw new Aviso('Usuario o contraseña incorrectos.', 401);
    }
    consulta('DELETE FROM intentos WHERE ip = ?', [$ip]);

    $token = bin2hex(random_bytes(32));
    transaccion(function () use ($u, $tipo, $d, $texto, $token) {
        consulta('SELECT negocio_id FROM negocios WHERE negocio_id = ? FOR UPDATE', [$u['negocio_id']]);
        if ($tipo === 'vende') {
            // Vende un solo aparato. Para cambiar de tablet, la persona lo confirma.
            $otro = consulta("SELECT aparato FROM sesiones WHERE negocio_id = ? AND tipo = 'vende'", [$u['negocio_id']])->fetchColumn();
            if ($otro !== false && ($d['reemplazar'] ?? false) !== true) throw new Aviso("Ya hay un aparato que vende: $otro.", 409, 'otro_aparato');
            consulta("DELETE FROM sesiones WHERE negocio_id = ? AND tipo = 'vende'", [$u['negocio_id']]);
        }
        consulta('DELETE FROM sesiones WHERE usado_en < UTC_TIMESTAMP() - INTERVAL 180 DAY');
        consulta('INSERT INTO sesiones (huella, negocio_id, usuario_id, tipo, aparato, creado_en, usado_en) VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP())',
            [hash('sha256', $token), $u['negocio_id'], $u['id'], $tipo, $texto('aparato', 120) ?: 'Aparato']);
    });
    return ['token' => $token, 'usuario' => $u['usuario'], 'negocio' => $u['nombre'], 'servidor_id' => $u['negocio_id'], 'tipo' => $tipo];
}

function cambiar_clave(): array
{
    $s = sesion();
    $d = cuerpo();
    $actual = consulta('SELECT clave FROM usuarios WHERE id = ?', [$s['usuario_id']])->fetchColumn();
    if (!password_verify((string) ($d['actual'] ?? ''), $actual)) throw new Aviso('La contraseña actual no es esa.', 400);
    $nueva = clave_valida((string) ($d['nueva'] ?? ''));
    transaccion(function () use ($s, $nueva) {
        consulta('UPDATE usuarios SET clave = ? WHERE id = ?', [$nueva, $s['usuario_id']]);
        consulta('DELETE FROM sesiones WHERE usuario_id = ? AND huella <> ?', [$s['usuario_id'], $s['huella']]);
    });
    return ['bien' => true];
}

function ruta_foto(string $negocio, mixed $ruta): string
{
    if (!is_string($ruta) || !preg_match(FOTO, $ruta)) throw new Aviso('Foto no válida');
    return CARPETA_FOTOS . "/$negocio/" . basename($ruta);
}

function subir_foto(): array
{
    $s = sesion('vende');
    $destino = ruta_foto($s['negocio_id'], $_GET['ruta'] ?? '');
    $datos = (string) file_get_contents('php://input', false, null, 0, 3000001);
    if (strlen($datos) > 3000000) throw new Aviso('La foto es demasiado pesada', 413);
    $info = @getimagesizefromstring($datos);
    if (!$info || $info['mime'] !== 'image/webp' || max($info[0], $info[1]) > 1100) throw new Aviso('La foto no es WebP de 1000 px');
    if (!is_dir(dirname($destino)) && !mkdir(dirname($destino), 0755, true) && !is_dir(dirname($destino))) throw new Aviso('El servidor no puede guardar fotos', 500);
    $parcial = $destino . '.' . bin2hex(random_bytes(4)) . '.tmp';
    if (file_put_contents($parcial, $datos) !== strlen($datos) || !rename($parcial, $destino)) throw new Aviso('El servidor no pudo guardar la foto', 500);
    return ['bien' => true];
}

try {
    if (!por_https() && !es_red_local()) throw new Aviso('Esta dirección solo funciona con https://', 403);
    $accion = $_GET['r'] ?? '';
    $respuesta = match (($_SERVER['REQUEST_METHOD'] ?? '') . " $accion") {
        'GET estado' => (function () { db(); return ['bien' => true, 'version' => 1]; })(),
        'POST entrar' => entrar(),
        'POST salir' => (function () { consulta('DELETE FROM sesiones WHERE huella = ?', [sesion()['huella']]); return ['bien' => true]; })(),
        'POST clave' => cambiar_clave(),
        'POST enviar' => (function () {
            $s = sesion('vende');
            $lote = cuerpo();
            transaccion(fn () => guardar_lote($s['negocio_id'], $lote));
            return ['bien' => true];
        })(),
        'GET novedades' => novedades(sesion()['negocio_id'], max(0, (int) ($_GET['desde'] ?? 0))),
        'POST fotos_que_faltan' => (function () {
            $s = sesion('vende');
            $rutas = cuerpo()['rutas'] ?? [];
            if (!is_array($rutas) || count($rutas) > 5000) throw new Aviso('Pedido no válido');
            return ['rutas' => array_values(array_filter($rutas, fn ($r) => !is_file(ruta_foto($s['negocio_id'], $r))))];
        })(),
        'POST foto' => subir_foto(),
        'GET foto' => (function () {
            $archivo = ruta_foto(sesion()['negocio_id'], $_GET['ruta'] ?? '');
            if (!is_file($archivo)) throw new Aviso('Esa foto no está', 404);
            header('Content-Type: image/webp');
            header('Content-Length: ' . filesize($archivo));
            readfile($archivo);
            exit;
        })(),
        default => throw new Aviso('No existe', 404),
    };
} catch (Aviso $e) {
    http_response_code($e->estado);
    $respuesta = ['error' => $e->getMessage()] + ($e->tipo ? ['tipo' => $e->tipo] : []);
} catch (Throwable $e) {
    error_log('Aura Poty: ' . $e);
    http_response_code(500);
    $respuesta = ['error' => 'El servidor tuvo un problema. No se perdió nada, probá de nuevo.'];
}
echo json_encode($respuesta, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
