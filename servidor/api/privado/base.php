<?php
// Configuración, conexión y respuestas. Lo usan la API y el instalador.
declare(strict_types=1);

const RUTA_CONFIG = __DIR__ . '/config.php';
const RUTA_CODIGO = __DIR__ . '/codigo.php';
const VERSION = 3; // Subirla cuando cambian las tablas, y agregar el paso en actualizar.php
const CARPETA_FOTOS = __DIR__ . '/fotos';

ini_set('zend.exception_ignore_args', '1'); // Que ninguna contraseña termine en el registro de errores.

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

function config(): array
{
    if (!is_file(RUTA_CONFIG)) throw new Aviso('El servidor todavía no está instalado. Abrí instalar.php', 503);
    return require RUTA_CONFIG;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $config = config();
        $pdo = conectar($config);
        if (($config['version'] ?? 1) < VERSION) {
            require_once __DIR__ . '/actualizar.php';
            actualizar($pdo, $config);
        }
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
        || (strtolower($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https' && viene_de_cloudflare());
}

// https://www.cloudflare.com/ips/ (lista del 28/09/2023, la vigente al 31/12/2026)
const CLOUDFLARE = ['173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18', '108.162.192.0/18',
    '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14',
    '172.64.0.0/13', '131.0.72.0/22', '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32', '2405:8100::/32',
    '2a06:98c0::/29', '2c0f:f248::/32'];

function en_rango(string $ip, string $rango): bool
{
    [$red, $bits] = explode('/', $rango);
    $a = @inet_pton($ip);
    $b = inet_pton($red);
    if ($a === false || strlen($a) !== strlen($b)) return false;
    $enteros = intdiv((int) $bits, 8);
    $resto = (int) $bits % 8;
    if (substr($a, 0, $enteros) !== substr($b, 0, $enteros)) return false;
    return $resto === 0 || (ord($a[$enteros]) ^ ord($b[$enteros])) >> (8 - $resto) === 0;
}

function viene_de_cloudflare(): bool
{
    foreach (CLOUDFLARE as $rango) if (en_rango($_SERVER['REMOTE_ADDR'] ?? '', $rango)) return true;
    return false;
}

/** La IP de la persona. A la cabecera de Cloudflare se le cree solo si la conexión viene de Cloudflare: cualquiera la puede inventar. */
function ip(): string
{
    $real = $_SERVER['HTTP_CF_CONNECTING_IP'] ?? '';
    return filter_var($real, FILTER_VALIDATE_IP) && viene_de_cloudflare() ? $real : ($_SERVER['REMOTE_ADDR'] ?? '');
}

/** Para contar intentos. En IPv6 una casa tiene millones de direcciones: se cuenta la red (/64). */
function red_de(string $ip): string
{
    $b = @inet_pton($ip);
    return $b !== false && strlen($b) === 16 && !str_starts_with($ip, '::ffff:') ? inet_ntop(substr($b, 0, 8) . str_repeat("\0", 8)) . '/64' : $ip;
}

// ── Lo que se guarda cifrado en la base. La llave está en config.php, fuera de la base. ──
function cifrar(string $texto, string $llave): string
{
    $iv = random_bytes(12);
    $c = openssl_encrypt($texto, 'aes-256-gcm', (string) hex2bin($llave), OPENSSL_RAW_DATA, $iv, $sello);
    return base64_encode($iv . $sello . $c);
}

function descifrar(string $dato): string
{
    $b = (string) base64_decode($dato, true);
    $t = openssl_decrypt(substr($b, 28), 'aes-256-gcm', (string) hex2bin(config()['llave']), OPENSSL_RAW_DATA, substr($b, 0, 12), substr($b, 12, 16));
    if ($t === false) throw new RuntimeException('No se pudo descifrar: la llave de config.php no es la de esta base.');
    return $t;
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

function guardar_config(array $config): void
{
    $parcial = RUTA_CONFIG . '.' . bin2hex(random_bytes(4)) . '.tmp.php';
    if (file_put_contents($parcial, "<?php\nreturn " . var_export($config, true) . ";\n") === false || !rename($parcial, RUTA_CONFIG)) {
        throw new Aviso('No se pudo guardar la configuración.', 500);
    }
    @chmod(RUTA_CONFIG, 0600);
    if (function_exists('opcache_invalidate')) @opcache_invalidate(RUTA_CONFIG, true);
}

function usuario_valido(string $usuario): string
{
    $usuario = mb_strtolower(trim($usuario));
    if (!preg_match('/^[a-z0-9._-]{3,60}$/D', $usuario)) throw new Aviso('El usuario va sin espacios ni acentos, de 3 letras o más.');
    return $usuario;
}

function clave_valida(string $clave, string $usuario): string
{
    $c = mb_strtolower($clave);
    if (str_contains($c, $usuario) || str_contains($c, 'aurapoty') || count(array_unique(str_split($c))) < 5
        || preg_match('/^(0?123456789\d*|qwerty.*|(contrase(n|ñ)a|password)\d*)$/u', $c)) {
        throw new Aviso('Esa contraseña es fácil de adivinar. No uses tu usuario ni el nombre del negocio.');
    }
    if (strlen($clave) < 10) throw new Aviso('La contraseña tiene que tener 10 caracteres o más.');
    if (strlen($clave) > 72) throw new Aviso('La contraseña es demasiado larga (máximo 72).');
    if (esta_filtrada($clave)) throw new Aviso('Esa contraseña ya apareció en robos de datos de otros sitios. Elegí otra.');
    return password_hash($clave, PASSWORD_BCRYPT, ['cost' => 12]);
}

/** Consulta en Have I Been Pwned. Se mandan 5 letras de la huella, nunca la contraseña. Si no responde, sigue sin este control. */
function esta_filtrada(string $clave, ?string $lista = null): bool
{
    $h = strtoupper(sha1($clave));
    if ($lista === null) {
        if (!function_exists('curl_init')) return false;
        $c = curl_init('https://api.pwnedpasswords.com/range/' . substr($h, 0, 5));
        curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 2, CURLOPT_TIMEOUT => 4, CURLOPT_HTTPHEADER => ['Add-Padding: true'], CURLOPT_USERAGENT => 'php']);
        $lista = curl_exec($c);
        if (!is_string($lista) || curl_getinfo($c, CURLINFO_RESPONSE_CODE) !== 200) return false;
    }
    return (bool) preg_match('/^' . substr($h, 5) . ':[1-9]/m', $lista);
}
