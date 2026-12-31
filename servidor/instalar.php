<?php
// Instalación por única vez: conecta con MySQL, crea las tablas y el primer usuario.
// Pide el código de api/privado/codigo.php, para que solo pueda instalar quien subió los archivos.
declare(strict_types=1);
require __DIR__ . '/api/privado/base.php';
header('Cache-Control: no-store');
header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
ini_set('display_errors', '0');

$instalado = is_file(RUTA_CONFIG);
$error = null;
$listo = false;
$v = fn (string $k, string $def = '') => is_string($_POST[$k] ?? null) ? trim($_POST[$k]) : $def;

if (!$instalado && $_SERVER['REQUEST_METHOD'] === 'POST') {
    try {
        if (!por_https() && !es_red_local()) throw new Aviso('Abrí esta página con https:// antes de instalar.');
        $codigo = is_file(RUTA_CODIGO) ? (string) require RUTA_CODIGO : '';
        if (strlen($codigo) < 8 || !hash_equals($codigo, $v('codigo'))) {
            sleep(1);
            throw new Aviso('El código de instalación no es ese.');
        }
        $usuario = usuario_valido($v('usuario'));
        $negocio = $v('negocio');
        if ($negocio === '' || mb_strlen($negocio) > 120) throw new Aviso('Falta el nombre del negocio.');
        $clave = clave_valida((string) ($_POST['clave'] ?? ''), $usuario);
        if (!is_writable(__DIR__ . '/api/privado')) throw new Aviso('El servidor no puede escribir en api/privado. Revisá los permisos de esa carpeta (755).');

        $config = ['host' => $v('db_host', 'localhost'), 'base' => $v('db_base'), 'usuario' => $v('db_usuario'), 'clave' => (string) ($_POST['db_clave'] ?? ''), 'version' => VERSION, 'llave' => bin2hex(random_bytes(32))];
        try {
            $pdo = conectar($config);
        } catch (PDOException) {
            throw new Aviso('No se pudo entrar a la base de datos. Revisá el nombre de la base, el usuario y su contraseña.');
        }
        foreach (require __DIR__ . '/api/privado/esquema.php' as $sql) $pdo->exec($sql);
        $existe = $pdo->prepare('SELECT 1 FROM usuarios WHERE usuario = ?');
        $existe->execute([$usuario]);
        if ($existe->fetch()) throw new Aviso('Ese usuario ya existe en esta base. Usá otro nombre o una base vacía.');
        $pdo->beginTransaction();
        $id = uuid();
        $a = '1970-01-01T00:00:00.000Z'; // Así vale lo que la tablet ya tenía cargado (por ejemplo, la casa).
        $pdo->prepare('INSERT INTO negocios (negocio_id, nombre, creado_en, actualizado_en, cambio, ultimo_cambio) VALUES (?, ?, ?, ?, 1, 1)')->execute([$id, $negocio, $a, $a]);
        $pdo->prepare("INSERT INTO usuarios (id, negocio_id, usuario, clave, rol, creado_en) VALUES (?, ?, ?, ?, 'admin', UTC_TIMESTAMP())")->execute([uuid(), $id, $usuario, $clave]);
        guardar_config($config);
        $pdo->commit();
        $listo = true;
        // Ya no hacen falta: se borran solos.
        @unlink(RUTA_CODIGO);
        @unlink(__FILE__);
    } catch (Aviso $e) {
        $error = $e->getMessage();
    } catch (Throwable $e) {
        error_log('Aura Poty, instalar: ' . $e);
        $error = 'No se pudo instalar. Mirá el registro de errores del hosting.';
    }
}
if ($instalado) { // Volvieron al copiar una versión nueva encima.
    @unlink(RUTA_CODIGO);
    @unlink(__FILE__);
}
$h = fn (string $t) => htmlspecialchars($t, ENT_QUOTES, 'UTF-8');
?>
<!doctype html>
<html lang="es">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Instalar Aura Poty</title>
<style>
  body { font: 16px/1.5 system-ui, sans-serif; background: #fbf8f3; color: #151413; margin: 0; padding: 24px 16px; }
  main { max-width: 520px; margin: auto; }
  h1 { font-size: 28px; margin: 0 0 8px; }
  h2 { font-size: 18px; margin: 28px 0 8px; }
  label { display: block; margin: 12px 0; font-weight: 500; }
  input { display: block; box-sizing: border-box; width: 100%; min-height: 46px; margin-top: 4px; padding: 0 12px; font: inherit; border: 1px solid #a8864f; border-radius: 10px; background: #fff; }
  button, .boton { display: block; box-sizing: border-box; width: 100%; padding: 14px; margin-top: 20px; font: inherit; font-weight: 600; text-align: center; background: #c9a874; color: #151413; border: 0; border-radius: 10px; text-decoration: none; }
  small { display: block; font-weight: 400; color: #444039; }
  .error { background: #fff; border: 2px solid #b02a1c; color: #b02a1c; border-radius: 10px; padding: 12px; }
</style>
<main>
<?php if ($listo): ?>
  <h1>Listo, quedó instalado</h1>
  <p>Ya podés entrar con el usuario y la contraseña que elegiste. Ese usuario es administrador: desde Ajustes puede crear los demás.</p>
  <?php clearstatcache(); if (is_file(__FILE__)): ?><p class="error">Borrá el archivo <b>instalar.php</b> del servidor, porque no se pudo borrar solo.</p><?php endif ?>
  <a class="boton" href="./">Entrar al sistema</a>
<?php elseif ($instalado): ?>
  <h1>Ya está instalado</h1>
  <p>Esta página ya no hace nada. Podés borrar el archivo <b>instalar.php</b>.</p>
  <a class="boton" href="./">Ir al sistema</a>
<?php else: ?>
  <h1>Instalar Aura Poty</h1>
  <p>Se hace una sola vez. Antes creá la base de datos vacía.</p>
  <?php if ($error): ?><p class="error" role="alert"><?= $h($error) ?></p><?php endif ?>
  <form method="post" autocomplete="off">
    <label>Código de instalación <small>Está en el archivo CODIGO.txt que vino con el paquete.</small><input name="codigo" value="<?= $h($v('codigo')) ?>" required></label>
    <h2>Base de datos</h2>
    <label>Servidor <small>Casi siempre es localhost.</small><input name="db_host" value="<?= $h($v('db_host', 'localhost')) ?>" required></label>
    <label>Nombre de la base<input name="db_base" value="<?= $h($v('db_base')) ?>" required></label>
    <label>Usuario de la base <small>En XAMPP es root.</small><input name="db_usuario" value="<?= $h($v('db_usuario')) ?>" required></label>
    <label>Contraseña de la base <small>En XAMPP va vacía.</small><input name="db_clave" type="password" autocomplete="new-password"></label>
    <h2>Para entrar al sistema</h2>
    <label>Nombre del negocio<input name="negocio" value="<?= $h($v('negocio', 'Aura Poty')) ?>" required></label>
    <label>Usuario administrador<input name="usuario" value="<?= $h($v('usuario')) ?>" required></label>
    <label>Contraseña nueva <small>10 caracteres o más.</small><input name="clave" type="password" minlength="10" autocomplete="new-password" required></label>
    <button>Instalar</button>
  </form>
<?php endif ?>
</main>
