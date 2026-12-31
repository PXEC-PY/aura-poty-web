// Reglas del negocio: stock, ventas, ferias y ganancias. No sabe nada de pantallas.
import { ESQUEMA } from './esquema.js'

export const CATEGORIAS = ['Perfumes', 'Maquillaje', 'Skincare', 'Cuidado personal', 'Neceser', 'Basurero para autos', 'Yerbero']
export const GENEROS = ['femenino', 'masculino', 'unisex']
export const TIPOS_GASTO = ['combustible', 'comida', 'stand', 'otros']
export const DIAS_SIN_VENTA = 30

export function nuevoId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID()
  const b = crypto.getRandomValues(new Uint8Array(16))
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

function entero(valor, nombre, { minimo = 0 } = {}) {
  if (!Number.isSafeInteger(valor) || valor < minimo) throw new Error(`${nombre}: tiene que ser un número entero${minimo > 0 ? ' mayor a cero' : ''}`)
  return valor
}

// El movimiento que devuelve el stock al borrar una venta lleva siempre el mismo id. Si la venta se borra en la tablet
// y también en la web antes de sincronizar, el stock vuelve una sola vez.
const idContrario = (id) => id.replace(/[0-9a-f]/g, (x) => (15 - parseInt(x, 16)).toString(16))

const texto = (v) => (v ?? '').trim() || null

export async function prepararBase(db, negocioId, nombre) {
  await db.transaccion(async (t) => {
    for (const sql of ESQUEMA) await t.ejecutar(sql)
    const a = new Date().toISOString()
    await t.ejecutar('INSERT OR IGNORE INTO negocios (negocio_id, nombre, creado_en, actualizado_en) VALUES (?, ?, ?, ?)', [negocioId, nombre, a, a])
  })
}

