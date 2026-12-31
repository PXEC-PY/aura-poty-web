// Un producto puede venir en varios colores, sabores, tonos o aromas. Todos comparten precio y stock.
// Se guardan en "colores": [{ id, nombre, tipo, imagen, hex }]. La foto del producto es la de portada.
export const TIPOS = ['Color', 'Sabor', 'Tono', 'Aroma', 'Modelo']
export const PLURAL = { Color: 'colores', Sabor: 'sabores', Tono: 'tonos', Aroma: 'aromas', Modelo: 'modelos' }

const HEX = {
  rojo: '#c30404', rosado: '#f29bb0', rosa: '#f5b5c5', fucsia: '#e0218a', celeste: '#7cc7e8', azul: '#1f4e9e', verde: '#2e8b45', turquesa: '#31c9ab', amarillo: '#f5c518', naranja: '#e8731a',
  lila: '#b39ddb', violeta: '#6a3fa0', morado: '#6a3fa0', negro: '#111111', blanco: '#f7f7f7', gris: '#8f8f8f', marron: '#6b4226', nude: '#d9b38c', beige: '#e3cfae', dorado: '#c9a045', plateado: '#c0c0c0', bordo: '#6d1026',
}
const simple = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
/** El color de un nombre conocido ("Rojo cereza" es rojo), o null. */
export const hexDe = (nombre) => HEX[simple(nombre).split(/\s+/).find((x) => HEX[x])] || null

export const tipoDe = (p) => p.colores.find((c) => c.tipo)?.tipo || 'Color'

/** Lo que falta para guardar las opciones, en palabras, o null si están bien. */
export function problema(colores) {
  const nombres = colores.map((c) => simple(c.nombre || ''))
  if (nombres.includes('')) return 'Hay una opción sin nombre. Escribilo o quitala.'
  const repetido = nombres.findIndex((n, i) => nombres.indexOf(n) !== i)
  return repetido < 0 ? null : `"${colores[repetido].nombre.trim()}" está dos veces. Cambiale el nombre a una.`
}

/** Las tarjetas del catálogo: una por cada color, sabor o tono con foto, siempre. */
export function tarjetasDe(p) {
  const una = (imagen, opcion, sinFoto = [], i = 0) => ({ clave: `${p.id}-${i}`, p: { ...p, imagen }, nombre, opcion, sinFoto })
  const conFoto = p.colores.filter((c) => c.imagen)
  const sinFoto = p.colores.filter((c) => !c.imagen).map((c) => c.nombre)
  let nombre = p.nombre
  if (!conFoto.length) return [una(p.imagen, null, sinFoto)]
  const lista = conFoto.map((c) => [c.imagen, c.nombre])
  // En la web vieja la primera opción quedaba en el nombre ("Crema Corporal - rojo") y no en la lista.
  const viejo = p.nombre.match(/^(.+?) - ([^-]+)$/)
  if (viejo && !p.colores.some((c) => c.imagen === p.imagen)) {
    nombre = viejo[1]
    if (p.imagen) lista.unshift([p.imagen, viejo[2]])
  }
  return [...lista.map(([imagen, opcion], i) => una(imagen, opcion, [], i)), ...(sinFoto.length ? [una(p.imagen, null, sinFoto, 'resto')] : [])]
}
