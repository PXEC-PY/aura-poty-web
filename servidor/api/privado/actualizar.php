<?php
// Lleva una base ya instalada a la versión actual. Corre sola la primera vez que se usa el sistema nuevo.
declare(strict_types=1);

function actualizar(PDO $pdo, array $config): void
{
    if (!$pdo->query("SELECT GET_LOCK('aura_actualizar', 30)")->fetchColumn()) throw new Aviso('El servidor se está actualizando. Probá en un minuto.', 503);
    $config = config(); // Otro pedido pudo terminarla mientras este esperaba.
    $hay = function (string $tabla, string $columna) use ($pdo): bool {
        $st = $pdo->prepare('SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?');
        $st->execute([$tabla, $columna]);
        return (bool) $st->fetch();
    };
    foreach (require __DIR__ . '/esquema.php' as $sql) $pdo->exec($sql);
    // 1 -> 2: permisos por usuario. El que instaló el sistema queda como administrador.
    if (!$hay('usuarios', 'rol')) {
        $pdo->exec("ALTER TABLE usuarios ADD COLUMN rol ENUM('admin', 'vende', 'consulta') NOT NULL DEFAULT 'admin' AFTER clave,
            ADD COLUMN activo TINYINT NOT NULL DEFAULT 1 AFTER rol, ADD COLUMN clave_temporal TINYINT NOT NULL DEFAULT 0 AFTER activo,
            ADD COLUMN doble_clave VARCHAR(64) NULL AFTER clave_temporal, ADD COLUMN doble_paso BIGINT NOT NULL DEFAULT 0 AFTER doble_clave");
    }
    if (!$hay('sesiones', 'id')) {
        $pdo->exec('DELETE FROM sesiones'); // Hay que volver a entrar una vez.
        $pdo->exec('ALTER TABLE sesiones ADD COLUMN id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE AFTER huella');
    }
    // 2 -> 3: la contraseña temporal vence y el secreto del código de 6 números se guarda cifrado.
    if (!$hay('usuarios', 'temporal_vence')) {
        $pdo->exec('ALTER TABLE usuarios ADD COLUMN temporal_vence DATETIME NULL AFTER clave_temporal, MODIFY doble_clave VARCHAR(160) NULL');
    }
    if (!isset($config['llave'])) {
        $config['llave'] = bin2hex(random_bytes(32));
        guardar_config($config); // Antes de cifrar: si algo se corta, la llave ya está guardada.
    }
    $st = $pdo->prepare('UPDATE usuarios SET doble_clave = ? WHERE id = ?');
    foreach ($pdo->query('SELECT id, doble_clave FROM usuarios WHERE CHAR_LENGTH(doble_clave) = 32')->fetchAll() as $u) $st->execute([cifrar($u['doble_clave'], $config['llave']), $u['id']]);
    // Pruebas para borrar, a pedido: los SET con los ids + servidor/borrar-pruebas.sql. Se sube a mano, corre una vez y se saca.
    $borrar = __DIR__ . '/borrar-pruebas.sql';
    if (is_file($borrar)) {
        try {
            foreach (explode(";\n", file_get_contents($borrar)) as $sql) if (trim($sql) !== '') $pdo->exec($sql);
        } catch (Throwable $e) { // Que no frene al sistema: no se borró nada.
            $pdo->exec('ROLLBACK');
            error_log('borrar-pruebas: ' . $e->getMessage());
        }
        unlink($borrar);
    }
    guardar_config(['version' => VERSION] + $config);
    $pdo->query("SELECT RELEASE_LOCK('aura_actualizar')")->fetchColumn();
}
