<?php
// Histórico de sincronizaciones: lo arma cada aparato y acá se guarda tal cual, para verlo desde todos.
declare(strict_types=1);

function historial_guardar(): array
{
    $s = sesion_que_carga();
    $registros = cuerpo()['registros'] ?? null;
    if (!is_array($registros) || count($registros) > 50) throw new Aviso('Pedido no válido');
    $instante = fn ($v) => is_string($v) && preg_match('/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/D', $v);
    $borrados = borrados($s['negocio_id'])['historial'] ?? [];
    foreach ($registros as $r) {
        if (!is_array($r) || !is_string($r['id'] ?? null) || !preg_match('/^[0-9a-f-]{36}$/D', $r['id']) || !$instante($r['empezo_en'] ?? null)
            || (($r['termino_en'] ?? null) !== null && !$instante($r['termino_en'])) || !in_array($r['estado'] ?? null, ['bien', 'error', 'cortada'], true)
            || !is_string($r['detalle'] ?? null) || strlen($r['detalle']) > 4000000 || !historial_valido(json_decode($r['detalle'], true))) throw new Aviso('Pedido no válido');
        if (isset($borrados[$r['id']])) continue;
        // Reenviar el mismo no cambia nada.
        consulta('INSERT IGNORE INTO historial (id, negocio_id, aparato, usuario, empezo_en, termino_en, estado, mensaje, detalle, creado_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())',
            [$r['id'], $s['negocio_id'], $s['aparato'], $s['usuario'], $r['empezo_en'], $r['termino_en'] ?? null, $r['estado'], is_string($r['mensaje'] ?? null) ? mb_substr($r['mensaje'], 0, 500) : null, $r['detalle']]);
    }
    return ['bien' => true];
}

/** Los otros aparatos lo muestran: tiene que tener la forma esperada. */
function historial_valido(mixed $d): bool
{
    $lista = fn ($x) => is_array($x) && array_values($x) === $x;
    if (!is_array($d) || !is_int($d['ofertas'] ?? null)) return false;
    foreach (['ventas', 'productos', 'stock', 'ferias'] as $k) if (!$lista($d[$k] ?? null)) return false;
    foreach ($d['ventas'] as $v) {
        if (!is_array($v) || !is_string($v['creado_en'] ?? null) || !$lista($v['items'] ?? null)) return false;
        foreach (['total', 'efectivo', 'transferencia'] as $k) if (!is_int($v[$k] ?? null)) return false;
        foreach ($v['items'] as $i) if (!is_array($i) || !is_string($i['nombre'] ?? null) || !is_int($i['cantidad'] ?? null)) return false;
    }
    foreach ($d['productos'] as $p) if (!is_string($p)) return false;
    foreach ($d['stock'] as $m) if (!is_string($m['nombre'] ?? null) || !is_int($m['cantidad'] ?? null)) return false;
    foreach ($d['ferias'] as $f) if (!is_string($f['nombre'] ?? null) || !is_string($f['estado'] ?? null)) return false;
    return true;
}

function historial(string $negocio, int $desde, int $pagina = 20): array
{
    $filas = consulta("SELECT orden, id, aparato, usuario, empezo_en, termino_en, estado, mensaje, detalle FROM historial WHERE negocio_id = ? AND orden > ? ORDER BY orden LIMIT $pagina", [$negocio, $desde])->fetchAll();
    $cursor = $filas ? (int) end($filas)['orden'] : $desde;
    return ['registros' => array_map(fn ($f) => array_diff_key($f, ['orden' => 1]), $filas), 'cursor' => $cursor, 'hay_mas' => count($filas) === $pagina];
}
