// El buscador de productos. Este archivo está igual en la app (sistema/src) y en la web (web/src/lib): si se toca uno, copiarlo al otro.
// No usa internet. Encuentra sin tildes, en cualquier orden, a medio escribir, con errores de tipeo y con otros nombres ("bloqueador").

const limpiar = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/['’´`]/g, '').replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2').replace(/[^a-z0-9]+/g, ' ').trim()
const SOBRAN = new Set('de del la las el los para con y e en un una unos unas que por al a o'.split(' '))
const partir = (t) => limpiar(t).split(' ').filter(Boolean)
const singular = (x) => (x.length > 5 && /[lrndz]es$/.test(x) ? x.slice(0, -2) : x.length > 3 && x.endsWith('s') ? x.slice(0, -1) : x)

// Distintas formas de pedir lo mismo. Frases primero, después palabras sueltas.
const FRASES = [['crema solar', 'protector solar'], ['lip balm', 'balsamo'], ['manteca cacao', 'balsamo'], ['manteca de cacao', 'balsamo'], ['brillo labial', 'gloss'], ['brillo de labios', 'gloss'],
  ['lip gloss', 'gloss'], ['mascara de pestanas', 'rimel'], ['tapa ojeras', 'corrector'], ['eye liner', 'delineador'], ['body splash', 'perfume'], ['leche corporal', 'crema corporal']]
const IGUALES = ['rubor blush colorete', 'gloss lipgloss', 'labial lipstick pintalabios', 'bloqueador protector sunblock sunscreen fps spf', 'serum suero', 'perfume colonia fragancia',
  'rimel mascara', 'mascara mascarilla mask', 'vincha bincha diadema', 'palta aguacate avocado', 'frutilla fresa', 'durazno melocoton peach', 'sakura cerezo', 'acne granito espinilla grano', 'parche patch sticker',
  'balsamo humectante', 'iluminador highlighter', 'corrector concealer', 'base foundation', 'primer prebase', 'quitaesmalte acetona removedor', 'exfoliante scrub', 'arroz rice', 'caracol snail', 'colageno collagen',
  'hialuronico hyaluronic', 'niacinamida nicotinamida', 'jabon soap', 'toallita wipe', 'cabello pelo capilar', 'neceser portacosmetico cartuchera', 'yerbero yerbera', 'basurero basurera tacho', 'sombra eyeshadow',
  'karite shea', 'limpieza limpiador', 'cara facial rostro', 'cuerpo corporal', 'labio labial', 'hidratante humectante', 'oleo aceite', 'panuelo servilleta'].map((g) => g.split(' '))
const SEXO = { masculino: 'masculino hombre varon', femenino: 'femenino mujer dama' }

const otros = (x) => [...new Set(IGUALES.filter((g) => g.some((y) => y === x || (x.length > 4 && y.startsWith(x)))).flat())].filter((y) => !y.startsWith(x))
// Como suena: "nibea", "bioacua" o "niasinamida" se escriben distinto pero suenan igual.
const sonido = (x) => x.replace(/qu|q|k|c(?=[aourtl]|$)/g, 'k').replace(/c|z/g, 's').replace(/v|w/g, 'b').replace(/ll/g, 'y').replace(/ph/g, 'f').replace(/h/g, '').replace(/(.)\1+/g, '$1')

/** Errores de tipeo entre lo escrito y el comienzo de una palabra. */
function errores(a, b) {
  let antes = [], fila = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i]
    for (let j = 1; j <= b.length; j++) {
      nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (a[i - 1] !== b[j - 1]))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) nueva[j] = Math.min(nueva[j], antes[j - 2] + 1)
    }
    antes = fila; fila = nueva
  }
  return Math.min(...fila.slice(Math.max(0, a.length - 1)))
}
const suenaA = (x, w, max = 2) => {
  if (x.length < 4 || /\d/.test(x)) return false
  const a = sonido(x), b = sonido(w)
  return a.length > 2 && a[0] === b[0] && b.length >= a.length - 1 && errores(a, b) <= Math.min(max, a.length < 5 ? 0 : a.length < 8 ? 1 : 2)
}

