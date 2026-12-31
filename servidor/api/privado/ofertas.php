<?php
// Ofertas de la web pública: un producto con precio rebajado, con o sin fecha de fin.
declare(strict_types=1);

function ofertas(): array
{
    $s = admin();
    return ['ofertas' => consulta('SELECT o.id, o.producto_id, o.precio, o.termina_en, p.nombre, p.precio AS precio_normal, p.activo AS producto_activo
        FROM ofertas o JOIN productos p ON p.negocio_id = o.negocio_id AND p.id = o.producto_id WHERE o.negocio_id = ? ORDER BY o.creado_en DESC, p.nombre', [$s['negocio_id']])->fetchAll(),
        'no' => (object) ajuste_web($s['negocio_id'], 'ofertas_no'), 'envio' => envio($s['negocio_id'])];
}

/** Una por producto: guardar otra del mismo producto cambia la que había. */
function oferta_guardar(): array
{
    $s = admin();
    $d = cuerpo();
    $producto = is_string($d['producto_id'] ?? null) ? $d['producto_id'] : '';
    $precio = $d['precio'] ?? null;
    $termina = $d['termina_en'] ?? null;
    if ($termina !== null && (!is_string($termina) || !preg_match('/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/D', $termina))) throw new Aviso('La fecha de fin no es válida.');
    if ($termina !== null && strcmp($termina, gmdate('Y-m-d\TH:i:s.000\Z')) <= 0) throw new Aviso('La fecha de fin ya pasó.');
    transaccion(function () use ($s, $producto, $precio, $termina) {
        $p = consulta('SELECT nombre, precio FROM productos WHERE negocio_id = ? AND id = ?', [$s['negocio_id'], $producto])->fetch();
        if (!$p) throw new Aviso('Elegí un producto.');
        if (!is_int($precio) || $precio < 1 || $precio >= $p['precio']) throw new Aviso('El precio de oferta tiene que ser menor que el normal.');
        consulta('INSERT INTO ofertas (id, negocio_id, producto_id, precio, termina_en, creado_en) VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP())
            ON DUPLICATE KEY UPDATE precio = VALUES(precio), termina_en = VALUES(termina_en)',
            [uuid(), $s['negocio_id'], $producto, $precio, $termina]);
        anotar($s['negocio_id'], $s['usuario'], "Puso en oferta {$p['nombre']}");
    });
    return ['bien' => true];
}

function oferta_sacar(): array
{
    $s = admin();
    $id = cuerpo()['id'] ?? null;
    consulta('DELETE FROM ofertas WHERE negocio_id = ? AND id = ?', [$s['negocio_id'], is_string($id) ? $id : '']);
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
    guardar_ajuste_web($s['negocio_id'], 'envio', compact('activo', 'desde', 'cosmeticos', 'ciudades'));
    anotar($s['negocio_id'], $s['usuario'], $activo ? 'Activó el delivery gratis en la web' : 'Apagó el delivery gratis en la web');
    return ['bien' => true];
}
