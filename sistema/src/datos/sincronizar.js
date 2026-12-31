// Sincronización con el servidor. Primero se manda lo pendiente, después se trae lo nuevo.
// - Cada fila lleva su id: mandar dos veces lo mismo no duplica nada.
// - Del stock viajan solo los movimientos (+/-), nunca el número final.
// - Lo que falta mandar nunca se pisa con lo que llega.
// - Lo que se cambia va con cómo estaba antes: el servidor junta los dos lados y, si es el mismo dato, avisa.
import { crearHistorial } from './historial.js'
import { crearPanel } from './panel.js'
import { TABLAS } from './tablas.js'
export { TABLAS }
const NOMBRES = Object.keys(TABLAS)
const claveDe = (tabla) => (tabla === 'negocios' ? 'negocio_id' : 'id')
const FILAS_POR_LOTE = 400
const VENTAS_POR_LOTE = 100

export class ErrorServidor extends Error {
  constructor(mensaje, { estado = 0, tipo = null } = {}) { super(mensaje); this.estado = estado; this.tipo = tipo }
}

export async function llamar(url, accion, { token, cuerpo, blob, metodo, params = {} } = {}) {
  const destino = `${url}?${new URLSearchParams({ r: accion, ...params })}`
  let r
  try {
    r = await fetch(destino, {
      method: metodo || (cuerpo || blob ? 'POST' : 'GET'),
      headers: { ...(token && { 'X-Aura-Token': token }), ...(cuerpo && { 'Content-Type': 'application/json' }), ...(blob && { 'Content-Type': 'image/webp' }) },
      body: blob || (cuerpo ? JSON.stringify(cuerpo) : undefined),
      signal: AbortSignal.timeout(45000),
    })
    if (r.ok && r.headers.get('content-type')?.startsWith('image/')) return await r.blob()
  } catch {
    throw new ErrorServidor('No se pudo llegar al servidor. No se perdió nada, probá de nuevo.')
  }
  const d = await r.json().catch(() => null)
  if (!d) throw new ErrorServidor('Esa dirección no respondió como el servidor de Aura Poty.', { estado: r.status })
  if (!r.ok) throw new ErrorServidor(d.error || 'El servidor tuvo un problema.', { estado: r.status, tipo: d.tipo })
  return d
}

