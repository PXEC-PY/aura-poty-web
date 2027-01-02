import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { buscar } from '../src/buscar.js'

const P = [
  ['Sérum facial Bioaqua ácido hialurónico 30 ml', 'Bioaqua', 'Skincare', 'Después va la crema.'], ['Protector solar Disaar SPF 50', 'Disaar', 'Skincare'], ['Crema facial Nivea', 'Nivea', 'Skincare'],
  ['Mascarilla en barra Sadoer té verde', 'Sadoer', 'Skincare'], ['Rubor compacto', 'Ruby Rose', 'Maquillaje'], ['Espuma de limpieza aloe', "D'Hermosa", 'Skincare'], ['Crema para manos Sadoer coco', 'Sadoer', 'Cuidado personal'],
].map(([nombre, marca, categoria, descripcion = '']) => ({ nombre, marca, categoria, descripcion, colores: [], genero: 'unisex' }))
P[4].colores = [{ nombre: 'Durazno', imagen: 'x.webp' }]
const van = (q) => buscar(P, q).map((p) => p.nombre.split(' ')[0])

test('sin tildes, en otro orden, en plural y a medio escribir', () => {
  for (const q of ['serum', 'SÉRUM', 'bioaqua serum', 'serums', 'hialu', 'serum de bioaqua']) expect(van(q)[0], q).toBe('Sérum')
  expect(van('manos crema')).toEqual(['Crema'])
  expect(van('spf50')).toEqual(['Protector'])
})
test('con errores de tipeo y con otros nombres', () => {
  for (const [q, p] of [['nibea', 'Crema'], ['bioacua', 'Sérum'], ['disar', 'Protector'], ['bloqueador', 'Protector'], ['bloquedor', 'Protector'], ['blush', 'Rubor'], ['dhermosa', 'Espuma'], ['rubyrose', 'Rubor'], ['rubor durazno', 'Rubor']]) expect(van(q)[0], q).toBe(p)
})
test('primero el nombre, después la descripción; nada inventado', () => {
  expect(van('crema')).toEqual(['Crema', 'Crema', 'Sérum'])
  expect(van('asad')).toEqual([])
  expect(van('zapatillas nike')).toEqual([])
  expect(buscar(P, 'rubor').aproximada).toBeUndefined()
})
test('si nada coincide con todo, lo más parecido y avisando', () => {
  const r = buscar(P, 'rubor maybelline')
  expect(r[0].nombre).toBe('Rubor compacto'); expect(r.aproximada).toBe(true)
})
test('no cambia la lista original y vacío devuelve todo', () => { const antes = [...P]; buscar(P, 'crema'); expect(P).toEqual(antes); expect(buscar(P, ' ')).toEqual(P) })
test('la web y la app buscan igual', () => expect(readFileSync('../web/src/lib/buscar.js', 'utf8')).toBe(readFileSync('src/buscar.js', 'utf8')))
