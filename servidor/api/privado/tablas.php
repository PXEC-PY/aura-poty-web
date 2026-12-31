<?php
// Qué datos se aceptan y cómo se guardan. Todo lo que llega de un aparato pasa por acá.
declare(strict_types=1);

// columna => [regla, opcional?]. El orden de las tablas respeta las dependencias.
const TABLAS = [
    'negocios' => ['nombre' => 'texto:120', 'casa_lugar' => 'texto:200?', 'casa_lat' => 'grados:90?', 'casa_lng' => 'grados:180?',
        'creado_en' => 'instante', 'actualizado_en' => 'instante'],
    'productos' => ['id' => 'id', 'nombre' => 'texto:200', 'marca' => 'texto:120?', 'descripcion' => 'texto:5000?', 'precio' => 'entero', 'costo' => 'entero',
        'categoria' => 'texto:80', 'genero' => 'uno:femenino,masculino,unisex', 'emoji' => 'texto:32?', 'imagen' => 'foto?', 'colores' => 'lista',
        'activo' => 'uno:0,1', 'stock_minimo' => 'entero', 'creado_en' => 'instante', 'actualizado_en' => 'instante'],
    'ferias' => ['id' => 'id', 'nombre' => 'texto:200', 'sale_de' => 'texto:200?', 'lugar' => 'texto:200?', 'lat' => 'grados:90?', 'lng' => 'grados:180?',
        'fecha' => 'dia', 'hora' => 'hora?', 'estado' => 'uno:preparada,abierta,cerrada', 'personas' => 'entero?', 'gastos_confirmados' => 'uno:0,1',
        'abierta_en' => 'instante?', 'cerrada_en' => 'instante?', 'creado_en' => 'instante', 'actualizado_en' => 'instante'],
    'gastos' => ['id' => 'id', 'feria_id' => 'id', 'tipo' => 'uno:combustible,comida,stand,otros', 'estimado' => 'entero', 'gastado' => 'entero?',
        'creado_en' => 'instante', 'actualizado_en' => 'instante'],
    'ventas' => ['id' => 'id', 'feria_id' => 'id?', 'total' => 'entero', 'efectivo' => 'entero', 'transferencia' => 'entero', 'anulada_en' => 'instante?',
        'creado_en' => 'instante', 'actualizado_en' => 'instante'],
    'venta_items' => ['id' => 'id', 'venta_id' => 'id', 'producto_id' => 'id', 'nombre' => 'texto:200', 'cantidad' => 'entero', 'precio' => 'entero',
        'costo' => 'entero', 'creado_en' => 'instante'],
    'movimientos_stock' => ['id' => 'id', 'producto_id' => 'id', 'cantidad' => 'movimiento', 'tipo' => 'uno:inicial,compra,venta,anulacion,ajuste',
        'motivo' => 'texto:300?', 'venta_id' => 'id?', 'creado_en' => 'instante'],
];
const MAXIMO = 999999999999;
const FOTO = '#^fotos/[0-9a-f-]{36}\.webp$#D';

function revisar(string $tabla, mixed $fila): array
{
    if (!is_array($fila)) throw new Aviso("Dato no válido en $tabla");
    $r = [];
    foreach (TABLAS[$tabla] as $col => $regla) {
        $v = $fila[$col] ?? null;
        $opcional = str_ends_with($regla, '?');
        if ($v === null) {
            if (!$opcional) throw new Aviso("Falta $col en $tabla");
            $r[$col] = null;
            continue;
        }
        [$tipo, $arg] = explode(':', rtrim($regla, '?') . ':');
        $bien = match ($tipo) {
            'id' => is_string($v) && preg_match('/^[0-9a-f-]{36}$/D', $v),
            'texto' => is_string($v) && mb_check_encoding($v, 'UTF-8') && mb_strlen($v) <= (int) $arg,
            'entero' => is_int($v) && $v >= 0 && $v <= MAXIMO,
            'movimiento' => is_int($v) && $v !== 0 && abs($v) <= MAXIMO,
            'uno' => (is_string($v) || is_int($v)) && in_array((string) $v, explode(',', $arg), true),
            'grados' => (is_int($v) || is_float($v)) && abs($v) <= (float) $arg,
            'instante' => is_string($v) && preg_match('/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/D', $v),
            'dia' => is_string($v) && preg_match('/^\d{4}-\d\d-\d\d$/D', $v),
            'hora' => is_string($v) && preg_match('/^\d\d:\d\d$/D', $v),
            'foto' => is_string($v) && (preg_match(FOTO, $v) || preg_match('#^demo/p\d{1,3}\.webp$#D', $v)),
            'lista' => is_string($v) && strlen($v) <= 20000 && is_array(json_decode($v, true)),
        };
        if (!$bien) throw new Aviso("Dato no válido: $col en $tabla");
        $r[$col] = $v;
    }
    return $r;
}