// Las palabras de cada producto se preparan una sola vez, así la lista responde en cada letra.
const listos = new WeakMap()
function preparar(p) {
  let d = listos.get(p)
  if (!d) {
    const texto = p.description ?? p.descripcion ?? ''
    const opciones = [...(p.variants || []), ...(p.colores || [])].map((v) => v.color_name ?? v.nombre ?? '').join(' ')
    d = {
      nombre: partir(p.name ?? p.nombre), marca: partir(p.brand ?? p.marca), 
      resto: partir(`${p.category ?? p.categoria ?? ''} ${opciones} ${SEXO[p.gender ?? p.genero] ?? ''}`), inicio: partir(texto.split('\n\n')[0]), todo: partir(texto),
    }
    // "missvanessa" o "sunblock" todo junto: desde cada palabra hasta el final.
    d.pegado = [d.nombre, d.marca].flatMap((l) => l.map((_, i) => l.slice(i).join('')))
    listos.set(p, d)
  }
  return d
}

const empieza = (lista, x) => lista.some((w) => w.startsWith(x))
/** Cuánto coincide una palabra con un producto. 0 = nada. */
function puntos(d, { x, parecidas, mal = [] }, tolera = null) {
  const i = d.nombre.findIndex((w) => w.startsWith(x))
  if (i >= 0) return 80 + (singular(d.nombre[i]) === x ? 15 : 0) + (i === 0 ? 10 : 0)
  if (empieza(d.marca, x)) return 85
  const s = d.nombre.findIndex((w) => parecidas.some((y) => w.startsWith(y)))
  if (s >= 0) return 60 + (s === 0 ? 10 : 0)
  if (empieza(d.resto, x)) return 50
  if (x.length > 3 && (empieza(d.pegado, x) || d.nombre.some((w) => w.includes(x)))) return 45
  if (tolera !== null) {
    if (d.nombre.some((w) => suenaA(x, w, tolera)) || d.marca.some((w) => suenaA(x, w, tolera)) || (x.length > 5 && d.pegado.some((w) => suenaA(x, w, tolera)))) return 40
    if (d.nombre.some((w) => mal.some((y) => w.startsWith(y)))) return 35
  }
  return empieza(d.inicio, x) ? 10 : 0
}

/**
 * Los productos que coinciden con todo lo escrito, primero los que mejor coinciden.
 * Si ninguno coincide con todo, los más parecidos, y la lista lleva `aproximada: true` para poder avisarlo.
 */
export function buscar(productos, texto) {
  let t = ` ${limpiar(texto)} `
  for (const [de, a] of FRASES) t = t.replace(` ${de} `, ` ${a} `)
  const escritas = t.trim().split(' ').filter(Boolean)
  const utiles = escritas.filter((x) => !SOBRAN.has(x))
  const palabras = [...new Set((utiles.length ? utiles : escritas).map(singular))].map((x) => ({ x, parecidas: x.length > 2 ? otros(x) : [] }))
  if (!palabras.length) return [...productos]

  const datos = productos.map(preparar)
  // Los errores de tipeo solo se perdonan si la palabra no está en ningún nombre. Si está en alguna descripción, tiene que sonar igual.
  const notas = palabras.map((q) => {
    const n = datos.map((d) => puntos(d, q))
    if (n.some((v) => v > 10)) return n
    const tolera = n.some(Boolean) ? 0 : 2
    const mal = IGUALES.filter((g) => g.some((y) => suenaA(q.x, y, tolera) || (tolera && q.x.length > 4 && Math.abs(q.x.length - y.length) < 2 && errores(q.x, y) < 2))).flat() // "bloquedor" también es protector
    return datos.map((d) => puntos(d, { ...q, mal }, tolera))
  })
  const ordenar = (sirve, nota) => productos.map((p, i) => [p, i]).filter(([, i]) => sirve(i)).sort((a, b) => nota(b[1]) - nota(a[1]) || a[1] - b[1]).map(([p]) => p)
  const suma = (i) => notas.reduce((s, n) => s + n[i], 0)

  const exactos = ordenar((i) => notas.every((n) => n[i]), suma)
  if (exactos.length) return exactos
  // Nada con todo: se mira la descripción entera y, si tampoco, lo que coincide con más palabras (pesan más las menos comunes).
  const enTexto = ordenar((i) => palabras.every(({ x }, k) => notas[k][i] || empieza(datos[i].todo, x)), suma)
  if (enTexto.length) return enTexto
  const peso = notas.map((n) => 1 / (1 + Math.log(1 + n.filter((v) => v > 10).length)))
  const cerca = (i) => notas.reduce((s, n, k) => s + (n[i] > 10 ? 100 + n[i] * peso[k] : 0), 0)
  const lista = ordenar((i) => cerca(i) > 0, cerca).slice(0, 24)
  lista.aproximada = true
  return lista
}
