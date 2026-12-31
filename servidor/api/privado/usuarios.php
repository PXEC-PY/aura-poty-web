<?php
// Usuarios, permisos, código de 6 números y aparatos conectados.
// admin: todo. vende: tablet y web. consulta: solo mirar en la web.
declare(strict_types=1);

const ROLES = ['admin', 'vende', 'consulta'];
// Huella de una contraseña al azar que nadie conoce, con el mismo costo que las de verdad.
const CLAVE_DE_NADIE = '$2y$12$usesomesillystringfore7hnbRJHxXVLeakoG8K30oukPsA.ztMG';
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

// ── Código de 6 números (TOTP, RFC 6238: Google Authenticator y parecidas) ──
function codigo_en(string $secreto, int $paso): string
{
    $bits = '';
    foreach (str_split($secreto) as $c) $bits .= str_pad(decbin((int) strpos(BASE32, $c)), 5, '0', STR_PAD_LEFT);
    $clave = implode('', array_map(fn ($b) => chr((int) bindec($b)), array_filter(str_split($bits, 8), fn ($b) => strlen($b) === 8)));
    $h = hash_hmac('sha1', pack('J', $paso), $clave, true);
    $n = unpack('N', substr($h, ord($h[19]) & 0xf, 4))[1] & 0x7fffffff;
    return str_pad((string) ($n % 1000000), 6, '0', STR_PAD_LEFT);
}

/** Paso al que corresponde el código, o null. Acepta 30 segundos de diferencia de reloj. */
function paso_de(string $secreto, string $codigo): ?int
{
    $codigo = preg_replace('/\s/', '', $codigo);
    $ahora = intdiv(time(), 30);
    foreach ([$ahora, $ahora - 1, $ahora + 1] as $p) if (hash_equals(codigo_en($secreto, $p), $codigo)) return $p;
    return null;
}

function tiene_doble(array $s): bool
{
    return consulta('SELECT doble_clave IS NOT NULL FROM usuarios WHERE id = ?', [$s['usuario_id']])->fetchColumn() == 1;
}

// ── Mi cuenta ───────────────────────────────────────────────────────────────
/** Para lo delicado se vuelve a pedir la contraseña: una notebook abierta no alcanza. */
function confirmar_clave(array $s, array $d, string $campo = 'mi_clave'): void
{
    $olvidar = contar_intento($s['usuario'], $s['negocio_id']);
    $actual = consulta('SELECT clave FROM usuarios WHERE id = ?', [$s['usuario_id']])->fetchColumn();
    if (!is_string($d[$campo] ?? null) || !password_verify($d[$campo], $actual)) throw new Aviso('Tu contraseña actual no es esa.');
    $olvidar();
}

function cambiar_clave(): array
{
    $s = sesion();
    $d = cuerpo();
    confirmar_clave($s, $d, 'actual');
    $nueva = clave_valida(is_string($d['nueva'] ?? null) ? $d['nueva'] : '', $s['usuario']);
    transaccion(function () use ($s, $nueva) {
        consulta('UPDATE usuarios SET clave = ?, clave_temporal = 0 WHERE id = ?', [$nueva, $s['usuario_id']]);
        consulta('DELETE FROM sesiones WHERE usuario_id = ? AND huella <> ?', [$s['usuario_id'], $s['huella']]);
        anotar($s['negocio_id'], $s['usuario'], 'Cambió su contraseña');
    });
    return ['bien' => true];
}

function doble_empezar(): array
{
    $s = sesion();
    confirmar_clave($s, cuerpo());
    if (tiene_doble($s)) throw new Aviso('Ya lo tenés activado.');
    $secreto = '';
    for ($i = 0; $i < 32; $i++) $secreto .= BASE32[random_int(0, 31)];
    $cuenta = rawurlencode('Aura Poty:' . $s['usuario']);
    return ['secreto' => $secreto, 'enlace' => "otpauth://totp/$cuenta?secret=$secreto&issuer=" . rawurlencode('Aura Poty')];
}

