<?php
// Configuración, conexión y respuestas. Lo usan la API y el instalador.
declare(strict_types=1);

const RUTA_CONFIG = __DIR__ . '/config.php';
const RUTA_CODIGO = __DIR__ . '/codigo.php';
const CARPETA_FOTOS = __DIR__ . '/fotos';

/** Error que se le puede mostrar a la persona. */
final class Aviso extends Exception
{
    public function __construct(string $mensaje, public int $estado = 400, public ?string $tipo = null)
    {
        parent::__construct($mensaje);
    }
}

function conectar(array $c): PDO
{
    $pdo = new PDO("mysql:host={$c['host']};dbname={$c['base']};charset=utf8mb4", $c['usuario'], $c['clave'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    $pdo->exec("SET SESSION sql_mode = 'STRICT_ALL_TABLES,NO_ENGINE_SUBSTITUTION'");
    return $pdo;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        if (!is_file(RUTA_CONFIG)) throw new Aviso('El servidor todavía no está instalado. Abrí instalar.php', 503);
        $pdo = conectar(require RUTA_CONFIG);
    }
    return $pdo;
}

function consulta(string $sql, array $p = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($p);
    return $st;
}

function transaccion(callable $fn): mixed
{
    db()->beginTransaction();
    try {
        $r = $fn();
        db()->commit();
        return $r;
    } catch (Throwable $e) {
        if (db()->inTransaction()) db()->rollBack();
        throw $e;
    }
}

function por_https(): bool
{
    return (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off')
        || (string) ($_SERVER['SERVER_PORT'] ?? '') === '443'
        || strtolower($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
}

/** Tu PC o la red de tu casa. Es el único lugar donde se acepta entrar sin HTTPS. */
function es_red_local(): bool
{
    $host = strtolower((string) preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? ''));
    return $host === 'localhost'
        || (bool) preg_match('/^(127|10)\.\d+\.\d+\.\d+$|^192\.168\.\d+\.\d+$|^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/', $host);
}

function uuid(): string
{
    $b = random_bytes(16);
    $b[6] = chr((ord($b[6]) & 0x0f) | 0x40);
    $b[8] = chr((ord($b[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4));
}

function clave_valida(string $clave): string
{
    if (strlen($clave) < 10) throw new Aviso('La contraseña tiene que tener 10 caracteres o más.');
    if (strlen($clave) > 72) throw new Aviso('La contraseña es demasiado larga (máximo 72).');
    return password_hash($clave, PASSWORD_BCRYPT);
}
