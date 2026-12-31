// Prueba contra un servidor de verdad, recién instalado y vacío:
// AURA_API=http://localhost/aura/api/ AURA_USUARIO=... AURA_CLAVE=... npm test
import initSqlJs from 'sql.js'
import { createHmac } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { crearNucleo, nuevoId, prepararBase } from '../src/datos/nucleo.js'
import { cargarPrueba } from '../src/datos/prueba.js'
import { crearSincronizador, direccionApi, llamar } from '../src/datos/sincronizar.js'
import { crearConexion } from '../src/datos/sqlite.js'

const { AURA_WEB: WEB, AURA_API: url, AURA_USUARIO: usuario, AURA_CLAVE: clave, AURA_BASE: base } = process.env
const SQL = await initSqlJs()
const N = 'aura-poty'

async function aparato(tipo, extra = {}) {
  const db = crearConexion(SQL, null)
  await prepararBase(db, N, 'Aura Poty')
  const caja = new Map()
  const sinc = crearSincronizador(db, N, { leer: async (r) => caja.get(r), guardar: async (r, b) => { caja.set(r, b) } })
  return { db, caja, sinc, n: crearNucleo(db, N), entrar: (x = {}) => sinc.conectar({ url, usuario, clave, aparato: `Prueba ${tipo}`, tipo, ...extra, ...x }) }
}
const foto = async (a) => ({
  productos: (await a.n.productos()).map((p) => [p.id, p.nombre, p.stock, p.vendidos, p.imagen]),
  ferias: (await a.n.ferias()).map((f) => [f.id, f.estado, f.ventas, f.ganancia, f.totalGastos, f.unidades]),
  casa: (await a.n.negocio()).casa_lat,
})
const token = async (a) => (await a.sinc.conexion()).token

it('entiende la dirección que se escribe', () => {
  expect(direccionApi('sistema.aurapoty.com').url).toBe('https://sistema.aurapoty.com/api/')
  expect(direccionApi('https://aurapoty.com/sistema/').url).toBe('https://aurapoty.com/sistema/api/')
  expect(direccionApi('localhost/aura').url).toBe('http://localhost/aura/api/')
  expect(direccionApi('192.168.0.5/aura/api').url).toBe('http://192.168.0.5/aura/api/')
  expect(() => direccionApi('http://aurapoty.com')).toThrow('https')
})

