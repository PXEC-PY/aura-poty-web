<?php
// Ofertas de la web pública: un producto con precio rebajado, con o sin fecha de fin.
declare(strict_types=1);

function ofertas(): array
{
    $s = admin();
    return ['ofertas' => consulta('SELECT o.id, o.producto_id, o.precio, o.termina_en, p.nombre, p.precio AS precio_normal, p.activo AS producto_activo
        FROM ofertas o JOIN productos p ON p.negocio_id = o.negocio_id AND p.id = o.producto_id WHERE o.negocio_id = ? ORDER BY o.creado_en DESC, p.nombre', [$s['negocio_id']])->fetchAll()];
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
