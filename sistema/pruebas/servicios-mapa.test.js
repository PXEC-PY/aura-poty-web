import { expect, test } from 'vitest'
import { acomodar, metros } from '../src/servicios-mapa.js'

test('los lugares del buscador salen con nombre, tipo y zona, sin repetidos', () => {
  const x = { place_id: 7, name: 'Superseis', type: 'supermarket', lat: '-25.27', lon: '-57.49', display_name: 'Superseis, Capitán, Luque, Central, Región Oriental, 2060, Paraguay', address: { road: 'Capitán', city: 'Luque' } }
  const r = acomodar([x, { ...x, place_id: 8 }, { place_id: 9, name: '', type: 'raro', lat: '-25', lon: '-57', display_name: 'Ruta 2, Areguá, Central, Paraguay' }])
  expect(r).toHaveLength(2)
  expect(r[0]).toMatchObject({ nombre: 'Superseis', tipo: 'Supermercado', donde: 'Capitán, Luque', ciudad: 'Luque', lat: -25.27, lng: -57.49 })
  expect(r[1]).toMatchObject({ nombre: 'Ruta 2', tipo: '', donde: 'Areguá, Central' })
})
test('metros entre dos puntos', () => { expect(metros({ lat: -25.27, lng: -57.49 }, { lat: -25.271, lng: -57.49 })).toBeCloseTo(110.5, 0) })