/** Guarda un lote de un aparato que vende. Mandarlo dos veces deja lo mismo que mandarlo una. */
function guardar_lote(string $negocio, array $lote, bool $desde_web = false, ?callable $anotar = null, ?int $desde = null): void
{
    $de = $desde_web ? 'sistema' : 'tablet';
    // Un solo envío por vez y por negocio: así los números de "cambio" salen en orden y nadie se saltea uno.
    $cambio = (int) consulta('SELECT ultimo_cambio FROM negocios WHERE negocio_id = ? FOR UPDATE', [$negocio])->fetchColumn();
    $anotar ??= fn (string $que) => null;
    $ventas = [];
    $borrados = borrados($negocio);
    if ($desde !== null) avisar_ajustes($negocio, (array) ($lote['movimientos_stock'] ?? []), $desde, $de);
    foreach (TABLAS as $tabla => $columnas) {
        $filas = $lote[$tabla] ?? [];
        if (!is_array($filas) || count($filas) > 5000) throw new Aviso("Demasiados datos juntos en $tabla");
        foreach ($filas as $cruda) {
            $f = revisar($tabla, $cruda);
            if (isset($borrados[$tabla][$f['id'] ?? '']) || isset($borrados['ventas'][$f['venta_id'] ?? ''])) continue;
            $clave = $tabla === 'negocios' ? [$negocio] : [$negocio, $f['id']];
            $donde = $tabla === 'negocios' ? 'negocio_id = ?' : 'negocio_id = ? AND id = ?';
            $hay = consulta("SELECT * FROM $tabla WHERE $donde", $clave)->fetch();
            // Desde la web un administrador hace todo, menos vender en una feria, empezarla o terminarla: eso es solo de la tablet.
            if ($desde_web && in_array($tabla, ['ventas', 'movimientos_stock'], true)) {
                $de_feria = $tabla === 'ventas' ? ($hay ?: $f)['feria_id'] : ($f['venta_id'] === null ? null
                    : consulta('SELECT feria_id FROM ventas WHERE negocio_id = ? AND id = ?', [$negocio, $f['venta_id']])->fetchColumn());
                if ($de_feria !== null) throw new Aviso('Las ventas de una feria se cargan y se borran en la tablet.', 403);
            }
            if ($tabla === 'ferias' && $desde_web) {
                if (!$hay && $f['estado'] !== 'preparada') throw new Aviso('Las ferias se empiezan y se terminan en la tablet.', 403);
                if ($hay) $f = array_intersect_key($hay, ['estado' => 1, 'abierta_en' => 1, 'cerrada_en' => 1]) + $f;
            }
            if ($hay) {
                $antes = is_array($cruda['antes'] ?? null) ? revisar($tabla, $cruda['antes'] + ['id' => $f['id'] ?? null]) : null;
                $nuevo = $antes ? mezclar($negocio, $tabla, $hay, $f, $antes, $de) : modificacion($tabla, $hay, $f);
                if (!$nuevo) continue;
                if ($tabla === 'productos') {
                    $queda = $nuevo + $hay;
                    if ($queda['precio'] !== $hay['precio']) $anotar("Precio de {$queda['nombre']}: de {$hay['precio']} a {$queda['precio']}");
                    if ($queda['costo'] !== $hay['costo']) $anotar("Costo de {$queda['nombre']}: de {$hay['costo']} a {$queda['costo']}");
                    if ((int) $queda['activo'] !== (int) $hay['activo']) $anotar(($queda['activo'] ? 'Activó ' : 'Desactivó ') . $queda['nombre']);
                }
                $nuevo['cambio'] = ++$cambio;
                $sets = implode(', ', array_map(fn ($c) => "$c = ?", array_keys($nuevo)));
                consulta("UPDATE $tabla SET $sets WHERE $donde", [...array_values($nuevo), ...$clave]);
            } else {
                if ($tabla === 'negocios') throw new Aviso('El negocio no existe');
                if ($tabla === 'ventas') $ventas[$f['id']] = $f['total'];
                if ($tabla === 'ventas' && $f['efectivo'] + $f['transferencia'] !== $f['total']) throw new Aviso('Una venta tiene un pago que no coincide con el total');
                if ($tabla === 'venta_items' && $f['cantidad'] < 1) throw new Aviso('Una venta tiene una cantidad no válida');
                if ($tabla === 'productos') $anotar("Cargó {$f['nombre']}");
                if ($tabla === 'movimientos_stock' && in_array($f['tipo'], ['compra', 'ajuste'], true)) {
                    $anotar(sprintf('Stock de %s: %+d', consulta('SELECT nombre FROM productos WHERE negocio_id = ? AND id = ?', [$negocio, $f['producto_id']])->fetchColumn(), $f['cantidad']) . ($f['motivo'] ? " ({$f['motivo']})" : ''));
                }
                $f += ['negocio_id' => $negocio, 'cambio' => ++$cambio];
                consulta("INSERT INTO $tabla (" . implode(', ', array_keys($f)) . ') VALUES (' . implode(', ', array_fill(0, count($f), '?')) . ')', array_values($f));
            }
        }
    }
    foreach ($ventas as $id => $total) {
        $suma = (int) consulta('SELECT COALESCE(SUM(cantidad * precio), 0) FROM venta_items WHERE negocio_id = ? AND venta_id = ?', [$negocio, $id])->fetchColumn();
        if ($suma !== $total) throw new Aviso('Una venta llegó incompleta');
    }
    $abiertas = consulta("SELECT nombre FROM ferias WHERE negocio_id = ? AND estado = 'abierta'", [$negocio])->fetchAll(PDO::FETCH_COLUMN);
    if (count($abiertas) > 1) throw new Aviso('En el servidor ya hay otra feria abierta (' . implode(' y ', $abiertas) . '). Terminá una de las dos y volvé a sincronizar.', 409);
    consulta('UPDATE negocios SET ultimo_cambio = ? WHERE negocio_id = ?', [$cambio, $negocio]);
}

