<?php
// Ofertas de la web pública: un producto con precio rebajado, con o sin fecha de fin.
declare(strict_types=1);

function ofertas(): array
{
    $s = admin();
    return ['ofertas' => consulta('SELECT o.id, o.producto_id, o.precio, o.termina_en, p.nombre, p.precio AS precio_normal, p.activo AS producto_activo
        FROM ofertas o JOIN productos p ON p.negocio_id = o.negocio_id AND p.id = o.producto_id WHERE o.negocio_id = ? ORDER BY o.creado_en DESC, p.nombre', [$s['negocio_id']])->fetchAll(),
        'no' => (object) ajuste_web($s['negocio_id'], 'ofertas_no'), 'envio' => envio($s['negocio_id']),
        'choques' => consulta("SELECT id, tabla, fila_id, nombre, campo, quedo, otro, quedo_de, DATE_FORMAT(creado_en, '%Y-%m-%dT%H:%i:%s.000Z') AS creado_en
            FROM choques WHERE negocio_id = ? AND visto = 0 ORDER BY creado_en DESC, id LIMIT 100", [$s['negocio_id']])->fetchAll()];
}

/** ¿Lo que hay ahora es lo que la persona vio al decidir? Solo lo manda la tablet, que pudo decidir sin internet. */
function cambio_ajeno(array $d, array|false $hay): bool
{
    if (!array_key_exists('visto', $d)) return false;
    $v = $d['visto'];
    return is_array($v) ? !$hay || $hay['precio'] !== ($v['precio'] ?? null) || $hay['termina_en'] !== ($v['termina_en'] ?? null) : (bool) $hay;
}

/** Una por producto: guardar otra del mismo producto cambia la que había. */
function oferta_guardar(): array
{
    $s = admin();
    $d = cuerpo();
    $producto = is_string($d['producto_id'] ?? null) ? $d['producto_id'] : '';
    $precio = $d['precio'] ?? null;
    $termina = $d['termina_en'] ?? null;
    // "dias" se cuenta desde que se publica: una oferta aceptada sin internet no pierde días en el camino.
    if (isset($d['dias'])) {
        if (!is_int($d['dias']) || $d['dias'] < 1 || $d['dias'] > 60) throw new Aviso('La cantidad de días no es válida.');
        $termina = gmdate('Y-m-d\TH:i:s.000\Z', time() + $d['dias'] * 86400);
    }
    if ($termina !== null && (!is_string($termina) || !preg_match('/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/D', $termina))) throw new Aviso('La fecha de fin no es válida.');
    if ($termina !== null && strcmp($termina, gmdate('Y-m-d\TH:i:s.000\Z')) <= 0) throw new Aviso('La fecha de fin ya pasó.');
    transaccion(function () use ($s, $producto, $precio, $termina, $d) {
        $p = consulta('SELECT nombre, precio FROM productos WHERE negocio_id = ? AND id = ? FOR UPDATE', [$s['negocio_id'], $producto])->fetch();
        if (!$p) throw new Aviso('Elegí un producto.');
        if (!is_int($precio) || $precio < 1 || $precio >= $p['precio']) throw new Aviso('El precio de oferta tiene que ser menor que el normal.');
        $hay = consulta("SELECT precio, termina_en, DATE_FORMAT(creado_en, '%Y-%m-%dT%H:%i:%s.000Z') AS puesta FROM ofertas WHERE negocio_id = ? AND producto_id = ?", [$s['negocio_id'], $producto])->fetch();
        if (cambio_ajeno($d, $hay) && (!$hay || $hay['precio'] !== $precio)) {
            $hecho = is_string($d['hecho_en'] ?? null) ? $d['hecho_en'] : '';
            if (!$hay) throw new Aviso('mientras tanto la sacaron en el sistema.');
            $gana = strcmp($hecho, $hay['puesta']) > 0;
            choque($s['negocio_id'], 'ofertas', $producto, $p['nombre'], 'precio', $gana ? $precio : $hay['precio'], $gana ? $hay['precio'] : $precio, $gana ? 'tablet' : 'sistema', $hecho);
            if (!$gana) return;
        }
        consulta('INSERT INTO ofertas (id, negocio_id, producto_id, precio, termina_en, creado_en) VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP())
            ON DUPLICATE KEY UPDATE precio = VALUES(precio), termina_en = VALUES(termina_en), creado_en = VALUES(creado_en)',
            [uuid(), $s['negocio_id'], $producto, $precio, $termina]);
        anotar($s['negocio_id'], $s['usuario'], "Puso en oferta {$p['nombre']}");
    });
    return ['bien' => true];
}

function oferta_sacar(): array
{
    $s = admin();
    $d = cuerpo();
    $de = [$s['negocio_id'], is_string($d['id'] ?? null) ? $d['id'] : ''];
    $hay = consulta('SELECT precio, termina_en FROM ofertas WHERE negocio_id = ? AND id = ?', $de)->fetch();
    if ($hay && cambio_ajeno($d, $hay)) throw new Aviso('mientras tanto la cambiaron en el sistema. Mirá cómo quedó y sacala si querés.', 409);
    consulta('DELETE FROM ofertas WHERE negocio_id = ? AND id = ?', $de);
    return ['bien' => true];
}

/** La persona ya eligió con qué valor quedarse. */
function choque_visto(): array
{
    $s = admin();
    $id = cuerpo()['id'] ?? null;
    consulta('UPDATE choques SET visto = 1 WHERE negocio_id = ? AND id = ?', [$s['negocio_id'], is_string($id) ? $id : '']);
    return ['bien' => true];
}

function ajuste_web(string $negocio, string $clave): array
{
    $v = consulta('SELECT valor FROM ajustes_web WHERE negocio_id = ? AND clave = ?', [$negocio, $clave])->fetchColumn();
    return is_string($v) ? (json_decode($v, true) ?: []) : [];
}

function guardar_ajuste_web(string $negocio, string $clave, array $valor): void
{
    consulta('INSERT INTO ajustes_web (negocio_id, clave, valor) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE valor = VALUES(valor)',
        [$negocio, $clave, json_encode($valor, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_FORCE_OBJECT)]);
}

/** Una sugerencia rechazada no vuelve a aparecer por 14 días. */
function oferta_no(): array
{
    $s = admin();
    $producto = cuerpo()['producto_id'] ?? null;
    if (!is_string($producto) || !consulta('SELECT 1 FROM productos WHERE negocio_id = ? AND id = ?', [$s['negocio_id'], $producto])->fetch()) throw new Aviso('Elegí un producto.');
    transaccion(function () use ($s, $producto) {
        $ahora = gmdate('Y-m-d\TH:i:s.000\Z');
        $no = array_filter(ajuste_web($s['negocio_id'], 'ofertas_no'), fn ($hasta) => is_string($hasta) && strcmp($hasta, $ahora) > 0);
        guardar_ajuste_web($s['negocio_id'], 'ofertas_no', [$producto => gmdate('Y-m-d\TH:i:s.000\Z', time() + 14 * 86400)] + $no);
    });
    return ['bien' => true];
}

/** Delivery gratis: apagado hasta que un administrador lo prenda. */
function envio(string $negocio): array
{
    return ajuste_web($negocio, 'envio') + ['activo' => false, 'desde' => 100000, 'cosmeticos' => 3, 'ciudades' => 'Asunción, Luque, San Lorenzo y Fernando de la Mora'];
}

function envio_guardar(): array
{
    $s = admin();
    $d = cuerpo();
    [$activo, $desde, $cosmeticos, $ciudades] = [$d['activo'] ?? null, $d['desde'] ?? null, $d['cosmeticos'] ?? null, is_string($d['ciudades'] ?? null) ? trim($d['ciudades']) : ''];
    // En 0 esa condición no se usa.
    if (!is_bool($activo) || !is_int($desde) || $desde < 0 || $desde > 100000000 || !is_int($cosmeticos) || $cosmeticos < 0 || $cosmeticos > 100) throw new Aviso('Revisá el monto y la cantidad.');
    if ($activo && !$desde && !$cosmeticos) throw new Aviso('Poné un monto o una cantidad de productos.');
    if ($ciudades === '' || mb_strlen($ciudades) > 200) throw new Aviso('Escribí a qué ciudades llega.');
    $nuevo = compact('activo', 'desde', 'cosmeticos', 'ciudades');
    $hay = envio($s['negocio_id']);
    if (is_array($d['visto'] ?? null) && $hay != $nuevo && $hay != array_intersect_key($d['visto'], $hay)) {
        $decir = fn (array $e) => ($e['activo'] ? 'activado' : 'apagado') . ", desde Gs. {$e['desde']} o {$e['cosmeticos']} cosméticos, en {$e['ciudades']}";
        choque($s['negocio_id'], 'envio', 'envio', 'Delivery gratis', 'envio', $decir($nuevo), $decir($hay), 'tablet', (string) ($d['hecho_en'] ?? ''));
    }
    guardar_ajuste_web($s['negocio_id'], 'envio', $nuevo);
    anotar($s['negocio_id'], $s['usuario'], $activo ? 'Activó el delivery gratis en la web' : 'Apagó el delivery gratis en la web');
    return ['bien' => true];
}
