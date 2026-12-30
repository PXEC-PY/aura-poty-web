import { useEffect, useState } from 'react'
import { guardarFoto, leerFoto } from './disco.js'
import { nuevoId } from './nucleo.js'

const LADO = 1000
const urls = new Map()

// Achica la foto a 1000 px y la pasa a WebP. Devuelve la ruta que se guarda en la base.
export async function prepararFoto(archivo) {
  const img = await createImageBitmap(archivo, { imageOrientation: 'from-image' }).catch(() => { throw new Error('No se pudo leer esa foto') })
  const escala = Math.min(1, LADO / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * escala)
  c.height = Math.round(img.height * escala)
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/webp', 0.82))
  if (blob?.type !== 'image/webp') throw new Error('Este navegador no puede crear fotos WebP. Usá Chrome o Edge.')
  const ruta = `fotos/${nuevoId()}.webp`
  await guardarFoto(ruta, blob)
  return ruta
}

export function useFoto(ruta) {
  const directa = !ruta || ruta.startsWith('demo/') ? (ruta ? `/${ruta}` : null) : urls.get(ruta) ?? null
  const [, avisar] = useState(0)
  useEffect(() => {
    if (!ruta || ruta.startsWith('demo/') || urls.has(ruta)) return
    let vivo = true
    leerFoto(ruta).then((blob) => {
      if (!blob) return
      if (!urls.has(ruta)) urls.set(ruta, URL.createObjectURL(blob))
      if (vivo) avisar((x) => x + 1)
    }).catch(() => {})
    return () => { vivo = false }
  }, [ruta])
  return directa
}
