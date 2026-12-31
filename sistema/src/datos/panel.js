// Lo que un administrador maneja y se publica en la web: ofertas, delivery gratis y avisos de cambios que chocaron.
// La web lo cambia directo en el servidor. En la tablet cada acción queda en "cola", sin internet, y sale al sincronizar.
import { nuevoId } from './nucleo.js'

export const VACIO = { rol: null, ofertas: null, no: {}, envio: null, choques: [], rechazos: [] }
const enDias = (n, desde) => new Date(new Date(desde).getTime() + n * 86400000).toISOString()
const claveDe = (accion, d) => ({ oferta_guardar: `oferta:${d.producto_id}`, oferta_sacar: `oferta:${d.producto_id}`, oferta_no: `no:${d.producto_id}`, envio_guardar: 'envio', choque_visto: `choque:${d.id}` })[accion]

/** Cómo queda lo último que se supo del servidor cuando salga lo que está en la cola. */
export function conCola(p, cola, productos) {
  const r = { ...p, ofertas: [...(p.ofertas || [])], no: { ...p.no }, choques: [...p.choques] }
  for (const { id, accion, datos: d, creado_en: hecho } of cola) {
    if (accion === 'oferta_guardar') {
      const x = productos.find((y) => y.id === d.producto_id)
      r.ofertas = [{ id: `cola-${id}`, producto_id: d.producto_id, precio: d.precio, termina_en: d.dias ? enDias(d.dias, hecho) : d.termina_en, nombre: x?.nombre, precio_normal: x?.precio, producto_activo: x?.activo ? 1 : 0, dias: d.dias, pendiente: true },
        ...r.ofertas.filter((o) => o.producto_id !== d.producto_id)]
    }
    if (accion === 'oferta_sacar') r.ofertas = r.ofertas.filter((o) => o.producto_id !== d.producto_id)
    if (accion === 'oferta_no') r.no[d.producto_id] = enDias(14, hecho)
    if (accion === 'envio_guardar') r.envio = { ...d.valor, pendiente: true }
    if (accion === 'choque_visto') r.choques = r.choques.filter((c) => c.id !== d.id)
  }
  return r
}

export function crearPanel(db, N) {
  const leerCola = async (q = db) => (await q.consultar('SELECT * FROM cola WHERE negocio_id = ? ORDER BY creado_en, clave', [N])).map((c) => ({ ...c, datos: JSON.parse(c.datos) }))
  const base = async (q = db) => ({ ...VACIO, ...JSON.parse((await q.consultar(`SELECT datos FROM guardado WHERE clave = 'panel' AND negocio_id = ?`, [N]))[0]?.datos || '{}') })
  const poner = (t, p) => t.ejecutar(`INSERT INTO guardado (clave, negocio_id, datos) VALUES ('panel', ?, ?) ON CONFLICT (clave) DO UPDATE SET datos = excluded.datos`, [N, JSON.stringify(p)])
  const guardar = (parte) => db.transaccion(async (t) => poner(t, { ...await base(t), ...parte }))

  /** Deja una acción para la próxima sincronización. "visto" es lo que había al decidir: si en la web cambió, el servidor avisa. */
  const encolar = (accion, d) => db.transaccion(async (t) => {
    const clave = claveDe(accion, d)
    const p = await base(t), previa = (await leerCola(t)).find((c) => c.clave === clave)
    const enServidor = p.ofertas?.find((o) => o.producto_id === d.producto_id)
    const visto = previa ? previa.datos.visto : accion === 'envio_guardar' ? p.envio : enServidor ? { precio: enServidor.precio, termina_en: enServidor.termina_en } : null
    await t.ejecutar('DELETE FROM cola WHERE clave = ? AND negocio_id = ?', [clave, N])
    if (accion === 'oferta_sacar' && !enServidor) return // Todavía no había salido de la tablet.
    const datos = accion === 'envio_guardar' ? { valor: d, visto } : { ...d, ...(accion === 'oferta_sacar' && { id: enServidor.id }), ...(accion.startsWith('oferta_') && accion !== 'oferta_no' && { visto }) }
    await t.ejecutar('INSERT INTO cola (clave, negocio_id, id, accion, datos, creado_en) VALUES (?, ?, ?, ?, ?, ?)', [clave, N, nuevoId(), accion, JSON.stringify(datos), new Date().toISOString()])
  })

  /** Manda la cola. Lo que el servidor rechaza no frena el resto: queda como aviso. */
  async function mandar(pedir, nombreDe) {
    for (const c of await leerCola()) {
      const { valor, ...d } = c.datos
      let rechazo = null
      try { await pedir(c.accion, { ...d, ...valor, hecho_en: c.creado_en }) } catch (e) {
        if (![400, 403, 409, 422].includes(e.estado)) throw e
        rechazo = `${{ oferta_guardar: 'No se publicó la oferta', oferta_sacar: 'No se sacó la oferta', envio_guardar: 'No se cambió el delivery gratis' }[c.accion] || 'No se pudo guardar un cambio'}${d.producto_id ? ` de ${await nombreDe(d.producto_id)}` : ''}: ${e.message}`
      }
      await db.transaccion(async (t) => {
        await t.ejecutar('DELETE FROM cola WHERE id = ? AND negocio_id = ?', [c.id, N])
        if (rechazo) { const p = await base(t); await poner(t, { ...p, rechazos: [...p.rechazos, { id: c.id, texto: rechazo }] }) }
      })
    }
  }
  return {
    leer: async (productos) => conCola(await base(), await leerCola(), productos),
    encolar, mandar, guardar, hayCola: async () => (await leerCola()).length > 0,
    entendido: (id) => db.transaccion(async (t) => { const p = await base(t); await poner(t, { ...p, rechazos: p.rechazos.filter((r) => r.id !== id) }) }),
  }
}
