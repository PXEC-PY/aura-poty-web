import { beforeEach, describe, expect, it } from 'vitest'
import initSqlJs from 'sql.js'
import { crearConexion } from '../src/datos/sqlite.js'
import { avisos, crearNucleo, distanciaKm, nuevoId, prepararBase } from '../src/datos/nucleo.js'

const SQL = await initSqlJs()
let db, n, disco, fallar

const prod = (x = {}) => ({ nombre: 'Perfume', precio: 100000, costo: 60000, categoria: 'Perfumes', genero: 'unisex', stock_minimo: 2, ...x })
const vender = (productoId, cantidad, precio, extra = {}) =>
  n.registrarVenta({ id: nuevoId(), items: [{ productoId, cantidad, precio }], efectivo: cantidad * precio, transferencia: 0, ...extra })
const stock = async (id) => (await n.productos()).find((p) => p.id === id).stock
const SIEMPRE = { desde: '2000', hasta: '3000', fechaDesde: '2000-01-01', fechaHasta: '3000-01-01' }

beforeEach(async () => {
  disco = null; fallar = false
  db = crearConexion(SQL, null, async (b) => { if (fallar) throw new Error('lleno'); disco = b })
  await prepararBase(db, 'aura', 'Aura Poty')
  n = crearNucleo(db, 'aura')
})

import { idaPorCalleKm } from '../src/datos/nucleo.js'
import { unirPdf } from '../src/piezas/pdf.js'

it('ida por calle: 30 % más que en línea recta', () => {
  expect(idaPorCalleKm({ lat: -25.3, lng: -57.6 }, { lat: -25.3, lng: null })).toBe(null)
  expect(idaPorCalleKm({ lat: -25.3, lng: -57.6 }, { lat: -25.2, lng: -57.6 })).toBeCloseTo(14.45, 1)
})
it('el PDF tiene una página por hoja y su índice apunta bien', async () => {
  const t = await unirPdf([1, 2].map(() => ({ ancho: 1, alto: 1, bytes: new Uint8Array([255, 216]) }))).text()
  expect(t).toContain('/Count 2')
})

describe('stock', () => {
  it('sigue el ejemplo de la propuesta: 10, vende 3, anula 1, llegan 5 = 13', async () => {
    const id = await n.guardarProducto(prod(), { stockInicial: 10 })
    await vender(id, 2, 100000)
    const v = await vender(id, 1, 100000)
    expect(await stock(id)).toBe(7)
    await n.anularVenta(v)
    expect(await stock(id)).toBe(8)
    await n.cargarMercaderia(id, 5)
    expect(await stock(id)).toBe(13)
    const h = await n.historial(id)
    expect(h.map((m) => m.cantidad)).toEqual([5, 1, -1, -2, 10])
    expect(h.map((m) => m.queda)).toEqual([13, 8, 7, 8, 10])
  })
  it('anular dos veces devuelve una sola vez', async () => {
    const id = await n.guardarProducto(prod(), { stockInicial: 5 })
    const v = await vender(id, 2, 100000)
    await Promise.all([n.anularVenta(v), n.anularVenta(v)])
    expect(await stock(id)).toBe(5)
  })
  it('el ajuste guarda la diferencia, con o sin motivo', async () => {
    const id = await n.guardarProducto(prod(), { stockInicial: 5 })
    expect(await n.ajustarStock(id, 5)).toBe(0)
    expect(await n.ajustarStock(id, 3, 'rotura')).toBe(-2)
    expect(await stock(id)).toBe(3)
    const [p] = await n.productos()
    await n.guardarProducto(p) // Editar otra cosa no toca el stock.
    expect((await n.historial(id)).length).toBe(2)
    await n.guardarProducto(p, { stock: 8 })
    expect(await stock(id)).toBe(8)
    await expect(n.guardarProducto({ ...p, nombre: 'Otro' }, { stock: -1 })).rejects.toThrow('Stock actual')
  })
  it('no deja vender lo que no hay', async () => {
    const id = await n.guardarProducto(prod())
    await expect(vender(id, 1, 100000)).rejects.toThrow('no tiene stock')
    await n.ajustarStock(id, 3)
    await expect(n.registrarVenta({ id: nuevoId(), items: [{ productoId: id, cantidad: 2, precio: 1 }, { productoId: id, cantidad: 2, precio: 1 }], efectivo: 4, transferencia: 0 })).rejects.toThrow('hay 3')
    expect(await stock(id)).toBe(3)
    await vender(id, 3, 100000)
    expect(await stock(id)).toBe(0)
  })
})

