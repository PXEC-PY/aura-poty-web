import { expect, test } from 'vitest'
import { precioSugerido, sugerencias } from '../src/datos/relampago.js'

const hoy = new Date('2027-01-10T12:00:00Z')
const p = (id, x = {}) => ({ id, activo: true, stock: 10, precio: 20000, costo: 10000, categoria: 'Maquillaje', creado_en: '2026-06-01T00:00:00Z', ultima_venta: null, ...x })

test('nunca sugiere perder ni ganar menos del 10 %, y sin costo no sugiere', () => {
  expect(precioSugerido({ precio: 50000, costo: 20000 })).toEqual({ precio: 40000 })
  expect(precioSugerido({ precio: 20000, costo: 10000 })).toEqual({ precio: 15000 })
  expect(precioSugerido({ precio: 20000, costo: 15000 })).toEqual({ precio: 16500 })
  expect(precioSugerido({ precio: 4999, costo: 2000 })).toEqual({ precio: 4000 })
  expect(precioSugerido({ precio: 20000, costo: 19000 })).toEqual({ falta: 'margen-chico' })
  expect(precioSugerido({ precio: 20000, costo: 0 })).toEqual({ falta: 'sin-costo' })
  for (let costo = 500; costo < 60000; costo += 700) for (let precio = 1000; precio < 60000; precio += 900) {
    const s = precioSugerido({ precio, costo }).precio
    if (s) { expect(s).toBeGreaterThanOrEqual(costo * 1.1 - 1e-6); expect(s).toBeLessThan(precio) }
  }
})
test('primero lo más quieto y con más stock, sin lo que ya está en oferta, rechazado o recién vendido', () => {
  const lista = [
    p('poco', { stock: 1 }), p('vendido', { ultima_venta: '2027-01-08T00:00:00Z' }), p('quieto', { stock: 12 }), p('menos', { stock: 3 }),
    p('enOferta'), p('no'), p('apagado', { activo: false }), p('sinCosto', { costo: 0, stock: 2, categoria: 'Perfumes' }),
  ]
  const ofertas = [{ producto_id: 'enOferta', precio: 15000, termina_en: '2027-01-12T00:00:00.000Z' }]
  expect(sugerencias(lista, ofertas, { no: '2027-01-20T00:00:00.000Z' }, hoy).map((x) => x.id)).toEqual(['quieto', 'menos', 'sinCosto'])
  expect(sugerencias(Array.from({ length: 9 }, (_, i) => p(`y${i}`, { categoria: 'Yerbero' })), [], {}, hoy)).toHaveLength(3)
})
