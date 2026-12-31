import { expect, test } from 'vitest'
import { hexDe, problema, tarjetasDe } from '../src/datos/opciones.js'

const ver = (p) => tarjetasDe({ id: 'x', imagen: 'portada', colores: [], ...p }).map((t) => [t.p.imagen, t.nombre, t.opcion, ...t.sinFoto])
test('una foto por color, siempre', () => {
  expect(ver({ nombre: 'Blush' })).toEqual([['portada', 'Blush', null]])
  // La portada es de grupo: no se repite.
  expect(ver({ nombre: 'Vincha', colores: [{ nombre: 'Rojo', imagen: 'r' }, { nombre: 'Rosa', imagen: 's' }] })).toEqual([['r', 'Vincha', 'Rojo'], ['s', 'Vincha', 'Rosa']])
  // Como quedaron en la web vieja: el primer color estaba solo en el nombre.
  expect(ver({ nombre: 'Crema Corporal - rojo', colores: [{ nombre: 'verde', imagen: 'v' }] })).toEqual([['portada', 'Crema Corporal', 'rojo'], ['v', 'Crema Corporal', 'verde']])
  expect(ver({ nombre: 'Gloss', colores: [{ nombre: 'Uva' }, { nombre: 'Coco' }] })).toEqual([['portada', 'Gloss', null, 'Uva', 'Coco']])
  expect(ver({ nombre: 'Gloss', colores: [{ nombre: 'Uva', imagen: 'portada' }, { nombre: 'Coco' }] })).toEqual([['portada', 'Gloss', 'Uva'], ['portada', 'Gloss', null, 'Coco']])
})
test('no deja guardar opciones sin nombre ni repetidas', () => {
  expect(problema([{ nombre: ' ' }])).toMatch('sin nombre')
  expect(problema([{ nombre: 'Marrón' }, { nombre: 'marron ' }])).toMatch('dos veces')
  expect(problema([{ nombre: 'Rojo' }, { nombre: 'Rosa' }])).toBeNull()
  expect(hexDe('Marrón claro')).toBe('#6b4226')
  expect(hexDe('Durazno')).toBeNull()
})