/** ¿Es el mismo valor? Los números pueden venir como texto y las listas con otro orden de espacios. */
function mismo(string $col, mixed $a, mixed $b): bool
{
    if ($a === null || $b === null) return $a === $b;
    if ($col === 'colores') return json_decode((string) $a, true) == json_decode((string) $b, true);
    if (is_int($a) || is_float($a) || is_int($b) || is_float($b)) return abs((float) $a - (float) $b) < 1e-9;
    return (string) $a === (string) $b;
}

/**
 * Junta lo que cambió este aparato con lo que cambió el otro. $antes es cómo estaba la fila cuando este aparato la tocó.
 * Si los dos cambiaron el mismo dato queda el último que se escribió, y el otro va a "choques" para que la persona elija.
 */
function mezclar(string $negocio, string $tabla, array $hay, array $f, array $antes, string $de): array
{
    $ultimo = strcmp($f['actualizado_en'], $hay['actualizado_en']) > 0;
    $r = [];
    $atrasado = false; // Este aparato tiene algo distinto de lo que queda: hay que mandárselo de vuelta.
    foreach (array_diff(array_keys(TABLAS[$tabla]), ['id', 'creado_en', 'actualizado_en', 'feria_id', 'tipo']) as $c) {
        if (mismo($c, $f[$c], $hay[$c])) continue;
        $cambio = !mismo($c, $f[$c], $antes[$c]);
        $gana = $cambio && ($ultimo || mismo($c, $hay[$c], $antes[$c]));
        if ($c === 'estado') { $orden = ['preparada' => 0, 'abierta' => 1, 'cerrada' => 2]; $gana = $orden[$f[$c]] > $orden[$hay[$c]]; }
        elseif ($cambio && !mismo($c, $hay[$c], $antes[$c]) && !in_array($c, ['abierta_en', 'cerrada_en', 'gastos_confirmados'], true)) {
            $nombre = $hay['nombre'] ?? '';
            if ($tabla === 'gastos') $nombre = $hay['tipo'] . ' de ' . consulta('SELECT nombre FROM ferias WHERE negocio_id = ? AND id = ?', [$negocio, $hay['feria_id']])->fetchColumn();
            choque($negocio, $tabla, $hay['id'] ?? $negocio, $nombre, $c, $gana ? $f[$c] : $hay[$c], $gana ? $hay[$c] : $f[$c], $gana ? $de : ($de === 'tablet' ? 'sistema' : 'tablet'), $f['actualizado_en']);
        }
        if ($gana) $r[$c] = $f[$c]; else $atrasado = true;
    }
    if (!$r && !$atrasado) return [];
    return ['actualizado_en' => $ultimo ? $f['actualizado_en'] : $hay['actualizado_en']] + $r;
}

function choque(string $negocio, string $tabla, string $fila, string $nombre, string $campo, mixed $quedo, mixed $otro, string $quedo_de, string $cuando): void
{
    $texto = fn ($v) => $v === null ? null : (string) $v;
    // La huella evita repetir el aviso si el aparato reenvía lo mismo.
    consulta('INSERT IGNORE INTO choques (id, negocio_id, huella, tabla, fila_id, nombre, campo, quedo, otro, quedo_de, creado_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())',
        [uuid(), $negocio, hash('sha256', "$tabla|$fila|$campo|$cuando"), $tabla, $fila, mb_substr($nombre, 0, 200), $campo, $texto($quedo), $texto($otro), $quedo_de]);
}