/** Recién se activa cuando la persona demuestra que su app da el código correcto. */
function doble_confirmar(): array
{
    $s = sesion();
    $d = cuerpo();
    confirmar_clave($s, $d);
    $secreto = is_string($d['secreto'] ?? null) ? $d['secreto'] : '';
    if (!preg_match('/^[A-Z2-7]{32}$/D', $secreto)) throw new Aviso('Pedido no válido');
    $paso = paso_de($secreto, is_string($d['codigo'] ?? null) ? $d['codigo'] : '');
    if ($paso === null) throw new Aviso('Ese código no es. Fijate que la hora del teléfono sea automática.');
    transaccion(function () use ($s, $secreto, $paso) {
        consulta('UPDATE usuarios SET doble_clave = ?, doble_paso = ? WHERE id = ? AND doble_clave IS NULL', [cifrar($secreto, config()['llave']), $paso, $s['usuario_id']]);
        anotar($s['negocio_id'], $s['usuario'], 'Activó el código de 6 números');
    });
    return ['bien' => true];
}

function doble_sacar(): array
{
    $s = sesion();
    confirmar_clave($s, cuerpo());
    transaccion(function () use ($s) {
        consulta('UPDATE usuarios SET doble_clave = NULL WHERE id = ?', [$s['usuario_id']]);
        anotar($s['negocio_id'], $s['usuario'], 'Sacó el código de 6 números');
    });
    return ['bien' => true];
}

// ── Administradores ─────────────────────────────────────────────────────────
function admin(): array
{
    $s = sesion();
    if ($s['rol'] !== 'admin') throw new Aviso('Solo un administrador puede hacer esto.', 403);
    return $s;
}