describe.skipIf(!url)('con servidor', () => {
  let tablet, web
  it('la tablet manda todo y la web ve lo mismo', async () => {
    tablet = await aparato('vende')
    await cargarPrueba(tablet.db)
    const ruta = `fotos/${nuevoId()}.webp`
    tablet.caja.set(ruta, new Blob([readFileSync(new URL('../public/demo/p1.webp', import.meta.url))], { type: 'image/webp' }))
    await tablet.n.guardarProducto({ nombre: "Ñandutí 'raro' 🌸", precio: 99000, costo: 1, categoria: 'Yerbero', stock_minimo: 0, imagen: ruta, colores: [{ nombre: 'Rojo', hex: '#f00' }] }, { stockInicial: 7 })
    await expect(tablet.entrar({ clave: 'cualquiera-mal' })).rejects.toThrow('incorrectos')
    await tablet.entrar()
    await tablet.sinc.sincronizar()
    expect(await tablet.sinc.hayPendientes()).toBe(false)
    expect(await tablet.n.pendientes()).toBe(0)
    web = await aparato('consulta')
    await web.entrar()
    await web.sinc.sincronizar({ soloTraer: true })
    expect(await foto(web)).toEqual(await foto(tablet))
    expect((await foto(web)).casa).toBe(-25.34)
    expect(web.caja.get(ruta).size).toBe(tablet.caja.get(ruta).size)
    const [p] = await tablet.n.productos()
    expect((await web.n.historial(p.id)).map((m) => m.queda)).toEqual((await tablet.n.historial(p.id)).map((m) => m.queda))
  })
  it('se corta la respuesta: al reenviar no se duplica nada', async () => {
    const [p] = await tablet.n.productos()
    const id = await tablet.n.registrarVenta({ id: nuevoId(), items: [{ productoId: p.id, cantidad: 2, precio: p.precio }], efectivo: 2 * p.precio, transferencia: 0 })
    const real = globalThis.fetch
    globalThis.fetch = async (...a) => { const r = await real(...a); if (String(a[0]).includes('r=enviar')) throw new Error('corte'); return r }
    await expect(tablet.sinc.sincronizar()).rejects.toThrow('No se perdió nada')
    globalThis.fetch = real
    expect(await tablet.n.pendientes()).toBe(1)
    await tablet.sinc.sincronizar()
    await web.sinc.sincronizar({ soloTraer: true })
    expect(await foto(web)).toEqual(await foto(tablet))
    expect((await web.n.productos()).find((x) => x.id === p.id).stock).toBe(p.stock - 2)
    // Borrar la venta devuelve el stock también del otro lado.
    await tablet.n.anularVenta(id)
    await tablet.sinc.sincronizar()
    await web.sinc.sincronizar({ soloTraer: true })
    expect((await web.n.productos()).find((x) => x.id === p.id).stock).toBe(p.stock)
  })
  it('lo que se toca mientras sincroniza queda pendiente y no se pisa', async () => {
    const [p] = await tablet.n.productos()
    await tablet.n.guardarProducto({ ...p, precio: 1000 })
    const real = globalThis.fetch
    globalThis.fetch = async (...a) => {
      if (String(a[0]).includes('r=enviar')) { globalThis.fetch = real; await new Promise((ok) => setTimeout(ok, 5)); await tablet.n.guardarProducto({ ...p, precio: 2000 }) }
      return real(...a)
    }
    await tablet.sinc.sincronizar()
    expect((await tablet.n.productos()).find((x) => x.id === p.id).precio).toBe(2000)
    expect(await tablet.sinc.hayPendientes()).toBe(true)
    await tablet.sinc.sincronizar()
    await web.sinc.sincronizar({ soloTraer: true })
    expect((await web.n.productos()).find((x) => x.id === p.id).precio).toBe(2000)
  })
  it('sin permiso no se ve nada', async () => {
    await expect(llamar(url, 'novedades', { token: 'x' })).rejects.toThrow('volver a entrar')
    await expect(llamar(url, 'foto', { token: await token(web), params: { ruta: 'fotos/../../config.php' } })).rejects.toThrow('no válida')
  })
  it('un administrador carga desde la web: productos, stock, fotos y ofertas, y nada más', async () => {
    const t = (await llamar(url, 'entrar', { cuerpo: { usuario, clave, tipo: 'consulta', aparato: 'Admin web' } })).token
    const db = await aparato('consulta')
    await db.entrar()
    await db.sinc.sincronizar({ soloTraer: true })
    const ruta = `fotos/${nuevoId()}.webp`, delColor = `fotos/${nuevoId()}.webp`
    const foto1 = new Blob([readFileSync(new URL('../public/demo/p1.webp', import.meta.url))], { type: 'image/webp' })
    db.caja.set(ruta, foto1).set(delColor, foto1)
    const id = await db.n.guardarProducto({ nombre: 'Desde la web', precio: 50000, costo: 0, categoria: 'Perfumes', stock_minimo: 1, imagen: ruta, colores: [{ nombre: 'Rosa', hex: '#fcc', imagen: delColor }] }, { stockInicial: 4 })
    await db.sinc.sincronizar()
    expect(await db.sinc.hayPendientes()).toBe(false)
    await tablet.sinc.sincronizar()
    expect((await tablet.n.productos()).find((p) => p.id === id)).toMatchObject({ stock: 4, imagen: ruta })
    expect(tablet.caja.get(delColor).size).toBe(foto1.size)
    const a = new Date().toISOString(), m = { id: nuevoId(), producto_id: id, cantidad: 5, tipo: 'ajuste', motivo: null, venta_id: null, creado_en: a }
    // En una feria solo vende la tablet, y solo ella la empieza.
    const [deFeria] = await db.db.consultar('SELECT * FROM ventas WHERE feria_id IS NOT NULL LIMIT 1')
    const suelta = { id: nuevoId(), feria_id: deFeria.feria_id, total: 0, efectivo: 0, transferencia: 0, anulada_en: null, creado_en: a, actualizado_en: a }
    for (const lote of [{ ventas: [suelta] }, { ventas: [{ ...deFeria, anulada_en: a }] }, { movimientos_stock: [{ ...m, tipo: 'anulacion', venta_id: deFeria.id }] }]) {
      await expect(llamar(url, 'enviar', { token: t, cuerpo: lote })).rejects.toThrow('en la tablet')
    }
    const nuevaFeria = { id: nuevoId(), nombre: 'x', fecha: '2026-12-31', estado: 'abierta', gastos_confirmados: 0, abierta_en: a, creado_en: a, actualizado_en: a }
    await expect(llamar(url, 'enviar', { token: t, cuerpo: { ferias: [nuevaFeria] } })).rejects.toThrow('en la tablet')
    await db.n.guardarProducto({ ...(await db.n.productos()).find((p) => p.id === id), costo: 30000 })
    await db.n.cargarMercaderia(id, 2)
    await db.sinc.sincronizar()
    await db.sinc.sincronizar()
    const { registro } = await llamar(url, 'administrar', { token: t })
    for (const que of ['Cargó Desde la web', 'Costo de Desde la web: de 0 a 30000', 'Stock de Desde la web: +2']) expect(registro.filter((r) => r.que === que)).toHaveLength(1)
    const oferta = (x) => llamar(url, 'oferta_guardar', { token: t, cuerpo: { producto_id: id, precio: 40000, termina_en: null, ...x } })
    await expect(oferta({ precio: 50000 })).rejects.toThrow('menor')
    await expect(oferta({ precio: '1' })).rejects.toThrow('menor')
    await expect(oferta({ producto_id: nuevoId() })).rejects.toThrow('Elegí')
    await expect(oferta({ termina_en: '2020-01-01T00:00:00.000Z' })).rejects.toThrow('ya pasó')
    await oferta({ termina_en: '2099-01-01T00:00:00.000Z' })
    await oferta({ precio: 39000 })
    const { ofertas } = await llamar(url, 'ofertas', { token: t })
    expect(ofertas).toHaveLength(1)
    expect(ofertas[0]).toMatchObject({ producto_id: id, precio: 39000, termina_en: null, precio_normal: 50000 })
    // Sugerencias rechazadas y delivery gratis: apagado hasta que un administrador lo prenda.
    const delivery = (x) => llamar(url, 'envio_guardar', { token: t, cuerpo: { activo: true, desde: 120000, cosmeticos: 3, ciudades: 'Luque', ...x } })
    const tieneWeb = async () => WEB ? (await (await fetch(`${WEB}datos.php`)).json()).envio : null
    expect((await llamar(url, 'ofertas', { token: t })).envio.activo).toBe(false)
    expect(await tieneWeb()).toBe(null)
    await expect(delivery({ desde: '1' })).rejects.toThrow('Revisá')
    await expect(delivery({ desde: 0, cosmeticos: 0 })).rejects.toThrow('Poné')
    await expect(delivery({ ciudades: ' ' })).rejects.toThrow('ciudades')
    await delivery()
    if (WEB) expect(await tieneWeb()).toEqual({ desde: 120000, cosmeticos: 3, ciudades: 'Luque' })
    await delivery({ activo: false })
    expect(await tieneWeb()).toBe(null)
    await expect(llamar(url, 'oferta_no', { token: t, cuerpo: { producto_id: nuevoId() } })).rejects.toThrow('Elegí')
    await llamar(url, 'oferta_no', { token: t, cuerpo: { producto_id: id } })
    expect(Object.keys((await llamar(url, 'ofertas', { token: t })).no)).toEqual([id])
    if (WEB) {
      const crudo = await (await fetch(`${WEB}datos.php`)).text(), d = JSON.parse(crudo)
      expect(crudo).not.toMatch(/costo|cost|motivo|stock_minimo/)
      const p = d.productos.find((x) => x.id === id)
      expect(p).toMatchObject({ price: 50000, stock: 6, image_url: `/${ruta}`, variants: [{ color_name: 'Rosa', image_url: `/${delColor}` }] })
      expect(Object.keys(p).sort()).toEqual(['brand', 'category', 'description', 'emoji', 'gender', 'id', 'image_url', 'main_option', 'name', 'option_type', 'price', 'stock', 'url', 'variants'])
      expect(d.ofertas).toMatchObject([{ product_id: id, sale_price: 39000, name: 'Desde la web' }])
      const pagina = await (await fetch(new URL(p.url, WEB))).text()
      expect(pagina).toContain('<title>Desde la web en Paraguay | Aura Poty</title>')
      expect(pagina).not.toMatch(/30000|costo/)
      expect(await (await fetch(`${WEB}sitemap.xml`)).text()).toContain(p.url)
      const ver = async () => [(await fetch(WEB + ruta)).status, (await fetch(WEB + delColor)).status]
      expect(await ver()).toEqual([200, 200])
      await db.n.guardarProducto({ ...(await db.n.productos()).find((x) => x.id === id), activo: false })
      await db.sinc.sincronizar()
      expect(await ver()).toEqual([404, 404])
      expect((await fetch(new URL(p.url, WEB))).status).toBe(404)
      expect(await (await fetch(`${WEB}sitemap.xml`)).text()).not.toContain(p.url)
      expect(await (await fetch(`${WEB}datos.php?${Date.now()}`)).text()).not.toContain(id)
    }
    await llamar(url, 'oferta_sacar', { token: t, cuerpo: { id: ofertas[0].id } })
    expect((await llamar(url, 'ofertas', { token: t })).ofertas).toHaveLength(0)
  })
  it('durante una feria sin sincronizar, la notebook carga stock y al final todo suma', async () => {
    const f = await tablet.n.guardarFeria({ nombre: 'Feria corta', fecha: '2026-12-29', estimados: {} })
    const [p] = await tablet.n.productos()
    await tablet.n.empezarFeria(f)
    const vender = () => tablet.n.registrarVenta({ id: nuevoId(), feriaId: f, items: [{ productoId: p.id, cantidad: 1, precio: p.precio }], efectivo: p.precio, transferencia: 0 })
    await vender()
    await web.n.cargarMercaderia(p.id, 5)
    await web.sinc.sincronizar()
    await vender()
    await tablet.n.terminarFeria(f)
    // Se corta a la mitad: lo que falta sigue en la tablet, y el avance nunca retrocede.
    const real = globalThis.fetch
    globalThis.fetch = async (...a) => { if (String(a[0]).includes('r=novedades')) throw new Error('corte'); return real(...a) }
    await expect(tablet.sinc.sincronizar()).rejects.toThrow('No se perdió nada')
    globalThis.fetch = real
    const partes = []
    await tablet.sinc.sincronizar({ alAvanzar: (x) => partes.push(x) })
    expect(partes).toEqual([...partes].sort((a, b) => a - b))
    expect(await tablet.sinc.hayPendientes()).toBe(false)
    await web.sinc.sincronizar()
    for (const a of [tablet, web]) expect((await a.n.productos()).find((x) => x.id === p.id).stock).toBe(p.stock + 3)
    expect((await web.n.ferias()).find((x) => x.id === f)).toMatchObject({ estado: 'cerrada', unidades: 2 })
  })
  describe('los dos lados con las mismas funciones', () => {
    const panel = (a) => a.n.productos().then((p) => a.sinc.panel.leer(p))
    const prod = async (a, id) => (await a.n.productos()).find((x) => x.id === id)
    const editar = async (a, id, x) => a.n.guardarProducto({ ...await prod(a, id), ...x })
    const espera = () => new Promise((ok) => setTimeout(ok, 5))
    let id
    it('datos distintos del mismo producto se juntan; el mismo dato avisa y se puede elegir', async () => {
      await tablet.sinc.sincronizar(); await web.sinc.sincronizar()
      id = (await tablet.n.productos())[1].id
      const antes = await prod(tablet, id)
      await editar(tablet, id, { descripcion: 'De la tablet', stock_minimo: 9 })
      await espera()
      await editar(web, id, { costo: 12345, stock_minimo: 17 })
      await web.sinc.sincronizar()
      // Se corta después de que el servidor guardó: al reenviar no se repite el aviso.
      const real = globalThis.fetch
      globalThis.fetch = async (...a) => { const r = await real(...a); if (String(a[0]).includes('r=enviar')) throw new Error('corte'); return r }
      await expect(tablet.sinc.sincronizar()).rejects.toThrow('No se perdió nada')
      globalThis.fetch = real
      await tablet.sinc.sincronizar(); await web.sinc.sincronizar()
      for (const a of [tablet, web]) expect(await prod(a, id)).toMatchObject({ descripcion: 'De la tablet', costo: 12345, stock_minimo: 17, precio: antes.precio })
      for (const a of [tablet, web]) expect((await panel(a)).choques).toMatchObject([{ fila_id: id, campo: 'stock_minimo', quedo: '17', otro: '9', quedo_de: 'sistema' }])
      expect((await tablet.db.consultar('SELECT * FROM antes'))).toHaveLength(0)
      // La tablet lo marca sin internet y sale al sincronizar.
      await tablet.sinc.panel.encolar('choque_visto', { id: (await panel(tablet)).choques[0].id })
      expect((await panel(tablet)).choques).toHaveLength(0)
      expect((await panel(web)).choques).toHaveLength(1)
      await tablet.sinc.sincronizar(); await web.sinc.sincronizar()
      expect((await panel(web)).choques).toHaveLength(0)
      // Uno solo cambia: no hay aviso.
      await editar(tablet, id, { precio: antes.precio + 1000 })
      await tablet.sinc.sincronizar(); await web.sinc.sincronizar()
      expect((await prod(web, id)).precio).toBe(antes.precio + 1000)
      expect((await panel(tablet)).choques).toHaveLength(0)
    })
    it('si los dos corrigen el stock, avisa que hay que contar', async () => {
      const { stock } = await prod(tablet, id)
      await tablet.n.ajustarStock(id, stock + 3, 'conteo')
      await tablet.n.ajustarStock(id, stock + 4, 'conteo')
      await tablet.sinc.sincronizar()
      expect((await panel(tablet)).choques).toHaveLength(0) // Dos correcciones propias no chocan.
      await web.n.ajustarStock(id, stock + 4, 'conteo')
      await web.sinc.sincronizar(); await tablet.sinc.sincronizar()
      const { choques } = await panel(tablet)
      expect(choques).toMatchObject([{ fila_id: id, campo: 'stock' }])
      for (const a of [tablet, web]) expect((await prod(a, id)).stock).toBe(stock + 8)
      await tablet.sinc.panel.encolar('choque_visto', { id: choques[0].id })
      await tablet.sinc.sincronizar()
    })
    it('la web vende, y una venta borrada en los dos lados devuelve el stock una sola vez', async () => {
      await web.sinc.sincronizar()
      const p = await prod(web, id)
      const v = await web.n.registrarVenta({ id: nuevoId(), items: [{ productoId: id, cantidad: 2, precio: p.precio }], efectivo: 0, transferencia: 2 * p.precio })
      await web.sinc.sincronizar(); await tablet.sinc.sincronizar()
      expect((await prod(tablet, id)).stock).toBe(p.stock - 2)
      await web.n.anularVenta(v); await espera(); await tablet.n.anularVenta(v)
      await web.sinc.sincronizar(); await tablet.sinc.sincronizar(); await web.sinc.sincronizar()
      for (const a of [tablet, web]) expect((await prod(a, id)).stock).toBe(p.stock)
    })
    it('la web prepara la feria y corrige gastos; la tablet la empieza y la termina', async () => {
      const f = await web.n.guardarFeria({ nombre: 'Desde la notebook', fecha: '2026-12-31', estimados: { stand: 50000 } })
      await web.n.guardarCasa({ lugar: 'Depósito', lat: -25.3, lng: -57.5 })
      await web.sinc.sincronizar(); await tablet.sinc.sincronizar()
      expect((await tablet.n.negocio()).casa_lugar).toBe('Depósito')
      await tablet.n.empezarFeria(f)
      await espera()
      await web.n.guardarFeria({ id: f, nombre: 'Nombre nuevo', fecha: '2026-12-31', estimados: { stand: 50000 } })
      await web.sinc.sincronizar(); await tablet.sinc.sincronizar(); await web.sinc.sincronizar()
      for (const a of [tablet, web]) expect((await a.n.ferias()).find((x) => x.id === f)).toMatchObject({ nombre: 'Nombre nuevo', estado: 'abierta' })
      await tablet.n.terminarFeria(f)
      await tablet.sinc.sincronizar(); await web.sinc.sincronizar()
      await web.n.guardarGastosReales(f, { combustible: 1, comida: 2, stand: 60000, otros: 0 }, 7)
      await web.sinc.sincronizar(); await tablet.sinc.sincronizar()
      expect((await tablet.n.ferias()).find((x) => x.id === f)).toMatchObject({ totalGastos: 60003, personas: 7, estado: 'cerrada' })
      expect((await panel(tablet)).choques).toHaveLength(0)
    })
    it('ofertas y delivery sin internet: salen al sincronizar y no pisan lo que cambió otro', async () => {
      const t = await token(web), cola = (...x) => tablet.sinc.panel.encolar(...x)
      const [, , p2, p3] = await tablet.n.productos(), p = await prod(tablet, id)
      const enWeb = async () => (await llamar(url, 'ofertas', { token: t })).ofertas.map((o) => [o.producto_id, o.precio])
      await cola('oferta_guardar', { producto_id: id, precio: p.precio - 1000, dias: 3 })
      await cola('oferta_guardar', { producto_id: p2.id, precio: p2.precio - 1000, dias: 3 })
      expect((await panel(tablet)).ofertas.filter((o) => o.pendiente)).toHaveLength(2)
      expect(await tablet.sinc.hayPendientes()).toBe(true)
      expect(await enWeb()).toEqual([])
      await cola('oferta_sacar', { producto_id: p2.id }) // Se arrepintió antes de sincronizar.
      const real = globalThis.fetch
      globalThis.fetch = async (...a) => { const r = await real(...a); if (String(a[0]).includes('r=oferta_guardar')) throw new Error('corte'); return r }
      await expect(tablet.sinc.sincronizar()).rejects.toThrow('No se perdió nada')
      globalThis.fetch = real
      await tablet.sinc.sincronizar()
      expect(await enWeb()).toEqual([[id, p.precio - 1000]])
      expect(await tablet.sinc.hayPendientes()).toBe(false)
      const o = (await panel(tablet)).ofertas[0]
      expect(o.pendiente).toBeUndefined()
      expect(new Date(o.termina_en) - Date.now()).toBeGreaterThan(2.9 * 86400000)
      expect((await panel(tablet)).choques).toHaveLength(0)
      // Los dos la cambian: queda la última y avisa.
      await llamar(url, 'oferta_guardar', { token: t, cuerpo: { producto_id: id, precio: p.precio - 2000, dias: 3 } })
      await new Promise((ok) => setTimeout(ok, 1100))
      await cola('oferta_guardar', { producto_id: id, precio: p.precio - 3000, dias: 3 })
      await cola('oferta_guardar', { producto_id: p3.id, precio: p3.precio, dias: 3 }) // Rechazada: no frena al resto.
      await cola('envio_guardar', { activo: false, desde: 90000, cosmeticos: 2, ciudades: 'Luque' })
      await tablet.sinc.sincronizar()
      expect(await enWeb()).toEqual([[id, p.precio - 3000]])
      const d = await panel(tablet)
      expect(d.envio).toMatchObject({ desde: 90000, cosmeticos: 2 })
      expect(d.choques).toMatchObject([{ tabla: 'ofertas', quedo: String(p.precio - 3000), otro: String(p.precio - 2000), quedo_de: 'tablet' }])
      expect(d.rechazos).toHaveLength(1)
      expect(d.rechazos[0].texto).toContain('menor')
      // Sacar en la tablet una que mientras tanto cambiaron: no se saca.
      await llamar(url, 'oferta_guardar', { token: t, cuerpo: { producto_id: id, precio: p.precio - 4000, dias: 3 } })
      await cola('oferta_sacar', { producto_id: id })
      await tablet.sinc.sincronizar()
      expect(await enWeb()).toEqual([[id, p.precio - 4000]])
      await cola('oferta_sacar', { producto_id: id })
      await tablet.sinc.sincronizar()
      expect(await enWeb()).toEqual([])
      for (const r of (await panel(tablet)).rechazos) await tablet.sinc.panel.entendido(r.id)
      expect((await panel(tablet)).rechazos).toHaveLength(0)
      for (const c of (await panel(tablet)).choques) await cola('choque_visto', { id: c.id })
      await tablet.sinc.sincronizar()
    })
  })
  it('el historial guarda cada sincronización, también las que fallan, y se ve en los dos lados', async () => {
    await tablet.sinc.sincronizar(); await web.sinc.sincronizar()
    const antes = (await tablet.sinc.historial.lista(500)).length
    const f = await tablet.n.guardarFeria({ nombre: 'Feria del historial', fecha: '2026-12-31', estimados: {} })
    await tablet.n.empezarFeria(f)
    const [p] = await tablet.n.productos()
    await tablet.n.registrarVenta({ id: nuevoId(), feriaId: f, items: [{ productoId: p.id, cantidad: 2, precio: 1000 }], efectivo: 1500, transferencia: 500 })
    await tablet.n.terminarFeria(f)
    // Antes de sincronizar ya se ve, marcada como pendiente.
    expect((await tablet.n.todasLasVentas())[0]).toMatchObject({ sincronizado: 0, feria: 'Feria del historial', efectivo: 1500, transferencia: 500, items: [{ nombre: p.nombre, cantidad: 2 }] })
    const real = globalThis.fetch
    globalThis.fetch = async () => { throw new Error('sin internet') }
    await expect(tablet.sinc.sincronizar()).rejects.toThrow('No se perdió nada')
    globalThis.fetch = real
    // La app se cierra a la mitad: queda anotado como cortado.
    await new Promise((ok) => setTimeout(ok, 5)); await tablet.sinc.historial.empezar({ vacias: true }); await new Promise((ok) => setTimeout(ok, 5))
    await tablet.sinc.sincronizar()
    const mios = (await tablet.sinc.historial.lista(500)).slice(0, 3)
    expect(mios.map((r) => r.estado)).toEqual(['bien', 'cortada', 'error'])
    expect((await tablet.sinc.historial.lista(500)).length).toBe(antes + 3)
    for (const r of mios) expect(r.detalle).toMatchObject({ ventas: [{ feria: 'Feria del historial', total: 2000, efectivo: 1500, transferencia: 500, items: [{ nombre: p.nombre, cantidad: 2, precio: 1000 }] }], ferias: [{ nombre: 'Feria del historial', estado: 'cerrada' }] })
    // Cambiar el nombre después no toca lo que quedó anotado.
    await tablet.n.guardarProducto({ ...p, nombre: 'Otro nombre' })
    await tablet.sinc.sincronizar(); await web.sinc.sincronizar()
    const enWeb = await web.sinc.historial.lista(500)
    // Feria ya sincronizada: en la tablet se completa el lugar y en la web los gastos. Quedan los dos.
    const mia = async (a) => (await a.n.ferias()).find((x) => x.id === f)
    await tablet.n.corregirFeria({ ...await mia(tablet), lugar: 'Luque', lat: -25.27, lng: -57.48 }, null)
    await web.n.corregirFeria(await mia(web), { combustible: 7, comida: 8, stand: 9, otros: 0 }, 30)
    await web.sinc.sincronizar(); await tablet.sinc.sincronizar(); await web.sinc.sincronizar()
    for (const a of [tablet, web]) expect(await mia(a)).toMatchObject({ lugar: 'Luque', lat: -25.27, estado: 'cerrada', personas: 30, gastos_confirmados: 1, totalGastos: 24, ventas: 2000 })
    for (const r of mios) expect(enWeb.find((x) => x.id === r.id)).toMatchObject({ aparato: 'Prueba vende', usuario, estado: r.estado, mensaje: r.mensaje, detalle: r.detalle })
    expect((await web.n.todasLasVentas())[0]).toMatchObject({ sincronizado: 1, feria: 'Feria del historial' })
    await tablet.n.guardarProducto(p); await tablet.sinc.sincronizar()
    const t = await token(web), malo = { id: nuevoId(), empezo_en: new Date().toISOString(), estado: 'bien', detalle: '{"ventas":[{}]}' }
    await expect(llamar(url, 'historial_guardar', { token: t, cuerpo: { registros: [malo] } })).rejects.toThrow('no válido')
    // Ni se cambia ni se borra: reenviarlo distinto no hace nada.
    await llamar(url, 'historial_guardar', { token: t, cuerpo: { registros: [{ ...mios[0], estado: 'error', detalle: JSON.stringify(mios[0].detalle) }] } })
    const otra = await aparato('consulta'); await otra.entrar(); await otra.sinc.sincronizar({ soloTraer: true })
    expect((await otra.sinc.historial.lista(500)).find((r) => r.id === mios[0].id).estado).toBe('bien')
  })
  // AURA_BASE: nombre de la base local, para correr el mismo SQL que se usa en el hosting.
  it.skipIf(!base)('las pruebas borradas salen de todos los aparatos y no vuelven, sin tocar lo demás', async () => {
    await tablet.sinc.sincronizar(); await web.sinc.sincronizar()
    const antes = await foto(tablet)
    const f = await tablet.n.guardarFeria({ nombre: 'De prueba', fecha: '2026-12-31', estimados: { stand: 5 } })
    await tablet.n.empezarFeria(f)
    const p = (await tablet.n.productos()).find((x) => x.stock > 3)
    const vender = (feriaId) => tablet.n.registrarVenta({ id: nuevoId(), feriaId, items: [{ productoId: p.id, cantidad: 1, precio: 10 }], efectivo: 10, transferencia: 0 })
    const v = [await vender(f), await vender(f), await vender(null)]
    await tablet.n.terminarFeria(f); await tablet.sinc.sincronizar(); await web.sinc.sincronizar()
    const [h] = await tablet.sinc.historial.lista(1)
    // La tablet borra una de esas ventas sin saber que ya no está en el servidor.
    await tablet.n.anularVenta(v[2])
    execFileSync('mariadb', [base], { input: `SET @ferias='${f}', @ventas='${v}', @historial='${h.id}';\n${readFileSync(new URL('../../servidor/borrar-pruebas.sql', import.meta.url), 'utf8')}` })
    for (const a of [tablet, web]) {
      await a.sinc.sincronizar()
      expect(await foto(a)).toEqual(antes)
      expect((await a.n.todasLasVentas()).filter((x) => v.includes(x.id))).toEqual([])
      expect((await a.sinc.historial.lista(500)).some((x) => x.id === h.id)).toBe(false)
      expect(await a.db.consultar('PRAGMA foreign_key_check')).toEqual([])
    }
    const nueva = await aparato('consulta'); await nueva.entrar(); await nueva.sinc.sincronizar({ soloTraer: true })
    expect((await foto(nueva)).productos).toEqual(antes.productos)
    // Un aparato que todavía la tuviera sin mandar tampoco la revive.
    await tablet.db.transaccion((t) => t.ejecutar("INSERT INTO ventas (id, negocio_id, total, efectivo, transferencia, creado_en, actualizado_en) SELECT ?, negocio_id, 0, 0, 0, creado_en, creado_en FROM negocios", [v[0]]))
    await tablet.sinc.sincronizar()
    expect(await foto(tablet)).toEqual(antes)
    expect((await tablet.n.todasLasVentas()).some((x) => x.id === v[0])).toBe(false)
  })
  it('rechaza lotes malos enteros', async () => {
    const t = await token(tablet), a = new Date().toISOString(), [p] = await tablet.n.productos()
    const venta = { id: nuevoId(), feria_id: null, total: 10, efectivo: 10, transferencia: 0, anulada_en: null, creado_en: a, actualizado_en: a }
    const item = { id: nuevoId(), venta_id: venta.id, producto_id: p.id, nombre: 'x', cantidad: 1, precio: 9, costo: 1, creado_en: a }
    await expect(llamar(url, 'enviar', { token: t, cuerpo: { ventas: [venta] } })).rejects.toThrow('incompleta')
    await expect(llamar(url, 'enviar', { token: t, cuerpo: { ventas: [venta], venta_items: [item] } })).rejects.toThrow('incompleta')
    await expect(llamar(url, 'enviar', { token: t, cuerpo: { ventas: [{ ...venta, total: 10.5 }] } })).rejects.toThrow('no válido')
    await expect(llamar(url, 'foto', { token: t, blob: new Blob(['<?php echo 1;']), params: { ruta: `fotos/${nuevoId()}.webp` } })).rejects.toThrow('WebP')
    await web.sinc.sincronizar({ soloTraer: true })
    expect((await web.db.consultar('SELECT id FROM ventas WHERE id = ?', [venta.id])).length).toBe(0)
  })
  it('tablet nueva: pide confirmar, recupera todo y la vieja queda afuera sin perder lo suyo', async () => {
    const f = await tablet.n.guardarFeria({ nombre: 'Feria abierta', fecha: '2026-12-30', estimados: {} })
    await tablet.n.empezarFeria(f)
    await tablet.sinc.sincronizar()
    const nueva = await aparato('vende')
    await expect(nueva.entrar()).rejects.toMatchObject({ tipo: 'otro_aparato' })
    await nueva.entrar({ reemplazar: true })
    await nueva.sinc.sincronizar()
    expect(await foto(nueva)).toEqual(await foto(tablet))
    const [p] = await tablet.n.productos()
    await tablet.n.registrarVenta({ id: nuevoId(), feriaId: f, items: [{ productoId: p.id, cantidad: 1, precio: p.precio }], efectivo: p.precio, transferencia: 0 })
    await expect(tablet.sinc.sincronizar()).rejects.toThrow('volver a entrar')
    expect(await tablet.n.pendientes()).toBe(1)
    await nueva.n.registrarVenta({ id: nuevoId(), feriaId: f, items: [{ productoId: p.id, cantidad: 1, precio: p.precio }], efectivo: p.precio, transferencia: 0 })
    await nueva.n.terminarFeria(f)
    await nueva.sinc.sincronizar()
    await tablet.entrar({ reemplazar: true })
    await tablet.sinc.sincronizar()
    expect((await tablet.n.productos()).find((x) => x.id === p.id).stock).toBe(p.stock - 2)
    expect((await tablet.n.ferias()).find((x) => x.id === f)).toMatchObject({ estado: 'cerrada', unidades: 2 })
  })
  it('muchas ventas viajan en varias páginas', async () => {
    const [p] = await tablet.n.productos()
    await tablet.db.transaccion(async (t) => {
      for (let i = 0; i < 1300; i++) {
        const v = nuevoId(), a = new Date(1767000000000 + i * 1000).toISOString()
        await t.ejecutar('INSERT INTO ventas (id, negocio_id, total, efectivo, transferencia, creado_en, actualizado_en) VALUES (?, ?, 5, 5, 0, ?, ?)', [v, N, a, a])
        await t.ejecutar(`INSERT INTO venta_items (id, negocio_id, venta_id, producto_id, nombre, cantidad, precio, costo, creado_en) VALUES (?, ?, ?, ?, 'x', 1, 5, 1, ?)`, [nuevoId(), N, v, p.id, a])
        await t.ejecutar(`INSERT INTO movimientos_stock (id, negocio_id, producto_id, cantidad, tipo, venta_id, creado_en) VALUES (?, ?, ?, -1, 'venta', ?, ?)`, [nuevoId(), N, p.id, v, a])
      }
    })
    await tablet.sinc.sincronizar()
    const otra = await aparato('consulta')
    await otra.entrar()
    await otra.sinc.sincronizar({ soloTraer: true })
    expect(await foto(otra)).toEqual(await foto(tablet))
  }, 60000)
  describe('usuarios', () => {
    let t, ana
    const pedir = (accion, cuerpo, token = t) => llamar(url, accion, { token, cuerpo: { mi_clave: clave, ...cuerpo } })
    const totp = (secreto, pasos = 0) => {
      const bits = [...secreto].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('')
      const k = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)))
      const n = Buffer.alloc(8); n.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + pasos))
      const h = createHmac('sha1', k).update(n).digest()
      return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1000000).padStart(6, '0')
    }
    const entrar = (u, c, x = {}) => llamar(url, 'entrar', { cuerpo: { usuario: u, clave: c, tipo: 'consulta', aparato: 'Prueba', ...x } })
    it('crear, contraseña temporal y permisos', async () => {
      t = (await entrar(usuario, clave)).token
      await expect(pedir('usuario_nuevo', { usuario: 'ana', rol: 'consulta', mi_clave: 'no-es-esta-1' })).rejects.toThrow('no es esa')
      await expect(pedir('usuario_nuevo', { usuario: 'ana', rol: 'jefa' })).rejects.toThrow('Elegí')
      const { clave: temporal } = await pedir('usuario_nuevo', { usuario: 'Ana', rol: 'consulta' })
      await expect(pedir('usuario_nuevo', { usuario: 'ana', rol: 'vende' })).rejects.toThrow('ya existe')
      await expect(entrar('ana', temporal)).rejects.toMatchObject({ tipo: 'nueva' })
      await expect(entrar('ana', temporal, { nueva: temporal })).rejects.toThrow('distinta')
      await expect(entrar('ana', temporal, { nueva: 'ana-ana-ana-9' })).rejects.toThrow('fácil')
      ana = (await entrar('ana', temporal, { nueva: 'limonada-fria-7' })).token
      await expect(entrar('ana', temporal)).rejects.toThrow('incorrectos')
      await expect(entrar('ana', 'limonada-fria-7', { tipo: 'vende' })).rejects.toThrow('solo para consultar')
      for (const [a, c] of [['usuario_nuevo', { usuario: 'x-x-x', rol: 'admin' }], ['usuario_cambiar', { que: 'rol', rol: 'admin' }], ['aparato_cerrar', { id: 'x' }]]) {
        await expect(pedir(a, { mi_clave: 'limonada-fria-7', ...c }, ana)).rejects.toThrow('Solo un administrador')
      }
      await expect(llamar(url, 'enviar', { token: ana, cuerpo: {} })).rejects.toThrow('solo puede consultar')
      await expect(llamar(url, 'historial_guardar', { token: ana, cuerpo: { registros: [] } })).rejects.toThrow('solo puede consultar')
      await expect(llamar(url, 'foto', { token: ana, blob: new Blob(['x']), params: { ruta: `fotos/${nuevoId()}.webp` } })).rejects.toThrow('solo puede consultar')
      for (const a of ['ofertas', 'administrar']) await expect(llamar(url, a, { token: ana })).rejects.toThrow('Solo un administrador')
      await expect(llamar(url, 'oferta_sacar', { token: ana, cuerpo: { id: 'x' } })).rejects.toThrow('Solo un administrador')
      await expect(llamar(url, 'administrar', { token: ana })).rejects.toThrow('Solo un administrador')
      expect((await llamar(url, 'novedades', { token: ana })).cursor).toBeGreaterThan(0)
    })
    it('siempre queda un administrador, y sacar a alguien lo deja afuera en el momento', async () => {
      const d = await llamar(url, 'administrar', { token: t })
      expect(JSON.stringify(d)).not.toMatch(/\$2y\$|huella/)
      const { id } = d.usuarios.find((u) => u.usuario === 'ana')
      await expect(pedir('usuario_cambiar', { que: 'rol', id: d.yo, rol: 'consulta' })).rejects.toThrow('por lo menos un administrador')
      await expect(pedir('usuario_cambiar', { que: 'sacar', id: d.yo })).rejects.toThrow('propio usuario')
      await pedir('usuario_cambiar', { que: 'sacar', id })
      await expect(llamar(url, 'novedades', { token: ana })).rejects.toThrow('volver a entrar')
      await expect(entrar('ana', 'limonada-fria-7')).rejects.toThrow('incorrectos')
      await pedir('usuario_cambiar', { que: 'volver', id })
      await pedir('usuario_cambiar', { que: 'rol', id, rol: 'vende' })
      const v = await entrar('ana', 'limonada-fria-7', { tipo: 'vende', reemplazar: true })
      await pedir('usuario_cambiar', { que: 'rol', id, rol: 'consulta' })
      await expect(llamar(url, 'enviar', { token: v.token, cuerpo: {} })).rejects.toThrow('volver a entrar')
      const x = await entrar('ana', 'limonada-fria-7')
      const fila = (await llamar(url, 'administrar', { token: t })).aparatos.find((a) => a.usuario === 'ana')
      await pedir('aparato_cerrar', { id: fila.id })
      await expect(llamar(url, 'novedades', { token: x.token })).rejects.toThrow('volver a entrar')
    })
    it('código de 6 números: se pide, no se repite, y un administrador lo puede sacar', async () => {
      const c = 'limonada-fria-7'
      ana = (await entrar('ana', c)).token
      const { secreto } = await pedir('doble_empezar', { mi_clave: c }, ana)
      await expect(pedir('doble_confirmar', { mi_clave: c, secreto, codigo: '000000' }, ana)).rejects.toThrow('no es')
      await pedir('doble_confirmar', { mi_clave: c, secreto, codigo: totp(secreto, -1) }, ana)
      await expect(entrar('ana', c)).rejects.toMatchObject({ tipo: 'codigo', estado: 409 })
      await expect(entrar('ana', c, { codigo: '123' })).rejects.toMatchObject({ estado: 401 })
      const codigo = totp(secreto, 1)
      await entrar('ana', c, { codigo })
      await expect(entrar('ana', c, { codigo })).rejects.toThrow('ya se usó')
      const { id } = (await llamar(url, 'administrar', { token: t })).usuarios.find((u) => u.usuario === 'ana')
      await pedir('usuario_cambiar', { que: 'doble', id })
      await entrar('ana', c)
    })
    it('una tablet con código puede reemplazar a otra con el mismo código', async () => {
      const { id } = (await llamar(url, 'administrar', { token: t })).usuarios.find((u) => u.usuario === 'ana')
      await pedir('usuario_cambiar', { que: 'rol', id, rol: 'vende' })
      const c = 'limonada-fria-7'
      await entrar('ana', c, { tipo: 'vende', reemplazar: true })
      ana = (await entrar('ana', c)).token
      const { secreto } = await pedir('doble_empezar', { mi_clave: c }, ana)
      await pedir('doble_confirmar', { mi_clave: c, secreto, codigo: totp(secreto, -1) }, ana)
      const codigo = totp(secreto, 1)
      await expect(entrar('ana', c, { tipo: 'vende', codigo })).rejects.toMatchObject({ tipo: 'otro_aparato' })
      await entrar('ana', c, { tipo: 'vende', codigo, reemplazar: true })
      await tablet.entrar({ reemplazar: true })
      await web.entrar()
    })
  })
  it('cambiar la contraseña cierra los demás aparatos', async () => {
    await expect(llamar(url, 'clave', { token: await token(tablet), cuerpo: { actual: clave, nueva: 'corta' } })).rejects.toThrow('10 caracteres')
    await llamar(url, 'clave', { token: await token(tablet), cuerpo: { actual: clave, nueva: clave } })
    await expect(web.sinc.sincronizar({ soloTraer: true })).rejects.toThrow('volver a entrar')
    await tablet.sinc.sincronizar()
    await tablet.sinc.salir()
    await expect(tablet.sinc.sincronizar()).rejects.toThrow('usuario')
  })
  it('frena a quien prueba contraseñas', async () => {
    const x = await aparato('consulta')
    let ultimo
    for (let i = 0; i < 9; i++) ultimo = await x.entrar({ clave: `mal-mal-mal-${i}` }).catch((e) => e.message)
    expect(ultimo).toContain('Demasiados intentos')
  }, 30000)
})
