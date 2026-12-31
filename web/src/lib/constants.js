import textos from './textos.json'

export const TEXTOS = textos
export const CATEGORY_META = textos.categorias
export const CATEGORIES = Object.keys(CATEGORY_META)
export const categoriaDe = (slug) => CATEGORIES.find(c => CATEGORY_META[c].slug === slug)
export const rutaCategoria = (c) => (CATEGORY_META[c] ? `/catalogo/${CATEGORY_META[c].slug}` : '/catalogo')
export const WHATSAPP = 'https://wa.me/595994442400'
export const avisame = (nombre) => `${WHATSAPP}?text=${encodeURIComponent(`Hola Aura Poty, ¿me avisan cuando vuelva a haber ${nombre}?`)}`
