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
function guardar_lote(string $negocio, array $lote, bool $solo_productos = false, ?callable $anotar = null): void
{
    if ($solo_productos) {
        // Un administrador desde la web carga productos y stock. Las ventas y las ferias son solo de la tablet.
        if (array_diff(array_keys(array_filter($lote)), ['productos', 'movimientos_stock'])) throw new Aviso('Desde la web solo se cargan productos y stock.', 403);
        foreach ((array) ($lote['movimientos_stock'] ?? []) as $m) {
            if (!is_array($m) || ($m['venta_id'] ?? null) !== null || !in_array($m['tipo'] ?? null, ['inicial', 'compra', 'ajuste'], true)) throw new Aviso('Desde la web solo se cargan productos y stock.', 403);
        }
    }
    // Un solo envío por vez y por negocio: así los números de "cambio" salen en orden y nadie se saltea uno.
    $cambio = (int) consulta('SELECT ultimo_cambio FROM negocios WHERE negocio_id = ? FOR UPDATE', [$negocio])->fetchColumn();
    $anotar ??= fn (string $que) => null;
    $ventas = [];
    foreach (TABLAS as $tabla => $columnas) {
        $filas = $lote[$tabla] ?? [];
        if (!is_array($filas) || count($filas) > 5000) throw new Aviso("Demasiados datos juntos en $tabla");
        foreach ($filas as $cruda) {
            $f = revisar($tabla, $cruda);
            $clave = $tabla === 'negocios' ? [$negocio] : [$negocio, $f['id']];
            $donde = $tabla === 'negocios' ? 'negocio_id = ?' : 'negocio_id = ? AND id = ?';
            $hay = consulta("SELECT * FROM $tabla WHERE $donde", $clave)->fetch();
            if ($hay) {
                $nuevo = modificacion($tabla, $hay, $f);
                if (!$nuevo) continue;
                if ($tabla === 'productos') {
                    if ($nuevo['precio'] !== $hay['precio']) $anotar("Precio de {$nuevo['nombre']}: de {$hay['precio']} a {$nuevo['precio']}");
                    if ($nuevo['costo'] !== $hay['costo']) $anotar("Costo de {$nuevo['nombre']}: de {$hay['costo']} a {$nuevo['costo']}");
                    if ((int) $nuevo['activo'] !== (int) $hay['activo']) $anotar(($nuevo['activo'] ? 'Activó ' : 'Desactivó ') . $nuevo['nombre']);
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
    return ['tablas' => $r, 'cursor' => $corte, 'hay_mas' => $corte < $hasta];
}
