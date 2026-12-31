// Qué se destaca en la portada: solo maquillaje y cuidado de la piel, con stock y con foto. Lo agotado sale solo.
const ZONAS_POR_NOMBRE = [
  ['labios', /glo+s|\blip\b|labial|balsamo|jelly/],
  ['ojos', /sombra|rimel|mascara de pesta|pestan|delineador/],
  ['rostro', /rubor|blush|polvo|\bbase\b|primer|iluminador|corrector|esponja/],
  ['piel', /crema|facial|protector|jabon|mascar+il+a|exfoliante|serum|locion/],
]
export const ZONAS = {
  labios: { nombre: 'Labios', desc: 'Gloss, bálsamos y labiales', recorte: 'balsamos' },
  ojos: { nombre: 'Ojos', desc: 'Sombras, rímel y pestañas', recorte: 'paleta-sombras' },
  rostro: { nombre: 'Rostro', desc: 'Rubor, polvo, primer e iluminador', recorte: 'blush' },
  piel: { nombre: 'Piel', desc: 'Cremas, protector solar y exfoliantes', recorte: 'crema-disaar' },
}
const DE_BELLEZA = ['Maquillaje', 'Skincare', 'Cuidado personal']

export const sinTildes = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export function zonaDe(p) {
  const nombre = sinTildes(p.name)
  if (!DE_BELLEZA.includes(p.category) || /toallita|cabello|bincha|vincha/.test(nombre)) return null
  return ZONAS_POR_NOMBRE.find(([, r]) => r.test(nombre))?.[0] ?? null
}

// Fotos recortadas a mano, sin fondo: producto, comienzo del nombre de su foto, archivo y color de la luz.
// Si le cambian la foto al producto, el recorte deja de usarse y se muestra la foto nueva.
const RECORTES = [
  ['7d9fac1d', '2619f9db', 'crema-disaar', '#ff7d92'],
  ['70fb0fc9', 'a697b875', 'blush', '#ff8f7a'],
  ['5303f0e7', '94c1096e', 'primer-facial', '#ff9dbb'],
  ['146d9e0b', 'b6f2fa36', 'gloss-rhode', '#ff4d6d'],
  ['1a094920', 'dc18b3ae', 'protector-solar', '#ffab4a'],
  ['1631f498', '1b3a6d00', 'paleta-rubor', '#ffab8a'],
  ['eabee244', 'b7126d4f', 'balsamos', '#f0468c'],
  ['d493e41a', '3d82d6b2', 'primer-barra', '#ff9dbb'],
  ['9770868a', '6b561803', 'paleta-sombras', '#d62f8c'],
  ['4c4769d3', '13f226e2', 'polvo-compacto', '#ffb08a'],
  ['9e4a6700', 'e4f5af55', 'gloss-dhermosa', '#ff7d7d'],
  ['c11a3703', '57f3e406', 'crema-ponds', '#ff86ad'],
  ['6114a648', 'd803f68f', 'yara-rosa', '#e8307f'],
  ['7947a153', '71ef9cfd', 'yara-amarillo', '#ffab2e'],
]

export function recorteDe(p) {
  const r = p && RECORTES.find(([id, foto]) => p.id.startsWith(id) && p.image_url?.includes(foto))
  return r ? { src: `/recortes/${r[2]}.webp`, luz: r[3] } : null
}

/** Hasta `cuantas` imágenes de productos en stock, primero las recortadas. */
export function imagenes(productos, cuantas = 1, preferida) {
  const puntos = (p) => { const r = recorteDe(p); return !r ? 0 : r.src.includes(`/${preferida}.`) ? 2 : 1 }
  return productos.filter(vendible).sort((a, b) => puntos(b) - puntos(a)).slice(0, cuantas).map((p) => ({ id: p.id, src: recorteDe(p)?.src || p.image_url, recorte: !!recorteDe(p) }))
}

const vendible = (p) => p.stock > 0 && p.image_url && !/arqueador|esponja|brocha|pincel/.test(sinTildes(p.name)) // Los accesorios no se destacan.
export function destacados(productos, cuantos = 6) {
  const orden = (p) => RECORTES.findIndex(([id]) => p.id.startsWith(id))
  const belleza = productos.filter((p) => vendible(p) && zonaDe(p))
  const recortados = belleza.filter(recorteDe).sort((a, b) => orden(a) - orden(b))
  return [...recortados, ...belleza.filter((p) => !recorteDe(p))].slice(0, cuantos)
}
/** Para la grilla de la portada: variado, sin repetir lo que ya se ve arriba. */
export function paraGrilla(productos, cuantos = 8) {
  const arriba = new Set(destacados(productos).map((p) => p.id))
  const grupos = Object.keys(ZONAS).map((z) => productos.filter((p) => vendible(p) && zonaDe(p) === z && !arriba.has(p.id)))
  const lista = []
  for (let i = 0; lista.length < cuantos && grupos.some((g) => g[i]); i++) for (const g of grupos) if (g[i]) lista.push(g[i])
  return lista.slice(0, cuantos)
}