describe('ventas', () => {
  it('la venta a medio armar se borra junto con la venta guardada, y si falla queda', async () => {
    const id = await n.guardarProducto(prod(), { stockInicial: 5 })
    const venta = { id: nuevoId(), items: [{ productoId: id, cantidad: 1, precio: 100000 }], pago: 'efectivo', efectivo: 0 }
    await n.guardarBorrador('feria', venta)
    expect(await n.borradores()).toEqual({ feria: venta })
    const datos = { id: venta.id, lugar: 'feria', items: venta.items, efectivo: 100000, transferencia: 0 }
    fallar = true
    await expect(n.registrarVenta(datos)).rejects.toThrow()
    fallar = false
    expect(await n.borradores()).toEqual({ feria: venta })
    await n.registrarVenta(datos)
    expect(await n.borradores()).toEqual({})
    await n.guardarBorrador('feria', venta)
    await n.guardarBorrador('feria', { ...venta, items: [] })
    expect(await n.borradores()).toEqual({})
  })
  it('otra venta con un id repetido se guarda aparte, no se descarta', async () => {
    const id = await n.guardarProducto(prod(), { stockInicial: 5 })
    const v = nuevoId()
    await vender(id, 1, 100000, { id: v })
    expect(await vender(id, 1, 100000, { id: v })).toBe(v)
    expect(await stock(id)).toBe(4)
    expect(await vender(id, 2, 100000, { id: v })).not.toBe(v)
    expect(await stock(id)).toBe(2)
  })
  it('la misma venta enviada dos veces se guarda una sola', async () => {
    const id = await n.guardarProducto(prod(), { stockInicial: 5 })
    const venta = { id: nuevoId(), items: [{ productoId: id, cantidad: 1, precio: 100000 }], efectivo: 40000, transferencia: 60000 }
    await Promise.all([n.registrarVenta(venta), n.registrarVenta(venta)])
    expect(await stock(id)).toBe(4)
    expect(await n.pendientes()).toBe(1)
  })
  it('rechaza un pago que no suma, y no deja nada a medias', async () => {
    const id = await n.guardarProducto(prod(), { stockInicial: 5 })
    await expect(n.registrarVenta({ id: nuevoId(), items: [{ productoId: id, cantidad: 1, precio: 100000 }], efectivo: 1, transferencia: 1 })).rejects.toThrow('coincide')
    await expect(n.registrarVenta({ id: nuevoId(), items: [{ productoId: id, cantidad: 1, precio: 10 }, { productoId: 'x', cantidad: 1, precio: 10 }], efectivo: 20, transferencia: 0 })).rejects.toThrow('ya no existe')
    expect(await stock(id)).toBe(5)
    expect(await n.pendientes()).toBe(0)
  })
  it('no acepta decimales', async () => {
    await expect(n.guardarProducto(prod({ precio: 10.5 }))).rejects.toThrow('entero')
  })
  it('cambiar el costo después no altera la ganancia vieja', async () => {
    const id = await n.guardarProducto(prod(), { stockInicial: 5 })
    await vender(id, 1, 90000)
    await n.cargarMercaderia(id, 1, 80000)
    expect(await n.resumen(SIEMPRE)).toMatchObject({ ventas: 90000, costo: 60000, ganancia: 30000 })
  })
})