export function crearNucleo(db, negocioId, reloj = () => new Date()) {
  const N = negocioId
  const ahora = () => reloj().toISOString()
  const uno = async (q, sql, p) => (await q.consultar(sql, p))[0]

  async function mover(t, { productoId, cantidad, tipo, motivo = null, ventaId = null, fecha = ahora(), id = nuevoId() }) {
    await t.ejecutar(
      'INSERT INTO movimientos_stock (id, negocio_id, producto_id, cantidad, tipo, motivo, venta_id, creado_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [id, N, productoId, cantidad, tipo, motivo, ventaId, fecha],
    )
  }

  // ── Negocio ──────────────────────────────────────────────────────────────
  const negocio = () => uno(db, 'SELECT * FROM negocios WHERE negocio_id = ?', [N])

  const guardarCasa = ({ lugar, lat = null, lng = null }) => db.transaccion((t) =>
    t.ejecutar('UPDATE negocios SET casa_lugar = ?, casa_lat = ?, casa_lng = ?, actualizado_en = ?, sincronizado = 0 WHERE negocio_id = ?',
      [texto(lugar), lat, lng, ahora(), N]))

  // ── Productos y stock ────────────────────────────────────────────────────
  const productos = async () => (await db.consultar(`
    SELECT p.*,
      COALESCE((SELECT SUM(cantidad) FROM movimientos_stock m WHERE m.producto_id = p.id), 0) AS stock,
      COALESCE((SELECT SUM(i.cantidad) FROM venta_items i JOIN ventas v ON v.id = i.venta_id
                WHERE i.producto_id = p.id AND v.anulada_en IS NULL), 0) AS vendidos,
      (SELECT MAX(v.creado_en) FROM venta_items i JOIN ventas v ON v.id = i.venta_id
        WHERE i.producto_id = p.id AND v.anulada_en IS NULL) AS ultima_venta
    FROM productos p WHERE p.negocio_id = ? ORDER BY p.nombre COLLATE NOCASE`, [N]))
    .map((p) => ({ ...p, activo: !!p.activo, colores: JSON.parse(p.colores) }))

  async function guardarProducto(d, { stockInicial = 0, stock = null } = {}) {
    const nombre = texto(d.nombre)
    if (!nombre) throw new Error('Falta el nombre del producto')
    entero(d.precio, 'Precio', { minimo: 1 })
    entero(d.costo, 'Costo')
    entero(d.stock_minimo, 'Stock mínimo')
    entero(stockInicial, 'Stock')
    if (stock !== null) entero(stock, 'Stock actual')
    if (!CATEGORIAS.includes(d.categoria)) throw new Error('Elegí una categoría')
    const a = ahora()
    const campos = [nombre, texto(d.marca), texto(d.descripcion), d.precio, d.costo, d.categoria, d.genero || 'unisex',
      d.emoji || '✨', d.imagen || null, JSON.stringify(d.colores || []), d.activo === false ? 0 : 1, d.stock_minimo]
    return db.transaccion(async (t) => {
      if (d.id) {
        await t.ejecutar(`UPDATE productos SET nombre = ?, marca = ?, descripcion = ?, precio = ?, costo = ?, categoria = ?, genero = ?,
          emoji = ?, imagen = ?, colores = ?, activo = ?, stock_minimo = ?, actualizado_en = ?, sincronizado = 0
          WHERE id = ? AND negocio_id = ?`, [...campos, a, d.id, N])
        if (stock !== null) await ajustar(t, d.id, stock)
        return d.id
      }
      const id = nuevoId()
      await t.ejecutar(`INSERT INTO productos (nombre, marca, descripcion, precio, costo, categoria, genero, emoji, imagen, colores,
        activo, stock_minimo, creado_en, actualizado_en, id, negocio_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [...campos, a, a, id, N])
      if (stockInicial) await mover(t, { productoId: id, cantidad: stockInicial, tipo: 'inicial', fecha: a })
      return id
    })
  }

  const cargarMercaderia = (productoId, cantidad, costoNuevo = null) => db.transaccion(async (t) => {
    entero(cantidad, 'Cantidad', { minimo: 1 })
    await mover(t, { productoId, cantidad, tipo: 'compra' })
    if (costoNuevo !== null) {
      entero(costoNuevo, 'Costo')
      await t.ejecutar('UPDATE productos SET costo = ?, actualizado_en = ?, sincronizado = 0 WHERE id = ? AND negocio_id = ?', [costoNuevo, ahora(), productoId, N])
    }
  })

  // La persona cuenta y escribe cuántos hay; se guarda la diferencia como movimiento.
  const ajustarStock = (productoId, contado, motivo) => db.transaccion((t) => ajustar(t, productoId, contado, motivo))
  async function ajustar(t, productoId, contado, motivo) {
    entero(contado, 'Cantidad')
    const { s } = await uno(t, 'SELECT COALESCE(SUM(cantidad), 0) AS s FROM movimientos_stock WHERE producto_id = ?', [productoId])
    if (contado === s) return 0
    await mover(t, { productoId, cantidad: contado - s, tipo: 'ajuste', motivo: texto(motivo) })
    return contado - s
  }

  const historial = (productoId) => db.consultar(`
    SELECT * FROM (SELECT *, ROW_NUMBER() OVER (ORDER BY creado_en, rowid) AS orden, SUM(cantidad) OVER (ORDER BY creado_en, rowid) AS queda
      FROM movimientos_stock WHERE producto_id = ? AND negocio_id = ?) ORDER BY orden DESC`, [productoId, N])

  // ── Ventas ───────────────────────────────────────────────────────────────
  // El id llega desde la pantalla: si se manda dos veces la misma venta, se guarda una sola.
  const borradores = async () => Object.fromEntries((await db.consultar('SELECT lugar, datos FROM borradores WHERE negocio_id = ?', [N])).map((b) => [b.lugar, JSON.parse(b.datos)]))
  const guardarBorrador = (lugar, venta) => db.transaccion((t) => (venta?.items.length
    ? t.ejecutar('INSERT INTO borradores (lugar, negocio_id, datos) VALUES (?, ?, ?) ON CONFLICT (lugar) DO UPDATE SET datos = excluded.datos', [lugar, N, JSON.stringify(venta)])
    : t.ejecutar('DELETE FROM borradores WHERE lugar = ? AND negocio_id = ?', [lugar, N])))

  // ¿Es la misma venta que ya está guardada con ese id, o es otra?
  async function mismaVenta(t, v, { items, efectivo, transferencia, feriaId }) {
    const clave = (l) => l.map((i) => `${i.productoId} ${i.cantidad} ${i.precio}`).sort().join('|')
    const guardados = await t.consultar('SELECT producto_id AS productoId, cantidad, precio FROM venta_items WHERE venta_id = ?', [v.id])
    return v.efectivo === efectivo && v.transferencia === transferencia && v.feria_id === feriaId && clave(guardados) === clave(items)
  }

  async function registrarVenta({ id, items, efectivo, transferencia, feriaId = null, lugar = null }) {
    if (!id) throw new Error('Falta el id de la venta')
    if (!items?.length) throw new Error('No hay productos en la venta')
    entero(efectivo, 'Efectivo')
    entero(transferencia, 'Transferencia')
    return db.transaccion(async (t) => {
      if (lugar) await t.ejecutar('DELETE FROM borradores WHERE lugar = ? AND negocio_id = ?', [lugar, N])
      const previa = await uno(t, 'SELECT * FROM ventas WHERE id = ?', [id])
      if (previa) {
        if (await mismaVenta(t, previa, { items, efectivo, transferencia, feriaId })) return id
        id = nuevoId() // Otra venta con un id repetido: se guarda aparte, nunca se descarta.
      }
      if (feriaId) {
        const f = await uno(t, 'SELECT estado FROM ferias WHERE id = ? AND negocio_id = ?', [feriaId, N])
        if (f?.estado !== 'abierta') throw new Error('La feria no está abierta')
      }
      const a = ahora()
      const total = items.reduce((s, i) => s + entero(i.precio, 'Precio') * entero(i.cantidad, 'Cantidad', { minimo: 1 }), 0)
      if (efectivo + transferencia !== total) throw new Error('El pago no coincide con el total')
      await t.ejecutar('INSERT INTO ventas (id, negocio_id, feria_id, total, efectivo, transferencia, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [id, N, feriaId, total, efectivo, transferencia, a, a])
      const pedidos = items.reduce((m, i) => m.set(i.productoId, (m.get(i.productoId) || 0) + i.cantidad), new Map())
      for (const [productoId, cuantos] of pedidos) {
        const p = await uno(t, `SELECT nombre, COALESCE((SELECT SUM(cantidad) FROM movimientos_stock m WHERE m.producto_id = p.id), 0) AS stock FROM productos p WHERE id = ? AND negocio_id = ?`, [productoId, N])
        if (p && p.stock < cuantos) throw new Error(p.stock > 0 ? `De ${p.nombre} hay ${p.stock}. No se puede vender ${cuantos}.` : `${p.nombre} no tiene stock.`)
      }
      for (const i of items) {
        const p = await uno(t, 'SELECT nombre, costo FROM productos WHERE id = ? AND negocio_id = ?', [i.productoId, N])
        if (!p) throw new Error('Un producto de la venta ya no existe')
        await t.ejecutar('INSERT INTO venta_items (id, negocio_id, venta_id, producto_id, nombre, cantidad, precio, costo, creado_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [nuevoId(), N, id, i.productoId, p.nombre, i.cantidad, i.precio, p.costo, a])
        await mover(t, { productoId: i.productoId, cantidad: -i.cantidad, tipo: 'venta', ventaId: id, fecha: a })
      }
      return id
    })
  }

  // "Borrar" una venta: devuelve el stock y queda en el historial como anulada.
  const anularVenta = (id) => db.transaccion(async (t) => {
    const v = await uno(t, `SELECT v.anulada_en, f.estado FROM ventas v LEFT JOIN ferias f ON f.id = v.feria_id WHERE v.id = ? AND v.negocio_id = ?`, [id, N])
    if (!v) throw new Error('No se encontró la venta')
    if (v.anulada_en) return
    if (v.estado === 'cerrada') throw new Error('La feria ya está cerrada')
    const a = ahora()
    await t.ejecutar('UPDATE ventas SET anulada_en = ?, actualizado_en = ?, sincronizado = 0 WHERE id = ?', [a, a, id])
    for (const i of await t.consultar('SELECT id, producto_id, cantidad FROM venta_items WHERE venta_id = ?', [id])) {
      await mover(t, { productoId: i.producto_id, cantidad: i.cantidad, tipo: 'anulacion', ventaId: id, fecha: a, id: idContrario(i.id) })
    }
  })

  async function conItems(ventas) {
    if (!ventas.length) return []
    const items = await db.consultar(`SELECT i.*, p.imagen, p.emoji FROM venta_items i JOIN productos p ON p.id = i.producto_id
      WHERE i.venta_id IN (${ventas.map(() => '?').join(',')}) ORDER BY i.rowid`, ventas.map((v) => v.id))
    const porVenta = Map.groupBy ? Map.groupBy(items, (i) => i.venta_id) : items.reduce((m, i) => m.set(i.venta_id, [...(m.get(i.venta_id) || []), i]), new Map())
    return ventas.map((v) => ({ ...v, items: porVenta.get(v.id) || [] }))
  }

  const ventasDeFeria = async (feriaId) => conItems(await db.consultar(
    'SELECT * FROM ventas WHERE negocio_id = ? AND feria_id = ? ORDER BY creado_en DESC, rowid DESC', [N, feriaId]))

  const ventasSinFeria = async (desde, hasta) => conItems(await db.consultar(
    'SELECT * FROM ventas WHERE negocio_id = ? AND feria_id IS NULL AND creado_en >= ? AND creado_en < ? ORDER BY creado_en DESC, rowid DESC', [N, desde, hasta]))

  const todasLasVentas = async () => {
    const items = await db.consultar(`SELECT i.id, i.venta_id, i.nombre, i.cantidad, i.precio, p.imagen, p.emoji FROM venta_items i JOIN productos p ON p.id = i.producto_id WHERE i.negocio_id = ? ORDER BY i.rowid`, [N])
    const de = new Map()
    for (const i of items) { if (de.has(i.venta_id)) de.get(i.venta_id).push(i); else de.set(i.venta_id, [i]) }
    return (await db.consultar(`SELECT v.*, f.nombre AS feria FROM ventas v LEFT JOIN ferias f ON f.id = v.feria_id WHERE v.negocio_id = ? ORDER BY v.creado_en DESC, v.rowid DESC`, [N]))
      .map((v) => ({ ...v, items: de.get(v.id) || [] }))
  }

  const pendientes = async () => (await uno(db, 'SELECT COUNT(*) AS n FROM ventas WHERE negocio_id = ? AND sincronizado = 0', [N])).n

  // ── Ferias ───────────────────────────────────────────────────────────────
  async function guardarFeria(d) {
    const nombre = texto(d.nombre)
    if (!nombre) throw new Error('Poné un nombre a la feria')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.fecha || '')) throw new Error('Elegí el día de la feria')
    for (const g of TIPOS_GASTO) entero(d.estimados?.[g] ?? 0, 'Gasto')
    const a = ahora()
    const campos = [nombre, texto(d.sale_de), texto(d.lugar), d.lat ?? null, d.lng ?? null, d.fecha, d.hora || null]
    return db.transaccion(async (t) => {
      let id = d.id
      if (id) {
        const f = await uno(t, 'SELECT estado FROM ferias WHERE id = ? AND negocio_id = ?', [id, N])
        if (f?.estado !== 'preparada') throw new Error('La feria ya empezó')
        await t.ejecutar('UPDATE ferias SET nombre = ?, sale_de = ?, lugar = ?, lat = ?, lng = ?, fecha = ?, hora = ?, actualizado_en = ?, sincronizado = 0 WHERE id = ?', [...campos, a, id])
      } else {
        id = nuevoId()
        await t.ejecutar(`INSERT INTO ferias (nombre, sale_de, lugar, lat, lng, fecha, hora, estado, creado_en, actualizado_en, id, negocio_id)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'preparada', ?, ?, ?, ?)`, [...campos, a, a, id, N])
      }
      for (const tipo of TIPOS_GASTO) {
        await t.ejecutar(`INSERT INTO gastos (id, negocio_id, feria_id, tipo, estimado, creado_en, actualizado_en) VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT (feria_id, tipo) DO UPDATE SET estimado = excluded.estimado, actualizado_en = excluded.actualizado_en, sincronizado = 0`,
        [nuevoId(), N, id, tipo, d.estimados?.[tipo] ?? 0, a, a])
      }
      return id
    })
  }

  const empezarFeria = (id) => db.transaccion(async (t) => {
    if (await uno(t, `SELECT id FROM ferias WHERE negocio_id = ? AND estado = 'abierta'`, [N])) throw new Error('Ya hay una feria abierta')
    const f = await uno(t, 'SELECT estado FROM ferias WHERE id = ? AND negocio_id = ?', [id, N])
    if (f?.estado !== 'preparada') throw new Error('Esta feria ya se hizo')
    const a = ahora()
    await t.ejecutar(`UPDATE ferias SET estado = 'abierta', abierta_en = ?, actualizado_en = ?, sincronizado = 0 WHERE id = ?`, [a, a, id])
  })

  const terminarFeria = (id) => db.transaccion(async (t) => {
    const f = await uno(t, 'SELECT estado FROM ferias WHERE id = ? AND negocio_id = ?', [id, N])
    if (f?.estado !== 'abierta') throw new Error('La feria no está abierta')
    const a = ahora()
    await t.ejecutar(`UPDATE ferias SET estado = 'cerrada', cerrada_en = ?, actualizado_en = ?, sincronizado = 0 WHERE id = ?`, [a, a, id])
  })

  /** Datos de una feria que ya empezó o terminó: el lugar y los gastos se pueden completar después. Las ventas no se tocan. */
  const corregirFeria = (d, gastos, personas = null) => db.transaccion(async (t) => {
    const nombre = texto(d.nombre)
    if (!nombre) throw new Error('Poné un nombre a la feria')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.fecha || '')) throw new Error('Elegí el día de la feria')
    const f = await uno(t, 'SELECT * FROM ferias WHERE id = ? AND negocio_id = ?', [d.id, N])
    if (!f || f.estado === 'preparada') throw new Error('Esa feria todavía no empezó')
    await t.ejecutar('UPDATE ferias SET nombre = ?, sale_de = ?, lugar = ?, lat = ?, lng = ?, fecha = ?, hora = ?, actualizado_en = ?, sincronizado = 0 WHERE id = ?',
      [nombre, texto(d.sale_de), texto(d.lugar), d.lat ?? null, d.lng ?? null, d.fecha, d.hora || null, ahora(), d.id])
    if (!gastos) return
    if (f.estado === 'cerrada') return gastosReales(t, d.id, gastos, personas)
    // Todavía abierta: se corrige lo estimado. Lo gastado de verdad se carga al terminar.
    for (const tipo of TIPOS_GASTO) await t.ejecutar('UPDATE gastos SET estimado = ?, actualizado_en = ?, sincronizado = 0 WHERE feria_id = ? AND tipo = ? AND negocio_id = ?', [entero(gastos[tipo], 'Gasto'), ahora(), d.id, tipo, N])
  })

  const guardarGastosReales = (feriaId, gastado, personas) => db.transaccion((t) => gastosReales(t, feriaId, gastado, personas))
  async function gastosReales(t, feriaId, gastado, personas = null) {
    if (personas !== null) entero(personas, 'Personas')
    const a = ahora()
    for (const tipo of TIPOS_GASTO) {
      await t.ejecutar('UPDATE gastos SET gastado = ?, actualizado_en = ?, sincronizado = 0 WHERE feria_id = ? AND tipo = ? AND negocio_id = ?',
        [entero(gastado[tipo], 'Gasto'), a, feriaId, tipo, N])
    }
    await t.ejecutar('UPDATE ferias SET gastos_confirmados = 1, personas = ?, actualizado_en = ?, sincronizado = 0 WHERE id = ? AND negocio_id = ?', [personas, a, feriaId, N])
  }

  // Mientras no se cargue lo gastado de verdad, se usa el estimado.
  async function ferias() {
    const filas = await db.consultar(`
      SELECT f.*,
        COALESCE(v.ventas, 0) AS ventas, COALESCE(v.efectivo, 0) AS efectivo, COALESCE(v.transferencia, 0) AS transferencia,
        COALESCE(v.compras, 0) AS compras, COALESCE(i.unidades, 0) AS unidades, COALESCE(i.costo, 0) AS costo
      FROM ferias f
      LEFT JOIN (SELECT feria_id, SUM(total) AS ventas, SUM(efectivo) AS efectivo, SUM(transferencia) AS transferencia, COUNT(*) AS compras
                 FROM ventas WHERE anulada_en IS NULL GROUP BY feria_id) v ON v.feria_id = f.id
      LEFT JOIN (SELECT ve.feria_id, SUM(it.cantidad) AS unidades, SUM(it.cantidad * it.costo) AS costo
                 FROM venta_items it JOIN ventas ve ON ve.id = it.venta_id WHERE ve.anulada_en IS NULL GROUP BY ve.feria_id) i ON i.feria_id = f.id
      WHERE f.negocio_id = ? ORDER BY f.fecha DESC, f.creado_en DESC`, [N])
    const gastos = await db.consultar('SELECT feria_id, tipo, estimado, gastado FROM gastos WHERE negocio_id = ?', [N])
    return filas.map((f) => {
      const propios = gastos.filter((g) => g.feria_id === f.id)
      const de = (campo) => Object.fromEntries(TIPOS_GASTO.map((tipo) => {
        const g = propios.find((x) => x.tipo === tipo)
        return [tipo, (campo === 'estimado' ? g?.estimado : g?.gastado ?? g?.estimado) ?? 0]
      }))
      const gasto = de('gastado')
      const totalGastos = TIPOS_GASTO.reduce((s, x) => s + gasto[x], 0)
      const gananciaProductos = f.ventas - f.costo
      return { ...f, estimados: de('estimado'), gasto, totalGastos, gananciaProductos, ganancia: gananciaProductos - totalGastos }
    })
  }

  // ── Números ──────────────────────────────────────────────────────────────
  // desde/hasta son instantes ISO; fechaDesde/fechaHasta son días (AAAA-MM-DD) para los gastos de ferias.
  async function resumen({ desde, hasta, fechaDesde, fechaHasta }) {
    const v = await uno(db, `SELECT COALESCE(SUM(i.cantidad * i.precio), 0) AS ventas, COALESCE(SUM(i.cantidad * i.costo), 0) AS costo,
        COALESCE(SUM(i.cantidad), 0) AS unidades FROM venta_items i JOIN ventas v ON v.id = i.venta_id
      WHERE v.negocio_id = ? AND v.anulada_en IS NULL AND v.creado_en >= ? AND v.creado_en < ?`, [N, desde, hasta])
    const { gastos } = await uno(db, `SELECT COALESCE(SUM(COALESCE(g.gastado, g.estimado)), 0) AS gastos FROM gastos g JOIN ferias f ON f.id = g.feria_id
      WHERE f.negocio_id = ? AND f.estado <> 'preparada' AND f.fecha >= ? AND f.fecha < ?`, [N, fechaDesde, fechaHasta])
    const pagos = await uno(db, `SELECT COALESCE(SUM(efectivo), 0) AS efectivo, COALESCE(SUM(transferencia), 0) AS transferencia FROM ventas
      WHERE negocio_id = ? AND anulada_en IS NULL AND creado_en >= ? AND creado_en < ?`, [N, desde, hasta])
    return { ...v, ...pagos, gastos, ganancia: v.ventas - v.costo - gastos }
  }

  const ranking = ({ desde, hasta }) => db.consultar(`
    SELECT p.id, p.nombre, p.imagen, p.emoji, SUM(i.cantidad) AS unidades, SUM(i.cantidad * (i.precio - i.costo)) AS ganancia
    FROM venta_items i JOIN ventas v ON v.id = i.venta_id JOIN productos p ON p.id = i.producto_id
    WHERE v.negocio_id = ? AND v.anulada_en IS NULL AND v.creado_en >= ? AND v.creado_en < ?
    GROUP BY p.id ORDER BY unidades DESC, ganancia DESC`, [N, desde, hasta])

  return {
    negocio, guardarCasa, productos, guardarProducto, cargarMercaderia, ajustarStock, historial,
    registrarVenta, borradores, guardarBorrador, anularVenta, ventasDeFeria, ventasSinFeria, todasLasVentas, pendientes,
    guardarFeria, empezarFeria, terminarFeria, corregirFeria, guardarGastosReales, ferias, resumen, ranking,
  }
}

// Avisos de Inicio, a partir de la lista de productos.
export function avisos(productos, hoy = new Date()) {
  const activos = productos.filter((p) => p.activo)
  const dias = (p) => Math.floor((hoy - new Date(p.ultima_venta || p.creado_en)) / 86400000)
  return {
    reponer: activos.filter((p) => p.stock <= p.stock_minimo).sort((a, b) => a.stock - b.stock),
    quietos: activos.filter((p) => p.stock > 0 && dias(p) >= DIAS_SIN_VENTA).map((p) => ({ ...p, dias: dias(p) })).sort((a, b) => b.dias - a.dias),
  }
}

// Por calle se anda más que en línea recta: en promedio, cerca de un 30 % más. Alcanza para calcular el combustible y no necesita internet.
export const idaPorCalleKm = (a, b) => { const km = distanciaKm(a, b); return km === null ? null : km * 1.3 }

export function distanciaKm(a, b) {
  if ([a?.lat, a?.lng, b?.lat, b?.lng].some((x) => x == null)) return null
  const r = (g) => (g * Math.PI) / 180
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(h))
}