function administrar(): array
{
    $s = admin();
    $n = [$s['negocio_id']];
    $iso = "'%Y-%m-%dT%H:%i:%s.000Z'";
    return [
        'usuarios' => consulta("SELECT id, usuario, rol, activo, clave_temporal, doble_clave IS NOT NULL AS doble FROM usuarios WHERE negocio_id = ? ORDER BY activo DESC, usuario", $n)->fetchAll(),
        'aparatos' => consulta("SELECT s.id, u.usuario, s.tipo, s.aparato, DATE_FORMAT(s.usado_en, $iso) AS usado_en, s.huella = ? AS este
            FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id WHERE s.negocio_id = ? ORDER BY s.usado_en DESC", [$s['huella'], $s['negocio_id']])->fetchAll(),
        'registro' => consulta("SELECT id, usuario, que, ip, DATE_FORMAT(creado_en, $iso) AS creado_en FROM registro WHERE negocio_id = ? ORDER BY id DESC LIMIT 100", $n)->fetchAll(),
        'yo' => $s['usuario_id'],
    ];
}

function clave_temporal(): string
{
    $letras = 'abcdefghjkmnpqrstuvwxyz23456789';
    $t = '';
    for ($i = 0; $i < 12; $i++) $t .= ($i && $i % 4 === 0 ? '-' : '') . $letras[random_int(0, strlen($letras) - 1)];
    return $t;
}

function rol_de(array $d): string
{
    if (!in_array($d['rol'] ?? null, ROLES, true)) throw new Aviso('Elegí qué puede hacer.');
    return $d['rol'];
}

function usuario_nuevo(): array
{
    $s = admin();
    $d = cuerpo();
    confirmar_clave($s, $d);
    $usuario = usuario_valido(is_string($d['usuario'] ?? null) ? $d['usuario'] : '');
    $rol = rol_de($d);
    $clave = clave_temporal();
    transaccion(function () use ($s, $usuario, $rol, $clave) {
        if (consulta('SELECT 1 FROM usuarios WHERE usuario = ?', [$usuario])->fetch()) throw new Aviso('Ese usuario ya existe. Probá con otro nombre.');
        consulta('INSERT INTO usuarios (id, negocio_id, usuario, clave, rol, clave_temporal, temporal_vence, creado_en) VALUES (?, ?, ?, ?, ?, 1, UTC_TIMESTAMP() + INTERVAL 3 DAY, UTC_TIMESTAMP())',
            [uuid(), $s['negocio_id'], $usuario, password_hash($clave, PASSWORD_BCRYPT, ['cost' => 12]), $rol]);
        anotar($s['negocio_id'], $s['usuario'], "Creó el usuario $usuario ($rol)");
    });
    return ['usuario' => $usuario, 'clave' => $clave];
}

/** que: rol, clave (nueva temporal), doble (sacar el código), sacar, volver. */
function usuario_cambiar(): array
{
    $s = admin();
    $d = cuerpo();
    confirmar_clave($s, $d);
    return transaccion(function () use ($s, $d) {
        // Un cambio por vez, para que dos administradores no se saquen entre sí y quede el negocio sin ninguno.
        consulta('SELECT negocio_id FROM negocios WHERE negocio_id = ? FOR UPDATE', [$s['negocio_id']]);
        $u = consulta('SELECT * FROM usuarios WHERE negocio_id = ? AND id = ?', [$s['negocio_id'], is_string($d['id'] ?? null) ? $d['id'] : ''])->fetch();
        if (!$u) throw new Aviso('Ese usuario no existe.', 404);
        $que = $d['que'] ?? '';
        if ($u['id'] === $s['usuario_id'] && $que !== 'rol') throw new Aviso('Con tu propio usuario, hacelo desde "Mi cuenta".');
        $r = ['bien' => true];
        $cerrar = true;
        switch ($que) {
            case 'rol':
                $rol = rol_de($d);
                consulta('UPDATE usuarios SET rol = ? WHERE id = ?', [$rol, $u['id']]);
                $nota = "Cambió el permiso de {$u['usuario']} a $rol";
                $cerrar = $rol === 'consulta'; // Si vendía, la tablet deja de poder mandar.
                break;
            case 'clave':
                $r['clave'] = clave_temporal();
                consulta('UPDATE usuarios SET clave = ?, clave_temporal = 1, temporal_vence = UTC_TIMESTAMP() + INTERVAL 3 DAY WHERE id = ?', [password_hash($r['clave'], PASSWORD_BCRYPT, ['cost' => 12]), $u['id']]);
                $nota = "Dio una contraseña temporal a {$u['usuario']}";
                break;
            case 'doble':
                consulta('UPDATE usuarios SET doble_clave = NULL WHERE id = ?', [$u['id']]);
                $nota = "Sacó el código de 6 números de {$u['usuario']}";
                break;
            case 'sacar':
                consulta('UPDATE usuarios SET activo = 0 WHERE id = ?', [$u['id']]);
                $nota = "Sacó a {$u['usuario']}";
                break;
            case 'volver':
                consulta('UPDATE usuarios SET activo = 1 WHERE id = ?', [$u['id']]);
                $nota = "Volvió a habilitar a {$u['usuario']}";
                break;
            default:
                throw new Aviso('Pedido no válido');
        }
        if (!consulta("SELECT 1 FROM usuarios WHERE negocio_id = ? AND rol = 'admin' AND activo = 1", [$s['negocio_id']])->fetch()) {
            throw new Aviso('Tiene que quedar por lo menos un administrador.');
        }
        if ($cerrar) consulta('DELETE FROM sesiones WHERE usuario_id = ? AND huella <> ?', [$u['id'], $s['huella']]);
        anotar($s['negocio_id'], $s['usuario'], $nota);
        return $r;
    });
}

function aparato_cerrar(): array
{
    $s = admin();
    $id = cuerpo()['id'] ?? null;
    $a = consulta('SELECT s.aparato, u.usuario FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id WHERE s.negocio_id = ? AND s.id = ?', [$s['negocio_id'], is_string($id) ? $id : ''])->fetch();
    if ($a) transaccion(function () use ($s, $id, $a) {
        consulta('DELETE FROM sesiones WHERE negocio_id = ? AND id = ?', [$s['negocio_id'], $id]);
        anotar($s['negocio_id'], $s['usuario'], "Cerró un aparato de {$a['usuario']}: {$a['aparato']}");
    });
    return ['bien' => true];
}