// "aurapoty.com/sistema" -> "https://aurapoty.com/sistema/api/"
export function direccionApi(texto) {
  let t = (texto || '').trim()
  if (!t) throw new Error('Escribí la dirección del servidor')
  const local = /^(https?:\/\/)?(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(t)
  if (!/^https?:\/\//i.test(t)) t = `${local ? 'http' : 'https'}://${t}`
  let u
  try { u = new URL(t) } catch { throw new Error('Esa dirección no es válida') }
  if (u.protocol !== 'https:' && !local) throw new Error('La dirección tiene que empezar con https://')
  return { url: `${u.origin}${u.pathname.replace(/\/(api\/?)?$/, '')}/api/`, local }
}

export function crearSincronizador(db, negocioId, fotos) {
  const N = negocioId
  const panel = crearPanel(db, N)
  const historial = crearHistorial(db, N)
  const leerConexion = async () => (await db.consultar('SELECT * FROM conexion WHERE negocio_id = ?', [N]))[0] || null

  async function hayPendientes() {
    for (const tabla of NOMBRES) if ((await sucias(tabla)).length) return true
    return panel.hayCola()
  }

  // El negocio recién creado (sin tocar) no se manda: pisaría el del servidor.
  const sucias = (tabla) => db.consultar(`SELECT * FROM ${tabla} WHERE negocio_id = ? AND sincronizado = 0
    ${tabla === 'negocios' ? 'AND actualizado_en <> creado_en' : ''} ORDER BY rowid`, [N])
  const antesDe = async (tabla) => new Map((await db.consultar('SELECT id, datos FROM antes WHERE tabla = ?', [tabla])).map((x) => [x.id, JSON.parse(x.datos)]))

  async function conectar({ url, usuario, clave, aparato, tipo, codigo, nueva, reemplazar = false }) {
    const s = await llamar(url, 'entrar', { cuerpo: { usuario, clave, aparato, tipo, codigo, nueva, reemplazar } })
    const antes = await leerConexion()
    await db.transaccion(async (t) => {
      if (antes?.servidor_id !== s.servidor_id) {
        if (tipo === 'consulta') await vaciar(t)
        // Servidor nuevo: hay que mandarle todo desde el principio.
        else for (const tabla of NOMBRES) await t.ejecutar(`UPDATE ${tabla} SET sincronizado = 0 WHERE negocio_id = ?`, [N])
        await t.ejecutar('DELETE FROM antes')
        await t.ejecutar('DELETE FROM cola')
        await t.ejecutar('DELETE FROM guardado')
        await t.ejecutar('UPDATE historial SET sincronizado = 0 WHERE aparato IS NULL') // El histórico no se borra: va también al servidor nuevo.
        await t.ejecutar('DELETE FROM conexion WHERE negocio_id = ?', [N])
      }
      await t.ejecutar(`INSERT INTO conexion (negocio_id, url, servidor_id, token, usuario) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (negocio_id) DO UPDATE SET url = excluded.url, token = excluded.token, usuario = excluded.usuario`, [N, url, s.servidor_id, s.token, s.usuario])
    })
  }

  async function vaciar(t) {
    for (const tabla of [...NOMBRES].reverse()) if (tabla !== 'negocios') await t.ejecutar(`DELETE FROM ${tabla} WHERE negocio_id = ?`, [N])
    for (const tabla of ['antes', 'cola', 'guardado', 'borradores', 'historial']) await t.ejecutar(`DELETE FROM ${tabla}`)
  }

  const olvidarToken = () => db.transaccion((t) => t.ejecutar('UPDATE conexion SET token = NULL WHERE negocio_id = ?', [N]))

  async function salir({ borrarDatos = false } = {}) {
    const c = await leerConexion()
    if (c?.token) await llamar(c.url, 'salir', { token: c.token, metodo: 'POST' }).catch(() => {})
    await olvidarToken()
    if (borrarDatos) await db.transaccion(async (t) => { await vaciar(t); await t.ejecutar('DELETE FROM conexion WHERE negocio_id = ?', [N]) })
  }

  // ── Mandar ───────────────────────────────────────────────────────────────
  async function lotes() {
    const d = {}
    for (const tabla of NOMBRES) d[tabla] = await sucias(tabla)
    const r = []
    const partir = (tabla, filas) => { for (let i = 0; i < filas.length; i += FILAS_POR_LOTE) r.push({ [tabla]: filas.slice(i, i + FILAS_POR_LOTE) }) }
    for (const tabla of ['negocios', 'productos', 'ferias', 'gastos']) partir(tabla, d[tabla])
    // Cada venta viaja entera, con sus productos y movimientos: nunca queda una a medias en el servidor.
    const deVenta = new Map()
    const juntar = (tabla, id, fila) => {
      if (!deVenta.has(id)) deVenta.set(id, { ventas: [], venta_items: [], movimientos_stock: [] })
      deVenta.get(id)[tabla].push(fila)
    }
    for (const v of d.ventas) juntar('ventas', v.id, v)
    for (const i of d.venta_items) juntar('venta_items', i.venta_id, i)
    for (const m of d.movimientos_stock) if (m.venta_id) juntar('movimientos_stock', m.venta_id, m)
    partir('movimientos_stock', d.movimientos_stock.filter((m) => !m.venta_id))
    const grupos = [...deVenta.values()]
    for (let i = 0; i < grupos.length; i += VENTAS_POR_LOTE) {
      const g = grupos.slice(i, i + VENTAS_POR_LOTE)
      r.push(Object.fromEntries(['ventas', 'venta_items', 'movimientos_stock'].map((t) => [t, g.flatMap((x) => x[t])])))
    }
    return r
  }

  const soloDe = (tabla, f) => Object.fromEntries(TABLAS[tabla].map((k) => [k, f[k]]))

  async function mandar(c, avanzar) {
    const todos = await lotes()
    const antes = {}
    for (const t of ['negocios', 'productos', 'ferias', 'gastos']) antes[t] = await antesDe(t)
    // Con cada corrección de stock van las que este aparato ya conocía: si el servidor tiene otra, avisa que hay que contar de nuevo.
    const conocidos = async (f) => (f.tipo === 'ajuste' ? { conocidos: (await db.consultar(`SELECT id FROM movimientos_stock WHERE producto_id = ? AND tipo = 'ajuste' ORDER BY rowid DESC LIMIT 500`, [f.producto_id])).map((x) => x.id) } : {})
    for (const [i, lote] of todos.entries()) {
      avanzar(i / todos.length)
      const cuerpo = {}
      for (const [tabla, filas] of Object.entries(lote)) {
        cuerpo[tabla] = []
        for (const f of filas) cuerpo[tabla].push({ ...soloDe(tabla, f), ...(tabla === 'movimientos_stock' && await conocidos(f)), ...(antes[tabla]?.has(f[claveDe(tabla)]) && { antes: antes[tabla].get(f[claveDe(tabla)]) }) })
      }
      await llamar(c.url, 'enviar', { token: c.token, cuerpo, params: { desde: c.posicion } })
      await db.transaccion(async (t) => {
        for (const [tabla, filas] of Object.entries(lote)) for (const f of filas) {
          // Si se tocó mientras viajaba, sigue pendiente.
          if (antes[tabla]) await t.ejecutar(`DELETE FROM antes WHERE tabla = ? AND id IN (SELECT ${claveDe(tabla)} FROM ${tabla} WHERE ${claveDe(tabla)} = ? AND actualizado_en = ?)`, [tabla, f[claveDe(tabla)], f.actualizado_en])
          const conFecha = f.actualizado_en !== undefined
          await t.ejecutar(`UPDATE ${tabla} SET sincronizado = 1 WHERE ${claveDe(tabla)} = ?${conFecha ? ' AND actualizado_en = ?' : ''}`,
            [f[claveDe(tabla)], ...(conFecha ? [f.actualizado_en] : [])])
          // Se tocó mientras viajaba: ahora el servidor ya tiene lo que se mandó.
          if (antes[tabla]) await t.ejecutar(`INSERT OR REPLACE INTO antes (tabla, id, datos) SELECT ?, ${claveDe(tabla)}, ? FROM ${tabla} WHERE ${claveDe(tabla)} = ? AND sincronizado = 0`, [tabla, JSON.stringify(soloDe(tabla, f)), f[claveDe(tabla)]])
        }
      })
    }
  }

  // ── Traer ────────────────────────────────────────────────────────────────
  async function traer(c) {
    const todo = Object.fromEntries(NOMBRES.map((t) => [t, []]))
    let posicion = c.posicion, borrados = null
    for (let mas = true; mas;) {
      const d = await llamar(c.url, 'novedades', { token: c.token, params: { desde: posicion } })
      for (const t of NOMBRES) todo[t].push(...d.tablas[t])
      posicion = d.cursor
      borrados = d.borrados
      mas = d.hay_mas
    }
    // Primero las ferias cerradas, para que nunca haya dos abiertas a la vez.
    todo.ferias.sort((a, b) => (a.estado === 'abierta') - (b.estado === 'abierta'))
    await db.transaccion(async (t) => {
      await t.ejecutar('PRAGMA defer_foreign_keys = ON')
      for (const tabla of NOMBRES) {
        const columnas = tabla === 'negocios' ? TABLAS[tabla] : [...TABLAS[tabla], 'negocio_id']
        const fija = tabla === 'venta_items' || tabla === 'movimientos_stock'
        for (const f of todo[tabla]) {
          if (tabla === 'negocios') {
            await t.ejecutar(`UPDATE negocios SET ${columnas.map((k) => `${k} = ?`).join(', ')}, sincronizado = 1
              WHERE negocio_id = ? AND (sincronizado = 1 OR actualizado_en = creado_en)`, [...columnas.map((k) => f[k]), N])
            continue
          }
          await t.ejecutar(`INSERT INTO ${tabla} (${columnas.join(', ')}, sincronizado) VALUES (${columnas.map(() => '?').join(', ')}, 1)
            ON CONFLICT (id) DO UPDATE SET ${fija ? '' : `${TABLAS[tabla].slice(1).map((k) => `${k} = excluded.${k}`).join(', ')}, `}sincronizado = 1
            ${fija ? '' : `WHERE ${tabla}.sincronizado = 1`}`, columnas.map((k) => (k === 'negocio_id' ? N : f[k])))
        }
      }
      // Pruebas que se borraron en el servidor: se sacan también de acá. De a 400, por el límite de SQLite.
      for (const tabla of ['movimientos_stock', 'venta_items', 'ventas', 'gastos', 'ferias', 'historial']) {
        const ids = borrados?.[tabla] || []
        for (let i = 0; i < ids.length; i += 400) {
          const x = ids.slice(i, i + 400), en = `(${x.map(() => '?').join(', ')})`
          // Lo que cuelga de una venta borrada (por ejemplo, su anulación hecha en este aparato) también se va.
          if (tabla === 'ventas') for (const h of ['movimientos_stock', 'venta_items']) await t.ejecutar(`DELETE FROM ${h} WHERE venta_id IN ${en}`, x)
          await t.ejecutar(`DELETE FROM ${tabla} WHERE id IN ${en}`, x)
        }
      }
      await t.ejecutar('UPDATE conexion SET posicion = ? WHERE negocio_id = ?', [posicion, N])
    })
  }

  // ── Fotos ────────────────────────────────────────────────────────────────
  const rutas = async () => [...new Set((await db.consultar('SELECT imagen, colores FROM productos WHERE negocio_id = ?', [N]))
    .flatMap((p) => [p.imagen, ...JSON.parse(p.colores).map((c) => c.imagen)]).filter((x) => x?.startsWith('fotos/')))]

  async function mandarFotos(c, avanzar) {
    const todas = await rutas()
    if (!todas.length) return
    const { rutas: faltan } = await llamar(c.url, 'fotos_que_faltan', { token: c.token, cuerpo: { rutas: todas } })
    for (const [i, ruta] of faltan.entries()) {
      avanzar(i / faltan.length)
      const blob = await fotos.leer(ruta)
      if (blob) await llamar(c.url, 'foto', { token: c.token, blob, params: { ruta } })
    }
  }

  async function traerFotos(c, avanzar) {
    const cola = await rutas(), total = cola.length
    const una = async () => {
      for (let ruta; (ruta = cola.shift());) {
        avanzar(1 - (cola.length + 1) / total)
        if (await fotos.leer(ruta)) continue
        try {
          await fotos.guardar(ruta, await llamar(c.url, 'foto', { token: c.token, params: { ruta } }))
        } catch (e) {
          if (e.estado !== 404) throw e // Esa foto todavía no subió desde la tablet.
        }
      }
    }
    await Promise.all(Array.from({ length: 5 }, una))
  }

  /** Permiso, ofertas, delivery y avisos: solo los ve un administrador. */
  async function traerPanel(c) {
    c ??= await leerConexion()
    const { rol } = await llamar(c.url, 'yo', { token: c.token })
    await panel.guardar({ rol, ...(rol === 'admin' ? await llamar(c.url, 'ofertas', { token: c.token }) : { ofertas: null, choques: [] }) })
  }
  const nombreDe = async (id) => (await db.consultar('SELECT nombre FROM productos WHERE id = ?', [id]))[0]?.nombre || 'un producto'

  async function sincronizar({ soloTraer = false, anotarVacias = false, alTraer, alTerminar, alAvanzar = () => {} } = {}) {
    const c = await leerConexion()
    if (!c?.token) throw new ErrorServidor('Hay que entrar con usuario y contraseña.', { estado: 401 })
    const registro = soloTraer ? null : await historial.empezar({ vacias: anotarVacias })
    try {
      // Cada paso ocupa un tramo de la barra.
      const tramo = (desde, hasta, texto) => { alAvanzar(desde, texto); return (x) => alAvanzar(desde + (hasta - desde) * x, texto) }
      if (!soloTraer) {
        await mandar(c, tramo(0.02, 0.45, 'Mandando ventas y ferias…'))
        await mandarFotos(c, tramo(0.45, 0.65, 'Mandando fotos…'))
        await panel.mandar((accion, cuerpo) => llamar(c.url, accion, { token: c.token, cuerpo }), nombreDe)
      }
      const deFotos = tramo(0.65, 0.75, 'Trayendo lo nuevo…')
      await traer(c)
      await traerPanel(c)
      await alTraer?.() // Los datos ya se pueden mostrar. Las fotos van apareciendo.
      deFotos(1)
      await traerFotos(c, tramo(0.75, 1, 'Trayendo fotos…'))
      await db.transaccion((t) => t.ejecutar('UPDATE conexion SET ultima_vez = ? WHERE negocio_id = ?', [new Date().toISOString(), N]))
    } catch (e) {
      await historial.terminar(registro, 'error', e.message)
      if (e.estado === 401) await olvidarToken()
      throw e
    }
    await historial.terminar(registro, 'bien')
    // Los datos ya llegaron y se avisa. Si el histórico no sale ahora, sale en la próxima.
    await alTerminar?.()
    await historial.compartir((accion, x) => llamar(c.url, accion, { token: c.token, ...x }), { soloTraer }).catch(console.error)
  }

  return { conexion: leerConexion, conectar, salir, sincronizar, hayPendientes, panel, historial, traerPanel }
}
