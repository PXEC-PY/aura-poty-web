// Arma un PDF con las hojas que se ven en pantalla. La app de la tablet no tiene cuadro de impresión, y esto anda sin internet.
// Cada hoja se dibuja tal cual está (fondos, bordes, fotos y textos) y va como imagen dentro del PDF.
const ESCALA = 2 // 794 px de ancho por 2: unos 190 puntos por pulgada, nítido al ampliar.
const A4 = [595.28, 841.89]
const transparente = (c) => c === 'transparent' || /, 0\)$/.test(c)

function visible(nodo, hoja, y) {
  for (let e = nodo.parentElement; e && e !== hoja; e = e.parentElement) {
    if (getComputedStyle(e).overflowY === 'visible') continue
    const r = e.getBoundingClientRect()
    if (y < r.top || y > r.bottom) return false
  }
  return true
}

function texto(ctx, nodo, hoja, x0, y0) {
  const e = getComputedStyle(nodo.parentElement)
  ctx.font = `${e.fontWeight} ${e.fontSize} ${e.fontFamily}`
  ctx.fillStyle = e.color
  const subida = ctx.measureText('A').fontBoundingBoxAscent
  const renglones = []
  for (const m of nodo.data.matchAll(/\S+/g)) {
    const r = document.createRange()
    r.setStart(nodo, m.index)
    r.setEnd(nodo, m.index + m[0].length)
    const caja = r.getClientRects()[0]
    if (!caja) continue
    const ultimo = renglones.at(-1)
    if (ultimo && Math.abs(ultimo.top - caja.top) < 2) ultimo.t += ` ${m[0]}`
    else renglones.push({ t: m[0], top: caja.top, left: caja.left, alto: caja.height })
  }
  const seVen = renglones.filter((r) => visible(nodo, hoja, r.top + r.alto / 2))
  seVen.forEach((r, i) => ctx.fillText(r.t + (i === seVen.length - 1 && seVen.length < renglones.length ? '…' : ''), r.left - x0, r.top - y0 + subida))
}

function dibujar(ctx, nodo, hoja, x0, y0) {
  if (nodo.nodeType === Node.TEXT_NODE) return texto(ctx, nodo, hoja, x0, y0)
  if (nodo.nodeType !== Node.ELEMENT_NODE) return
  const e = getComputedStyle(nodo), r = nodo.getBoundingClientRect()
  if (e.display === 'none' || !r.width || !r.height) return
  const x = r.left - x0, y = r.top - y0
  const forma = () => { ctx.beginPath(); ctx.roundRect(x, y, r.width, r.height, Math.min(parseFloat(e.borderTopLeftRadius) || 0, r.width / 2, r.height / 2)) }
  if (!transparente(e.backgroundColor)) { ctx.fillStyle = e.backgroundColor; forma(); ctx.fill() }
  if (nodo.tagName === 'IMG' && nodo.naturalWidth) {
    const f = (e.objectFit === 'contain' ? Math.min : Math.max)(r.width / nodo.naturalWidth, r.height / nodo.naturalHeight)
    const w = nodo.naturalWidth * f, h = nodo.naturalHeight * f
    ctx.save(); forma(); ctx.clip()
    ctx.drawImage(nodo, x + (r.width - w) / 2, y + (r.height - h) / 2, w, h)
    ctx.restore()
  }
  const abajo = parseFloat(e.borderBottomWidth)
  if (parseFloat(e.borderTopWidth)) { ctx.strokeStyle = e.borderTopColor; ctx.lineWidth = parseFloat(e.borderTopWidth); forma(); ctx.stroke() }
  else if (abajo) { ctx.fillStyle = e.borderBottomColor; ctx.fillRect(x, y + r.height - abajo, r.width, abajo) }
  for (const h of nodo.childNodes) dibujar(ctx, h, hoja, x0, y0)
}

/** hojas: elementos de una hoja A4 cada uno. Devuelve el PDF como Blob. */
export async function armarPdf(hojas, alAvanzar = () => {}) {
  await document.fonts.ready
  const paginas = []
  for (const [i, hoja] of hojas.entries()) {
    alAvanzar(i + 1)
    await new Promise((ok) => setTimeout(ok)) // Deja que la pantalla muestre el avance.
    await Promise.all([...hoja.querySelectorAll('img')].map((x) => x.decode().catch(() => {})))
    const r = hoja.getBoundingClientRect()
    const c = document.createElement('canvas')
    c.width = Math.round(r.width * ESCALA)
    c.height = Math.round(r.height * ESCALA)
    const ctx = c.getContext('2d')
    ctx.scale(ESCALA, ESCALA)
    ctx.imageSmoothingQuality = 'high'
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, r.width, r.height)
    for (const h of hoja.childNodes) dibujar(ctx, h, hoja, r.left, r.top)
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85))
    if (!blob) throw new Error('No se pudo armar el PDF. Probá con menos productos.')
    paginas.push({ ancho: c.width, alto: c.height, bytes: new Uint8Array(await blob.arrayBuffer()) })
    c.width = c.height = 0 // Libera la memoria de esta hoja.
  }
  return unirPdf(paginas)
}

export function unirPdf(paginas) {
  const partes = [], lugares = []
  let largo = 0
  const poner = (x) => { const b = typeof x === 'string' ? new TextEncoder().encode(x) : x; partes.push(b); largo += b.length }
  const objeto = (n, ...cuerpo) => { lugares[n] = largo; poner(`${n} 0 obj\n`); cuerpo.forEach(poner); poner('\nendobj\n') }
  poner('%PDF-1.4\n%âãÏÓ\n')
  objeto(1, '<< /Type /Catalog /Pages 2 0 R >>')
  objeto(2, `<< /Type /Pages /Count ${paginas.length} /Kids [${paginas.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`)
  paginas.forEach((p, i) => {
    const n = 3 + i * 3, dibujo = `q ${A4[0]} 0 0 ${A4[1]} 0 0 cm /I Do Q`
    objeto(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.join(' ')}] /Resources << /XObject << /I ${n + 1} 0 R >> >> /Contents ${n + 2} 0 R >>`)
    objeto(n + 1, `<< /Type /XObject /Subtype /Image /Width ${p.ancho} /Height ${p.alto} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`, p.bytes, '\nendstream')
    objeto(n + 2, `<< /Length ${dibujo.length} >>\nstream\n${dibujo}\nendstream`)
  })
  const tabla = largo
  poner(`xref\n0 ${lugares.length}\n0000000000 65535 f \n${lugares.slice(1).map((x) => `${String(x).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${lugares.length} /Root 1 0 R >>\nstartxref\n${tabla}\n%%EOF\n`)
  return new Blob(partes, { type: 'application/pdf' })
}
