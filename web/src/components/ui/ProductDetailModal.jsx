import { Bell, Heart, MessageCircle, Minus, Plus, Share2, ShoppingCart, Truck, X, Zap } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Link } from 'react-router-dom'
import { condiciones } from '../../lib/envio'
import { avisame, WHATSAPP } from '../../lib/constants'
import { useCartStore } from '../../store/useCartStore'
import { useFavoritesStore } from '../../store/useFavoritesStore'
import { useProductsStore } from '../../store/useProductsStore'
import { useRecentlyViewedStore } from '../../store/useRecentlyViewedStore'
import Cuenta from './Cuenta'

const gs = (n) => `Gs. ${Number(n).toLocaleString('es-PY')}`
const GENERO = { femenino: 'Para ella', masculino: 'Para él', unisex: 'Unisex' }

function parecidos(p, todos, max = 8) {
  const otros = todos.filter(x => x.id !== p.id && x.stock > 0)
  return [...otros.filter(x => x.category === p.category), ...otros.filter(x => x.category !== p.category && x.gender === p.gender)].slice(0, max)
}

function Tira({ titulo, productos, alElegir }) {
  if (!productos.length) return null
  return (
    <section className="mt-10">
      <h3 className="font-display font-light text-white text-lg sm:text-xl mb-4">{titulo}</h3>
      <div className="flex gap-3 overflow-x-auto snap-x scrollbar-hide -mx-5 px-5 sm:-mx-8 sm:px-8 pb-1">
        {productos.map(p => (
          <button key={p.id} type="button" onClick={() => alElegir(p)} className="group shrink-0 w-36 sm:w-44 snap-start scroll-ml-5 sm:scroll-ml-8 text-left rounded-2xl overflow-hidden bg-white/[0.05] border border-white/10 hover:border-arena/60 transition-colors">
            <span className="foto relative block aspect-square overflow-hidden">
              {p.image_url ? <img src={p.image_url} alt="" loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" /> : <span className="grid place-items-center h-full text-4xl">{p.emoji || '✨'}</span>}
              {p.normal_price && <span className="absolute top-2 left-2 bg-arena text-dark-900 text-xs font-bold px-2 py-1 rounded-full">-{Math.round((1 - p.price / p.normal_price) * 100)}%</span>}
            </span>
            <span className="block p-3"><span className="block text-white text-sm leading-snug line-clamp-2">{p.name}</span><span className="block text-arena text-sm font-semibold mt-1.5">{gs(p.price)}</span></span>
          </button>
        ))}
      </div>
    </section>
  )
}

export default function ProductDetailModal({ product, initialVariant, onClose, onAddToCombo, addLabel }) {
  const { products, envio } = useProductsStore()
  const addItem = useCartStore(s => s.addItem)
  const anotarVisto = useRecentlyViewedStore(s => s.addProduct)
  const toggleFavorite = useFavoritesStore(s => s.toggleFavorite)
  const [p, setP] = useState(product)
  const [variante, setVariante] = useState(initialVariant ?? null) // null: la de la foto de portada
  const [cantidad, setCantidad] = useState(1)
  const favorito = useFavoritesStore(s => s.isFavorite(p.id))
  const cuerpo = useRef(null), caja = useRef(null)

  const variantes = p.variants || []
  const opciones = [...(p.image_url && variantes.length ? [{ clave: null, nombre: p.main_option || 'Todos', foto: p.image_url }] : []), ...variantes.map(v => ({ clave: v, nombre: v.color_name, foto: v.image_url, hex: v.color_hex }))]
  const tipo = p.option_type || 'Color'
  const elegida = variante?.color_name || p.main_option
  const falta = variantes.length > 0 && !elegida // La portada muestra todos juntos: hay que decir cuál.
  const foto = variante?.image_url || p.image_url
  const agotado = !(p.stock > 0)
  // Primer párrafo arriba, junto al precio. Los demás bloques ("Cómo se usa" y su texto) van abajo, para que el color quede a mano.
  const [inicio, ...bloques] = (p.description || '').trim().split(/\n\s*\n/)
  const oferta = p.normal_price > p.price
  const similares = useMemo(() => parecidos(p, products), [p, products])
  const ofertas = useMemo(() => products.filter(x => x.normal_price && x.id !== p.id && x.stock > 0).slice(0, 8), [p, products])

  useEffect(() => { anotarVisto(p) }, [p.id]) // eslint-disable-line
  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape') onClose() }
    const antes = document.activeElement
    window.addEventListener('keydown', tecla)
    document.body.style.overflow = 'hidden'
    caja.current?.focus()
    return () => { window.removeEventListener('keydown', tecla); document.body.style.overflow = ''; antes?.focus?.() }
  }, [onClose])

  const abrir = (x) => { setP(x); setVariante(null); setCantidad(1); cuerpo.current.scrollTop = 0 }

  function agregar() {
    if (falta) return toast.error(`Elegí ${{ Sabor: 'un sabor', Tono: 'un tono', Aroma: 'un aroma', Modelo: 'un modelo' }[tipo] || 'un color'} primero`)
    if (onAddToCombo) { onAddToCombo(p, variante); return onClose() }
    let puestos = 0
    while (puestos < cantidad && addItem(p, variante)) puestos++
    if (!puestos) return toast.error('No queda más stock de este producto')
    toast.success(`${puestos > 1 ? `${puestos} x ` : ''}${p.name}${elegida ? `, ${elegida}` : ''}: agregado al carrito`)
    if (puestos < cantidad) toast.error(`Solo quedaban ${puestos}`)
    onClose()
  }
  async function compartir() {
    const url = `https://aurapoty.com${p.url || '/catalogo'}`
    try {
      if (navigator.share) await navigator.share({ title: p.name, url })
      else { await navigator.clipboard.writeText(url); toast.success('Enlace copiado') }
    } catch { /* La persona cerró el cuadro de compartir. */ }
  }
  const redondo = 'grid place-items-center w-11 h-11 rounded-full bg-dark-900/60 backdrop-blur border border-white/15 text-white hover:border-arena hover:text-arena transition-colors'

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md sm:p-6" onClick={onClose}>
      <div ref={caja} role="dialog" aria-modal="true" aria-label={p.name} tabIndex={-1} onClick={e => e.stopPropagation()} style={{ animation: 'slideUp 0.3s cubic-bezier(0.2,0.9,0.3,1)' }}
        className="relative w-full sm:max-w-5xl h-[96dvh] sm:h-auto sm:max-h-[92vh] rounded-t-[28px] sm:rounded-[28px] overflow-hidden bg-dark-900 border border-white/15 flex flex-col outline-none">
        {/* La misma foto, muy desenfocada, tiñe el fondo con los colores del producto. */}
        {foto && <img key={foto} src={foto} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover scale-125 blur-3xl opacity-25 pointer-events-none" />}
        <div className="absolute inset-0 bg-gradient-to-b from-dark-900/30 via-dark-900/75 to-dark-900 pointer-events-none" />

        <div className="absolute top-4 right-4 z-20 flex gap-2">
          <button type="button" onClick={() => toggleFavorite(p)} aria-pressed={favorito} aria-label={favorito ? 'Quitar de favoritos' : 'Agregar a favoritos'} className={redondo}><Heart size={19} fill={favorito ? 'currentColor' : 'none'} /></button>
          <button type="button" onClick={compartir} aria-label="Compartir" className={redondo}><Share2 size={18} /></button>
          <button type="button" onClick={onClose} aria-label="Cerrar" className={redondo}><X size={20} /></button>
        </div>

        <div ref={cuerpo} style={{ colorScheme: 'dark', scrollbarWidth: 'thin' }} className="relative overflow-y-auto flex-1 p-5 sm:p-8 pb-8">
          <div className="grid lg:grid-cols-[1.05fr_1fr] gap-6 lg:gap-10">
            <div className="foto relative aspect-square lg:max-h-[62vh] w-full rounded-3xl overflow-hidden border border-white/10">
              {foto ? <img key={foto} src={foto} alt={elegida ? `${p.name}, ${elegida}` : p.name} className="w-full h-full object-cover animate-fade-in" /> : <span className="grid place-items-center h-full text-8xl">{p.emoji || '✨'}</span>}
              {oferta && <span className="absolute top-4 left-4 inline-flex items-center gap-1.5 bg-arena text-dark-900 text-sm font-bold px-3 py-1.5 rounded-full"><Zap size={14} className="fill-current" /> {Math.round((1 - p.price / p.normal_price) * 100)}% menos</span>}
              {(agotado || p.stock <= 3) && <span className="absolute bottom-4 left-4 bg-dark-900/85 text-white text-sm font-medium px-3 py-1.5 rounded-full">{agotado ? 'Agotado' : p.stock === 1 ? 'Queda 1' : `Quedan ${p.stock}`}</span>}
            </div>

            <div className="flex flex-col">
              <p className="text-white/70 text-sm lg:pr-40">{[p.brand, p.category, GENERO[p.gender]].filter(Boolean).join(' · ')}</p>
              <h2 className="font-display font-light text-white text-2xl sm:text-3xl leading-tight text-balance mt-2">{p.name}</h2>
              <p className="mt-4 flex flex-wrap items-baseline gap-x-3"><strong className="text-arena text-3xl font-semibold">{gs(p.price)}</strong>{oferta && <s className="text-white/60 text-lg">{gs(p.normal_price)}</s>}</p>
              {oferta && p.ends_at && <div className="mt-4"><p className="text-white/75 text-sm mb-2">La oferta termina en</p><Cuenta hasta={p.ends_at} grande /></div>}
              {inicio && <p className="text-white/80 leading-relaxed mt-5 whitespace-pre-line">{inicio}</p>}

              {opciones.length > 1 && (
                <fieldset className="mt-6">
                  <legend className="text-white/75 text-sm mb-3">{tipo}: <strong className="text-white font-medium">{elegida || 'elegí uno'}</strong></legend>
                  <div className="flex flex-wrap gap-2.5">
                    {opciones.map(o => {
                      const marcada = (variante?.color_name ?? null) === (o.clave?.color_name ?? null)
                      return (
                        <button key={o.nombre} type="button" aria-pressed={marcada} onClick={() => setVariante(o.clave)} className={`w-[4.75rem] rounded-2xl p-1 border transition-colors ${marcada ? 'border-arena bg-arena/15' : 'border-white/15 hover:border-white/40'}`}>
                          <span className="block aspect-square rounded-xl overflow-hidden" style={{ background: o.hex }}>{o.foto && <img src={o.foto} alt="" className="w-full h-full object-cover" />}</span>
                          <span className={`block text-xs leading-tight py-1.5 text-center line-clamp-2 first-letter:uppercase ${marcada ? 'text-arena font-medium' : 'text-white/80'}`}>{o.nombre}</span>
                        </button>
                      )
                    })}
                  </div>
                </fieldset>
              )}

              <ul className="mt-6 pt-5 border-t border-white/10 grid gap-3 text-sm text-white/80">
                {envio && <li className="flex gap-3"><Truck size={19} className="text-arena shrink-0" /><span><strong className="text-white font-medium">Delivery gratis</strong> {condiciones(envio)}, en {envio.ciudades}.</span></li>}
                <li className="flex gap-3"><Truck size={19} className={`text-arena shrink-0 ${envio ? 'invisible' : ''}`} /><span>Enviamos a todo el Paraguay. <Link to="/envios" target={onAddToCombo ? "_blank" : undefined} className="text-arena underline underline-offset-4 decoration-arena/40 hover:decoration-arena">Envíos, pagos y cambios</Link></span></li>
                <li className="flex gap-3"><MessageCircle size={19} className="text-arena shrink-0" /><span>¿Alguna duda? <a className="text-arena underline underline-offset-4 decoration-arena/40 hover:decoration-arena" target="_blank" rel="noopener noreferrer" href={`${WHATSAPP}?text=${encodeURIComponent(`Hola Aura Poty, quiero consultar por ${p.name}${elegida ? ` (${elegida})` : ''}.`)}`}>Consultanos por este producto</a></span></li>
              </ul>
            </div>
          </div>
          {bloques.length > 0 && (
            <div className="mt-10 pt-8 border-t border-white/10 grid md:grid-cols-2 gap-x-10 gap-y-7">
              {bloques.map(b => {
                const [titulo, ...lineas] = b.split('\n')
                if (!lineas.length) return <p key={b} className="md:col-span-2 text-white/80 leading-relaxed">{b}</p>
                return (
                  <section key={b} className={lineas[0].startsWith('¿') ? 'md:col-span-2' : ''}>
                    <h3 className="font-display font-light text-white text-lg">{titulo}</h3>
                    {lineas.map(l => {
                      const corte = l.startsWith('¿') ? l.indexOf('?') + 1 : 0
                      return <p key={l} className="text-white/80 leading-relaxed mt-2">{corte > 0 && <strong className="block text-white font-medium">{l.slice(0, corte)}</strong>}{l.slice(corte).trim()}</p>
                    })}
                  </section>
                )
              })}
            </div>
          )}
          <Tira titulo="Ofertas relámpago" productos={ofertas} alElegir={abrir} />
          <Tira titulo="También te puede gustar" productos={similares} alElegir={abrir} />
        </div>

        <div className="relative shrink-0 flex items-center gap-3 px-5 sm:px-8 py-4 border-t border-white/10 bg-dark-900/85 backdrop-blur">
          {!onAddToCombo && !agotado && (
            <div className="flex items-center rounded-full border border-white/20 shrink-0">
              <button type="button" aria-label="Uno menos" disabled={cantidad <= 1} onClick={() => setCantidad(cantidad - 1)} className="grid place-items-center w-11 h-12 text-white disabled:opacity-30"><Minus size={16} /></button>
              <span aria-live="polite" className="w-6 text-center text-white font-medium tabular-nums">{cantidad}</span>
              <button type="button" aria-label="Uno más" disabled={cantidad >= p.stock} onClick={() => setCantidad(cantidad + 1)} className="grid place-items-center w-11 h-12 text-white disabled:opacity-30"><Plus size={16} /></button>
            </div>
          )}
          {agotado ? <a href={avisame(p.name)} target="_blank" rel="noopener noreferrer" className="btn-arena flex-1 min-h-12 !px-4 inline-flex items-center justify-center gap-2"><Bell size={19} /> Avisame cuando vuelva</a>
          : <button type="button" onClick={agregar} className="btn-arena flex-1 min-h-12 !px-4 inline-flex items-center justify-center gap-2">
            <ShoppingCart size={19} /> <span>{addLabel || 'Agregar'}</span>{!addLabel && <span className="hidden min-[400px]:inline">· {gs(p.price * cantidad)}</span>}
          </button>}
        </div>
      </div>
    </div>
  )
}
