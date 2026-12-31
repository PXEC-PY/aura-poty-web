// Histórico de sincronizaciones. Antes de mandar se guarda una foto de lo que va a salir; al terminar se anota cómo salió.
// Cada registro queda como estaba: no se edita ni se borra, y un corte no lo toca. Se comparte con el servidor para
// verlo igual en la tablet y en el sistema. Las ventas mismas están siempre en su tabla, sincronizadas o no.
import { nuevoId } from './nucleo.js'

export function crearHistorial(db, N) {
  /** Todo lo que todavía no llegó al servidor, con nombres y montos. */
  async function pendiente() {
    const ventas = await db.consultar(`SELECT v.id, v.creado_en, v.total, v.efectivo, v.transferencia, v.anulada_en, f.nombre AS feria
      FROM ventas v LEFT JOIN ferias f ON f.id = v.feria_id WHERE v.negocio_id = ? AND v.sincronizado = 0 ORDER BY v.creado_en, v.rowid`, [N])
    const items = await db.consultar(`SELECT i.venta_id, i.nombre, i.cantidad, i.precio FROM venta_items i JOIN ventas v ON v.id = i.venta_id
      WHERE v.negocio_id = ? AND v.sincronizado = 0 ORDER BY i.rowid`, [N])
    const de = new Map()
    for (const { venta_id, ...i } of items) de.set(venta_id, [...(de.get(venta_id) || []), i])
    const deTabla = (sql) => db.consultar(sql, [N])
    return {
      ventas: ventas.map(({ id, anulada_en, ...v }) => ({ id, ...v, borrada: !!anulada_en, items: de.get(id) || [] })),
      productos: (await deTabla('SELECT nombre FROM productos WHERE negocio_id = ? AND sincronizado = 0 ORDER BY nombre')).map((p) => p.nombre),
      stock: await deTabla(`SELECT p.nombre, m.cantidad, m.tipo FROM movimientos_stock m JOIN productos p ON p.id = m.producto_id
        WHERE m.negocio_id = ? AND m.sincronizado = 0 AND m.venta_id IS NULL ORDER BY m.rowid`),
      ferias: await deTabla(`SELECT nombre, estado FROM ferias f WHERE f.negocio_id = ? AND (f.sincronizado = 0
        OR EXISTS (SELECT 1 FROM gastos g WHERE g.feria_id = f.id AND g.sincronizado = 0)) ORDER BY f.fecha`),
      ofertas: (await deTabla('SELECT COUNT(*) AS n FROM cola WHERE negocio_id = ?'))[0].n,
    }
  }
  const hayAlgo = (d) => d.ventas.length + d.productos.length + d.stock.length + d.ferias.length + d.ofertas > 0

  /** Si algo falla acá, la sincronización sigue igual: lo importante son las ventas, que ya están guardadas. */
  async function empezar({ vacias }) {
    try {
      const d = await pendiente()
      if (!hayAlgo(d) && !vacias) return null
      const id = nuevoId()
      await db.transaccion(async (t) => {
        // Uno que quedó abierto es de una app que se cerró a la mitad.
        await t.ejecutar(`UPDATE historial SET estado = 'cortada' WHERE negocio_id = ? AND estado = 'curso'`, [N])
        await t.ejecutar(`INSERT INTO historial (id, negocio_id, empezo_en, estado, detalle) VALUES (?, ?, ?, 'curso', ?)`, [id, N, new Date().toISOString(), JSON.stringify(d)])
      })
      return id
    } catch (e) { console.error(e); return null }
  }
  const terminar = async (id, estado, mensaje = null) => {
    if (id) await db.transaccion((t) => t.ejecutar('UPDATE historial SET estado = ?, mensaje = ?, termino_en = ? WHERE id = ?', [estado, mensaje, new Date().toISOString(), id])).catch(console.error)
  }

  /** Manda los registros de este aparato y trae los de los otros. */
  async function compartir(pedir, { soloTraer }) {
    if (!soloTraer) {
      for (;;) {
        const propios = await db.consultar(`SELECT id, empezo_en, termino_en, estado, mensaje, detalle FROM historial WHERE negocio_id = ? AND sincronizado = 0 AND estado <> 'curso' ORDER BY empezo_en LIMIT 20`, [N])
        if (!propios.length) break
        await pedir('historial_guardar', { cuerpo: { registros: propios } })
        await db.transaccion(async (t) => { for (const r of propios) await t.ejecutar('UPDATE historial SET sincronizado = 1 WHERE id = ?', [r.id]) })
      }
    }
    for (let mas = true; mas;) {
      const desde = JSON.parse((await db.consultar(`SELECT datos FROM guardado WHERE clave = 'historial' AND negocio_id = ?`, [N]))[0]?.datos || '0')
      const d = await pedir('historial', { params: { desde } })
      await db.transaccion(async (t) => {
        for (const r of d.registros) {
          await t.ejecutar(`INSERT INTO historial (id, negocio_id, aparato, usuario, empezo_en, termino_en, estado, mensaje, detalle, sincronizado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
            ON CONFLICT (id) DO UPDATE SET aparato = excluded.aparato, usuario = excluded.usuario`, [r.id, N, r.aparato, r.usuario, r.empezo_en, r.termino_en, r.estado, r.mensaje, r.detalle])
        }
        await t.ejecutar(`INSERT INTO guardado (clave, negocio_id, datos) VALUES ('historial', ?, ?) ON CONFLICT (clave) DO UPDATE SET datos = excluded.datos`, [N, JSON.stringify(d.cursor)])
      })
      mas = d.hay_mas
    }
  }

  const lista = async (cuantos = 50) => (await db.consultar('SELECT * FROM historial WHERE negocio_id = ? ORDER BY empezo_en DESC, rowid DESC LIMIT ?', [N, cuantos])).map((r) => ({ ...r, detalle: JSON.parse(r.detalle) }))
  return { pendiente, hayAlgo, empezar, terminar, compartir, lista }
}

const celda = (v) => {
  const t = String(v ?? '')
  // Un texto que empieza así Excel lo toma como fórmula.
  return `"${(/^[=+\-@\t]/.test(t) && !/^-?\d+$/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`
}
/** Una fila por producto vendido. Se abre con Excel. El pago va solo en la primera fila de cada venta, para poder sumar. */
export function planilla(ventas, enFecha) {
  const filas = [['Fecha', 'Feria', 'Producto', 'Cantidad', 'Precio', 'Subtotal', 'Efectivo', 'Transferencia', 'Total de la venta', 'Estado', 'En el servidor', 'Venta']]
  for (const v of ventas) v.items.forEach((i, k) => filas.push([enFecha(v.creado_en), v.feria || 'Fuera de ferias', i.nombre, i.cantidad, i.precio, i.cantidad * i.precio,
    k ? '' : v.efectivo, k ? '' : v.transferencia, k ? '' : v.total, v.anulada_en ? 'Borrada' : 'Vendida', v.sincronizado ? 'Sí' : 'Falta sincronizar', v.id]))
  return `\uFEFF${filas.map((f) => f.map(celda).join(';')).join('\r\n')}\r\n`
}
