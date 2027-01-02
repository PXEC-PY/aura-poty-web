// Cómo se elige el tono, color, sabor, aroma o modelo de un producto.
const UNO = { Color: 'un color', Sabor: 'un sabor', Tono: 'un tono', Aroma: 'un aroma', Modelo: 'un modelo' }
const VARIOS = { Color: 'colores', Sabor: 'sabores', Tono: 'tonos', Aroma: 'aromas', Modelo: 'modelos' }

/** Solo lo que se puede comprar. La foto de todos juntos nunca es una opción. */
export function opcionesDe(p) {
  const variantes = p.variants || []
  if (!variantes.length) return []
  return [
    ...(p.main_option ? [{ id: p.main_option, color_name: p.main_option, image_url: p.image_url }] : []),
    ...variantes,
  ].map(v => ({ ...v, foto: v.image_url && (v.color_name === p.main_option || v.image_url !== p.image_url) ? v.image_url : null })) // Sin foto propia se muestra el color.
}
export const hayQueElegir = (p) => opcionesDe(p).length > 1
/** La portada muestra todas las opciones juntas. */
export const esGrupal = (p) => hayQueElegir(p) && !p.main_option
export const unaOpcion = (p) => UNO[p.option_type] || UNO.Color
export const opcionesEnPalabras = (p) => `${opcionesDe(p).length} ${VARIOS[p.option_type] || VARIOS.Color}`

/** Qué se lleva por ese precio, según el nombre: "1 unidad", "1 paquete con 36"... */
export function queIncluye(p) {
  const n = (p.name || '').toLowerCase()
  const conjunto = n.match(/\b(pack|set|kit)\b/)
  if (conjunto) return `1 ${conjunto[1]}`
  if (/\(1 par\)/.test(n)) return '1 par'
  const cuantos = n.match(/\bx ?(\d+)\b/)
  if (cuantos) return `1 paquete con ${cuantos[1]}`
  return /^(parches|toallitas|discos|hisopos|esponjas|pañuelos)\b/.test(n) ? '1 paquete' : '1 unidad'
}