describe('ferias', () => {
  const datos = { nombre: 'Feria', fecha: '2026-12-20', estimados: { combustible: 100000, stand: 200000 } }
  it('ganancia = ventas - costo - gastos, con el estimado hasta cargar lo real', async () => {
    const id = await n.guardarProducto(prod(), { stockInicial: 20 })
    const f = await n.guardarFeria(datos)
    await expect(vender(id, 1, 100000, { feriaId: f })).rejects.toThrow('abierta')
    await n.empezarFeria(f)
    await vender(id, 10, 100000, { feriaId: f })
    const mala = await vender(id, 1, 100000, { feriaId: f })
    await n.anularVenta(mala)
    await vender(id, 1, 100000) // fuera de la feria
    expect((await n.ferias())[0]).toMatchObject({ ventas: 1000000, costo: 600000, unidades: 10, compras: 1, totalGastos: 300000, ganancia: 100000 })
    await n.terminarFeria(f)
    await n.guardarGastosReales(f, { combustible: 120000, comida: 30000, stand: 0, otros: 0 }, 40)
    expect((await n.ferias())[0]).toMatchObject({ totalGastos: 150000, ganancia: 250000, personas: 40, estimados: { stand: 200000 } })
    const [antes] = await n.ferias()
    await n.corregirFeria({ ...antes, nombre: 'Corregida', lugar: 'Plaza', lat: -25.3, lng: -57.5 }, null)
    expect((await n.ferias())[0]).toMatchObject({ nombre: 'Corregida', lat: -25.3, estado: antes.estado, ventas: antes.ventas, gasto: antes.gasto, gastos_confirmados: antes.gastos_confirmados, sincronizado: 0 })
    await n.corregirFeria({ ...antes, nombre: ' ' }, null).then(() => { throw new Error('tenía que fallar') }, (e) => expect(e.message).toContain('nombre'))
    expect(await n.resumen(SIEMPRE)).toMatchObject({ ventas: 1100000, gastos: 150000, ganancia: 290000 })
  })
  it('una sola abierta, y cerrada no se toca', async () => {
    const id = await n.guardarProducto(prod(), { stockInicial: 20 })
    const a = await n.guardarFeria(datos), b = await n.guardarFeria(datos)
    await n.empezarFeria(a)
    await expect(n.empezarFeria(b)).rejects.toThrow('Ya hay')
    const v = await vender(id, 1, 100000, { feriaId: a })
    await n.terminarFeria(a)
    await expect(n.anularVenta(v)).rejects.toThrow('cerrada')
    await expect(vender(id, 1, 100000, { feriaId: a })).rejects.toThrow('abierta')
  })
})

describe('guardado', () => {
  it('lo guardado se recupera al volver a abrir', async () => {
    const id = await n.guardarProducto(prod(), { stockInicial: 5 })
    await vender(id, 2, 100000)
    n = crearNucleo(crearConexion(SQL, disco), 'aura')
    expect(await stock(id)).toBe(3)
  })
  it('si el disco falla, la venta no queda a medias y se avisa', async () => {
    const id = await n.guardarProducto(prod(), { stockInicial: 5 })
    fallar = true
    await expect(vender(id, 2, 100000)).rejects.toThrow('No se pudo guardar')
    expect(await stock(id)).toBe(5)
    fallar = false
    await vender(id, 1, 100000)
    expect(await stock(id)).toBe(4)
  })
  it('las claves foráneas siguen activas después de guardar', async () => {
    await expect(n.cargarMercaderia('no-existe', 1)).rejects.toThrow('FOREIGN KEY')
  })
})

it('avisos y distancia', () => {
  const hoy = new Date('2026-12-30')
  const p = (x) => ({ activo: true, stock: 5, stock_minimo: 2, creado_en: '2026-12-29', ultima_venta: null, ...x })
  const r = avisos([p({ nombre: 'a', stock: 2 }), p({ nombre: 'b', ultima_venta: '2026-11-26' }), p({ nombre: 'c' })], hoy)
  expect(r.reponer.map((x) => x.nombre)).toEqual(['a'])
  expect(r.quietos.map((x) => [x.nombre, x.dias])).toEqual([['b', 34]])
  expect(distanciaKm({ lat: -25.28, lng: -57.63 }, { lat: -25.27, lng: -57.49 })).toBeCloseTo(14.1, 0)
  expect(distanciaKm({ lat: null }, {})).toBe(null)
})
