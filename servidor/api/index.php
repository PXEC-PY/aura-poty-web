<?php
// API de Aura Poty. Todas las llamadas son a api/?r=ACCION
// El aparato manda su permiso en la cabecera X-Aura-Token (algunos hostings borran "Authorization").
declare(strict_types=1);

require __DIR__ . '/privado/base.php';
require __DIR__ . '/privado/tablas.php';
require __DIR__ . '/privado/usuarios.php';
require __DIR__ . '/privado/ofertas.php';
require __DIR__ . '/privado/historial.php';

ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");
header_remove('X-Powered-By');
if (por_https()) header('Strict-Transport-Security: max-age=31536000');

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
    $d = json_decode((string) file_get_contents('php://input', false, null, 0, 8000000), true);
    if (!is_array($d)) throw new Aviso('Pedido no válido');
    return $d;
}

function sesion(?string $tipo = null): array
{
    $token = $_SERVER['HTTP_X_AURA_TOKEN'] ?? '';
    $huella = hash('sha256', $token);
    // La web se cierra a los 7 días sin uso. La tablet puede pasar meses sin internet: 180.
    $s = $token === '' ? false : consulta("SELECT s.*, u.usuario, u.rol FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
        WHERE s.huella = ? AND u.activo = 1 AND s.usado_en > UTC_TIMESTAMP() - INTERVAL IF(s.tipo = 'vende', 180, 7) DAY", [$huella])->fetch();
    if (!$s) throw new Aviso('Hay que volver a entrar con usuario y contraseña.', 401);
    if ($tipo !== null && ($s['tipo'] !== $tipo || $s['rol'] === 'consulta')) throw new Aviso('Este aparato solo puede consultar.', 403);
    consulta('UPDATE sesiones SET usado_en = UTC_TIMESTAMP() WHERE huella = ?', [$huella]);
    return $s;
}

/** El aparato que vende manda todo. Un administrador desde la web, todo menos lo que pasa en una feria. */
function sesion_que_carga(): array
{
    $s = sesion();
    if ($s['tipo'] === 'consulta' && $s['rol'] === 'admin') return $s + ['desde_web' => true];
    return sesion('vende') + ['desde_web' => false];
}

function anotar(string $negocio, string $usuario, string $que): void
{
    consulta('INSERT INTO registro (negocio_id, usuario, que, ip, creado_en) VALUES (?, ?, ?, ?, UTC_TIMESTAMP())', [$negocio, $usuario, mb_substr($que, 0, 200), ip()]);
}

/** Cuenta el intento antes de mirar la contraseña. Devuelve cómo borrarlo si estaba bien. */
function contar_intento(string $usuario, ?string $negocio): callable
{
    consulta('DELETE FROM intentos WHERE creado_en < UTC_TIMESTAMP() - INTERVAL 1 DAY');
    $red = red_de(ip());
    consulta('INSERT INTO intentos (negocio_id, ip, usuario, creado_en) VALUES (?, ?, ?, UTC_TIMESTAMP())', [$negocio, $red, $usuario]);
    $id = db()->lastInsertId();
    $n = fn (string $col, string $v) => (int) consulta("SELECT COUNT(*) FROM intentos WHERE $col = ? AND creado_en > UTC_TIMESTAMP() - INTERVAL 15 MINUTE", [$v])->fetchColumn();
    if ($n('ip', $red) > 8 || $n('usuario', $usuario) > 20) {
        consulta('DELETE FROM intentos WHERE id = ?', [$id]);
        throw new Aviso('Demasiados intentos. Esperá 15 minutos y probá de nuevo.', 429);
    }
    // Con $todos se olvidan los errores anteriores. Solo al entrar del todo: si alcanzara con la contraseña,
    // quien la sepa podría probar códigos de 6 números sin límite.
    return fn (bool $todos = true) => $todos
        ? consulta('DELETE FROM intentos WHERE ip = ? AND usuario = ?', [$red, $usuario])
        : consulta('DELETE FROM intentos WHERE id = ?', [$id]);
}

function entrar(): array
{
    $d = cuerpo();
    $texto = fn (string $k, int $max) => is_string($d[$k] ?? null) ? mb_substr(trim($d[$k]), 0, $max) : '';
    $usuario = mb_strtolower($texto('usuario', 60));
    $clave = is_string($d['clave'] ?? null) ? $d['clave'] : '';
    $tipo = ($d['tipo'] ?? '') === 'vende' ? 'vende' : 'consulta';

    $u = consulta('SELECT u.*, n.nombre, COALESCE(u.temporal_vence < UTC_TIMESTAMP(), 0) AS vence FROM usuarios u JOIN negocios n ON n.negocio_id = u.negocio_id WHERE u.usuario = ? AND u.activo = 1', [$usuario])->fetch();
    $olvidar = contar_intento($usuario, $u['negocio_id'] ?? null);
    // Si el usuario no existe se compara igual, para que no se note por la demora.
    $bien = password_verify($clave, $u['clave'] ?? CLAVE_DE_NADIE);
    if (!$u || !$bien) {
        if ($u) anotar($u['negocio_id'], $u['usuario'], 'Contraseña incorrecta');
        throw new Aviso('Usuario o contraseña incorrectos.', 401);
    }
    if ($u['clave_temporal'] && $u['vence']) throw new Aviso('Esa contraseña temporal venció. Pedile otra a un administrador.', 403);
    $paso = null;
    if ($u['doble_clave'] !== null) {
        if ($texto('codigo', 10) === '') {
            $olvidar(false);
            throw new Aviso('Escribí el código de 6 números de tu app de códigos.', 409, 'codigo');
        }
        $paso = paso_de(descifrar($u['doble_clave']), $texto('codigo', 10));
        if ($paso === null || $paso <= $u['doble_paso']) {
            anotar($u['negocio_id'], $u['usuario'], 'Código de 6 números incorrecto');
            throw new Aviso('Ese código no es, o ya se usó. Esperá el siguiente.', 401, 'codigo');
        }
    }
    $olvidar();
    if ($tipo === 'vende' && $u['rol'] === 'consulta') throw new Aviso('Tu usuario es solo para consultar. No puede vender.', 403);
    if ($u['clave_temporal'] && $texto('nueva', 100) === '') throw new Aviso('Esa contraseña es temporal. Elegí una tuya para seguir.', 409, 'nueva');

    $token = bin2hex(random_bytes(32));
    transaccion(function () use ($u, $tipo, $d, $texto, $token, $clave, $paso) {
        consulta('SELECT negocio_id FROM negocios WHERE negocio_id = ? FOR UPDATE', [$u['negocio_id']]);
        if ($tipo === 'vende') {
            // Vende un solo aparato. Para cambiar de tablet, la persona lo confirma.
            $otro = consulta("SELECT aparato FROM sesiones WHERE negocio_id = ? AND tipo = 'vende'", [$u['negocio_id']])->fetchColumn();
            if ($otro !== false && ($d['reemplazar'] ?? false) !== true) throw new Aviso("Ya hay un aparato que vende: $otro.", 409, 'otro_aparato');
            consulta("DELETE FROM sesiones WHERE negocio_id = ? AND tipo = 'vende'", [$u['negocio_id']]);
        }
        // El código se gasta recién acá, cuando ya no falta nada más. Cada uno sirve una sola vez.
        if ($paso !== null && consulta('UPDATE usuarios SET doble_paso = ? WHERE id = ? AND doble_paso < ?', [$paso, $u['id'], $paso])->rowCount() !== 1) {
            throw new Aviso('Ese código ya se usó. Esperá el siguiente.', 401, 'codigo');
        }
        if ($u['clave_temporal']) {
            $nueva = (string) $d['nueva'];
            if ($nueva === $clave) throw new Aviso('La contraseña nueva tiene que ser distinta de la temporal.');
            consulta('UPDATE usuarios SET clave = ?, clave_temporal = 0 WHERE id = ?', [clave_valida($nueva, $u['usuario']), $u['id']]);
        }
        consulta('DELETE FROM sesiones WHERE usado_en < UTC_TIMESTAMP() - INTERVAL 180 DAY');
        consulta('DELETE FROM registro WHERE creado_en < UTC_TIMESTAMP() - INTERVAL 1 YEAR');
        $aparato = $texto('aparato', 120) ?: 'Aparato';
        consulta('INSERT INTO sesiones (huella, id, negocio_id, usuario_id, tipo, aparato, creado_en, usado_en) VALUES (?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP())',
            [hash('sha256', $token), uuid(), $u['negocio_id'], $u['id'], $tipo, $aparato]);
        anotar($u['negocio_id'], $u['usuario'], ($tipo === 'vende' ? 'Entró para vender: ' : 'Entró para consultar: ') . $aparato);
    });
    return ['token' => $token, 'usuario' => $u['usuario'], 'negocio' => $u['nombre'], 'servidor_id' => $u['negocio_id'], 'tipo' => $tipo];
}

function ruta_foto(string $negocio, mixed $ruta): string
{
    if (!is_string($ruta) || !preg_match(FOTO, $ruta)) throw new Aviso('Foto no válida');
    return CARPETA_FOTOS . "/$negocio/" . basename($ruta);
}

function subir_foto(): array
{
    $s = sesion_que_carga();
    $destino = ruta_foto($s['negocio_id'], $_GET['ruta'] ?? '');
    $datos = (string) file_get_contents('php://input', false, null, 0, 3000001);
    if (strlen($datos) > 3000000) throw new Aviso('La foto es demasiado pesada', 413);
    $info = @getimagesizefromstring($datos);
    // Los iPhone no saben crear WebP: mandan JPEG y se convierte acá.
    if ($info && $info['mime'] === 'image/jpeg' && max($info[0], $info[1]) <= 1100 && function_exists('imagewebp')) {
        $img = @imagecreatefromstring($datos);
        ob_start();
        $bien = $img && imagewebp($img, null, 82);
        $datos = (string) ob_get_clean();
        $info = $bien ? @getimagesizefromstring($datos) : false;
    }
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
        'GET estado' => (function () { db();
            // privado/app.txt: última versión de la app de la tablet (aura-poty.apk, al lado de index.html).
            return ['bien' => true, 'version' => 1, 'app' => trim((string) @file_get_contents(__DIR__ . '/privado/app.txt')) ?: null,
                // privado/mapa.txt: "sin-buscador" o "sin-camino" apagan ese servicio gratis del mapa en la app.
                'mapa' => trim((string) @file_get_contents(__DIR__ . '/privado/mapa.txt')) ?: null];
        })(),
        'POST entrar' => entrar(),
        'POST salir' => (function () { consulta('DELETE FROM sesiones WHERE huella = ?', [sesion()['huella']]); return ['bien' => true]; })(),
        'GET yo' => (function () { $s = sesion(); return ['usuario' => $s['usuario'], 'rol' => $s['rol'], 'doble' => tiene_doble($s)]; })(),
        'POST clave' => cambiar_clave(),
        'POST doble_empezar' => doble_empezar(),
        'POST doble_confirmar' => doble_confirmar(),
        'POST doble_sacar' => doble_sacar(),
        'GET administrar' => administrar(),
        'POST usuario_nuevo' => usuario_nuevo(),
        'POST usuario_cambiar' => usuario_cambiar(),
        'POST aparato_cerrar' => aparato_cerrar(),
        'GET ofertas' => ofertas(),
        'POST oferta_guardar' => oferta_guardar(),
        'POST oferta_sacar' => oferta_sacar(),
        'POST oferta_no' => oferta_no(),
        'POST envio_guardar' => envio_guardar(),
        'POST choque_visto' => choque_visto(),
        'POST enviar' => (function () {
            $s = sesion_que_carga();
            $lote = cuerpo();
            transaccion(fn () => guardar_lote($s['negocio_id'], $lote, $s['desde_web'], fn (string $que) => anotar($s['negocio_id'], $s['usuario'], $que),
                isset($_GET['desde']) ? max(0, (int) $_GET['desde']) : null));
            return ['bien' => true];
        })(),
        'GET novedades' => novedades(sesion()['negocio_id'], max(0, (int) ($_GET['desde'] ?? 0))),
        'POST historial_guardar' => historial_guardar(),
        'GET historial' => historial(sesion()['negocio_id'], max(0, (int) ($_GET['desde'] ?? 0))),
        'POST fotos_que_faltan' => (function () {
            $s = sesion_que_carga();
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