/** Si los dos lados corrigieron el stock del mismo producto, la diferencia se descontó dos veces: hay que contarlo de nuevo. */
function avisar_ajustes(string $negocio, array $movimientos, int $desde, string $de): void
{
    foreach ($movimientos as $m) {
        if (!is_array($m) || ($m['tipo'] ?? null) !== 'ajuste' || !is_string($m['producto_id'] ?? null) || !is_string($m['id'] ?? null)) continue;
        if (consulta('SELECT 1 FROM movimientos_stock WHERE negocio_id = ? AND id = ?', [$negocio, $m['id']])->fetch()) continue;
        // Los que este aparato ya tenía no cuentan: son suyos o los vio antes de contar.
        $conocidos = is_array($m['conocidos'] ?? null) ? array_slice(array_values(array_filter($m['conocidos'], 'is_string')), 0, 2000) : [];
        $sin = $conocidos ? 'AND m.id NOT IN (' . implode(', ', array_fill(0, count($conocidos), '?')) . ')' : '';
        $otro = consulta("SELECT p.nombre, m.cantidad FROM movimientos_stock m JOIN productos p ON p.negocio_id = m.negocio_id AND p.id = m.producto_id
            WHERE m.negocio_id = ? AND m.producto_id = ? AND m.tipo = 'ajuste' AND m.cambio > ? $sin ORDER BY m.cambio DESC LIMIT 1", [$negocio, $m['producto_id'], $desde, ...$conocidos])->fetch();
        if ($otro) choque($negocio, 'productos', $m['producto_id'], $otro['nombre'], 'stock', is_int($m['cantidad'] ?? null) ? $m['cantidad'] : null, $otro['cantidad'], $de, $m['id']);
    }
}

/** Qué cambia en una fila que ya existe. Vacío: nada. */
function modificacion(string $tabla, array $hay, array $f): array
{
    // Lo vendido y los movimientos no se modifican nunca.
    if ($tabla === 'venta_items' || $tabla === 'movimientos_stock') return [];
    // Una venta solo se puede borrar (anular), y no vuelve atrás.
    if ($tabla === 'ventas') {
        return $f['anulada_en'] !== null && $hay['anulada_en'] === null ? ['anulada_en' => $f['anulada_en'], 'actualizado_en' => $f['actualizado_en']] : [];
    }
    // En lo demás vale lo último que se escribió.
    if (strcmp($f['actualizado_en'], $hay['actualizado_en']) <= 0) return [];
    if ($tabla === 'ferias') {
        $orden = ['preparada' => 0, 'abierta' => 1, 'cerrada' => 2];
        if ($orden[$f['estado']] < $orden[$hay['estado']]) return [];
    }
    unset($f['id'], $f['creado_en']);
    if ($tabla === 'gastos') unset($f['feria_id'], $f['tipo']);
    return $f;
}

/** Pruebas borradas: tabla => [id => true]. */
function borrados(string $negocio): array
{
    $r = [];
    foreach (consulta('SELECT tabla, fila_id FROM borrados WHERE negocio_id = ?', [$negocio])->fetchAll() as $f) $r[$f['tabla']][$f['fila_id']] = true;
    return $r;
}

/** Todo lo que cambió después de $desde, en páginas. */
function novedades(string $negocio, int $desde, int $pagina = 1000): array
{
    $hasta = (int) consulta('SELECT ultimo_cambio FROM negocios WHERE negocio_id = ?', [$negocio])->fetchColumn();
    $corte = $hasta;
    $r = [];
    foreach (TABLAS as $tabla => $columnas) {
        $cols = implode(', ', array_keys($columnas));
        $filas = consulta("SELECT $cols, cambio FROM $tabla WHERE negocio_id = ? AND cambio > ? AND cambio <= ? ORDER BY cambio LIMIT $pagina", [$negocio, $desde, $hasta])->fetchAll();
        if (count($filas) === $pagina) $corte = min($corte, (int) end($filas)['cambio']);
        $r[$tabla] = $filas;
    }
    foreach ($r as $tabla => $filas) {
        $r[$tabla] = [];
        foreach ($filas as $f) {
            if ($f['cambio'] > $corte) continue;
            unset($f['cambio']);
            $r[$tabla][] = $f;
        }
    }
    return ['tablas' => $r, 'cursor' => $corte, 'hay_mas' => $corte < $hasta,
        'borrados' => $corte < $hasta ? null : (object) array_map('array_keys', borrados($negocio))];
}
