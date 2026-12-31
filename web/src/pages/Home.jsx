import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, ChevronDown, MessageCircle, Package, Search, ShoppingBag, Sparkles, Truck, Zap } from 'lucide-react'
import ProductCard from '../components/ui/ProductCard'
import Cuenta from '../components/ui/Cuenta'
import LoadError from '../components/ui/LoadError'
import { CATEGORIES, rutaCategoria, TEXTOS, WHATSAPP } from '../lib/constants'
import { destacados, paraGrilla, recorteDe, zonaDe, ZONAS } from '../lib/portada'
import { condiciones } from '../lib/envio'
import { useAsoma } from '../lib/useAsoma'
import { useTitulo } from '../lib/useTitulo'
import { useProductsStore } from '../store/useProductsStore'

const PASOS = [
  [ShoppingBag, 'Elegí', 'Mirá el catálogo y agregá al carrito lo que te guste.'],
  [MessageCircle, 'Pedí por WhatsApp', 'El mensaje sale armado con tu lista y el total.'],
  [Package, 'Recibí', 'Coordinamos el pago y el envío a tu ciudad.'],
]
const ANCHO = 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8'
const H2 = 'font-display font-light text-white text-2xl sm:text-3xl lg:text-4xl leading-tight text-balance'
const cuantos = (n) => (n === 1 ? '1 producto' : `${n} productos`)

// Cada sección con su foto, que se funde con el negro. En el teléfono la foto va arriba.
function Banda({ to, foto, titulo, desc, accion, i = 0, pos = '50% 50%', ancha }) {
  return (
    <Link to={to} style={{ '--i': i }} className={`asoma group relative overflow-hidden rounded-[28px] bg-[#0b0a0a] border border-white/10 hover:border-arena/60 transition-colors flex flex-col sm:block sm:h-[300px] ${ancha ? 'sm:col-span-2 lg:h-[400px]' : 'lg:h-[320px]'}`}>
      <img src={`/portada/${foto}.webp`} alt="" loading="lazy" style={{ objectPosition: pos }}
        className={`${ancha ? 'sm:w-[60%] lg:w-[54%]' : 'sm:w-[68%]'} h-52 sm:h-full w-full sm:absolute sm:right-0 sm:top-0 object-cover group-hover:scale-[1.04] transition-transform duration-700 [mask-image:linear-gradient(#000_62%,transparent)] sm:[mask-image:linear-gradient(90deg,transparent,#000_46%)]`} />
      <div className="relative p-5 sm:p-8 -mt-6 sm:mt-0 sm:h-full sm:w-[50%] sm:flex sm:flex-col sm:justify-center">
        <h3 className="font-display text-xl lg:text-2xl text-white">{titulo}</h3>
        <p className="text-white/80 text-sm lg:text-base mt-2 leading-snug">{desc}</p>
        <p className="text-arena text-sm font-medium mt-3 sm:mt-4 inline-flex items-center gap-1.5">{accion} <ArrowRight size={15} className="group-hover:translate-x-1 transition-transform" /></p>
      </div>
    </Link>
  )
}

const FOTOS = { labios: '50% 40%', ojos: '50% 45%', rostro: '50% 40%', piel: '50% 60%' }

export default function Home() {
  const { products, offers, envio, status } = useProductsStore()
  const navigate = useNavigate()
  const [buscar, setBuscar] = useState('')
  const fila = useAsoma(), relampago = useAsoma(), secciones = useAsoma(), combo = useAsoma()
  useTitulo(TEXTOS.inicio.titulo, '/')

  const arriba = useMemo(() => destacados(products), [products])
  const grilla = useMemo(() => paraGrilla(products), [products])
  const hay = products.filter(p => p.stock > 0)
  const zonas = Object.keys(ZONAS).filter(z => status !== 'ready' || hay.some(p => zonaDe(p) === z))
  const deCategoria = (c) => hay.filter(p => p.category === c).length
  const otras = CATEGORIES.filter(c => !['Maquillaje', 'Skincare', 'Perfumes'].includes(c) && (status !== 'ready' || deCategoria(c)))

  return (
    <>
      <section className="relative overflow-hidden min-h-[100svh] lg:h-[100svh] lg:min-h-[600px] lg:flex lg:items-center">
        {/* La foto se funde con el fondo: a la izquierda en la computadora, abajo en el teléfono. */}
        <div className="relative lg:absolute lg:inset-y-0 lg:right-0 h-[calc(100svh-215px)] min-h-[380px] lg:h-auto lg:w-[60%] [mask-image:linear-gradient(#000_55%,transparent)] lg:[mask-image:linear-gradient(90deg,transparent,#000_38%)]">
          <img src="/portada/brochas-1400.webp" srcSet="/portada/brochas-800.webp 800w, /portada/brochas-1400.webp 1400w" sizes="(min-width: 1024px) 60vw, 100vw" alt="Mujer de pelo rojizo con brochas de maquillaje en la mano" fetchPriority="high" className="w-full h-full object-cover object-[50%_22%] lg:object-[50%_30%]" />
        </div>
        <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-dark-900/85 to-transparent" />
        <div className="hidden lg:block absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-dark-900 to-transparent" />
        <div className={`relative w-full ${ANCHO} -mt-32 lg:mt-0 pb-10`}>
          <div className="text-center lg:text-left lg:max-w-[560px]">
            <h1 className="font-display font-light text-white text-[1.75rem] sm:text-4xl xl:text-5xl leading-[1.18] text-balance mb-5">{TEXTOS.inicio.h1.replace(' en Paraguay', '')} <span className="text-gradient">en Paraguay</span></h1>
            <p className="text-white/75 text-base md:text-lg max-w-lg mx-auto lg:mx-0 mb-5 md:mb-7 leading-relaxed">{TEXTOS.inicio.intro}</p>
            <form className="relative max-w-lg mx-auto lg:mx-0" onSubmit={(e) => { e.preventDefault(); navigate(`/catalogo${buscar.trim() ? `?q=${encodeURIComponent(buscar.trim())}` : ''}`) }}>
              <Search size={20} className="absolute left-5 top-1/2 -translate-y-1/2 text-white/60" />
              <input type="search" aria-label="Buscar productos o marcas" placeholder="Gloss, crema, rubor…" value={buscar} onChange={(e) => setBuscar(e.target.value)}
                className="w-full rounded-full bg-white/[0.07] border border-white/20 pl-12 pr-32 py-3.5 md:py-4 text-white placeholder:text-white/60 focus:outline-none focus:border-arena [&::-webkit-search-cancel-button]:hidden" />
              <button type="submit" className="btn-arena absolute right-1.5 top-1.5 bottom-1.5 !py-0">Buscar</button>
            </form>
            <div className="flex gap-1.5 sm:gap-2 mt-4 justify-center lg:justify-start">
              {Object.entries(ZONAS).map(([z, { nombre }]) => <Link key={z} to={`/catalogo?zona=${z}`} className="rounded-full border border-white/15 px-3.5 sm:px-4 py-2.5 text-sm text-white/85 hover:border-arena hover:text-arena transition-colors">{nombre}</Link>)}
              <Link to="/catalogo" className="hidden sm:inline-flex rounded-full px-4 py-2.5 text-sm text-arena hover:text-arena-light font-medium items-center gap-1.5">Ver todo <ArrowRight size={15} /></Link>
            </div>
          </div>
        </div>
      </section>

      <section ref={secciones} className={`${ANCHO} pt-20 md:pt-28`}>
        <h2 className={`${H2} mb-7`}>¿Qué estás buscando?</h2>
        <div className="grid sm:grid-cols-2 gap-3 md:gap-5">
          {zonas.map((z, i) => <Banda key={z} i={i} to={`/catalogo?zona=${z}`} foto={z} pos={FOTOS[z]} titulo={ZONAS[z].nombre} desc={ZONAS[z].desc} accion={cuantos(hay.filter(p => zonaDe(p) === z).length)} />)}
          <Banda i={zonas.length} to={rutaCategoria('Perfumes')} foto="perfumes" pos="50% 45%" ancha={zonas.length % 2 === 0} titulo="Perfumes" desc="Fragancias árabes y occidentales" accion="Ver perfumes" />
        </div>
        {otras.length > 0 && (
          <p className="mt-5 text-sm text-white/70 flex flex-wrap items-center gap-x-5 gap-y-2">También tenemos:
            {otras.map(c => <Link key={c} to={rutaCategoria(c)} className="text-white underline decoration-white/30 underline-offset-4 hover:text-arena hover:decoration-arena">{c}</Link>)}
          </p>
        )}
      </section>

      {offers.length > 0 && (
        <section ref={relampago} aria-label="Ofertas relámpago" className={`relative ${ANCHO} pt-20 md:pt-28`}>
          <div className="flex items-end justify-between gap-4 mb-7">
            <div><h2 className={`${H2} flex items-center gap-3`}><Zap className="text-arena fill-current shrink-0" /> Ofertas relámpago</h2><p className="text-white/75 mt-2">Por pocos días, hasta agotar stock.</p></div>
            {offers.length > 4 && <Link to="/ofertas" className="text-arena hover:text-arena-light text-sm font-medium inline-flex items-center gap-1.5 shrink-0 pb-1">Ver todas <ArrowRight size={15} /></Link>}
          </div>
          <div className={`grid grid-cols-2 ${offers.length === 3 ? 'md:grid-cols-3' : 'lg:grid-cols-4'} gap-3 md:gap-5`}>
            {offers.slice(0, 4).map((o, i) => (
              <Link key={o.id} to={o.url} style={{ '--i': i }} className="asoma group rounded-3xl overflow-hidden bg-dark-700 border border-arena/30 hover:border-arena transition-colors flex flex-col">
                <div className="foto relative aspect-square overflow-hidden">
                  <img src={o.image_url} alt={o.name} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                  <span className="absolute top-3 left-3 bg-arena text-dark-900 text-sm font-bold px-3 py-1 rounded-full">-{Math.round((1 - o.sale_price / o.price) * 100)}%</span>
                </div>
                <div className="p-3.5 sm:p-5 flex flex-col flex-1">
                  <h3 className="text-white text-sm sm:text-base leading-snug line-clamp-2">{o.name}</h3>
                  <p className="mt-2 mb-4 flex flex-wrap items-baseline gap-x-2"><strong className="text-arena text-lg sm:text-xl font-semibold">Gs. {o.sale_price.toLocaleString('es-PY')}</strong><s className="text-white/60 text-sm">Gs. {o.price.toLocaleString('es-PY')}</s></p>
                  {o.ends_at && <div className="mt-auto"><Cuenta hasta={o.ends_at} /></div>}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {(status === 'loading' || arriba.length > 0) && (
        <section ref={fila} aria-label="Productos en stock" className={`relative ${ANCHO} pt-20 md:pt-28`}>
          <div className="flex items-center justify-between gap-4 mb-7">
            <h2 className={H2}>Nuestros productos</h2>
            <Link to="/catalogo" className="text-arena hover:text-arena-light text-sm font-medium inline-flex items-center gap-1.5">Ver todo <ArrowRight size={15} /></Link>
          </div>
          <div className="flex lg:grid lg:grid-cols-6 gap-3 md:gap-4 overflow-x-auto snap-x -mx-4 px-4 sm:mx-0 sm:px-0 pb-2 [scrollbar-width:none]">
            {arriba.map((p, i) => {
              const r = recorteDe(p)
              return (
                <Link key={p.id} to={p.url} style={{ '--i': i }} className="asoma group relative overflow-hidden shrink-0 w-[42vw] max-w-[190px] lg:w-auto lg:max-w-none snap-start scroll-ml-4 rounded-3xl bg-dark-700 border border-white/10 hover:border-arena/60 transition-colors p-4 flex flex-col">
                  <div className="resplandor absolute w-[130%] aspect-square -left-[15%] -top-[20%] opacity-80 group-hover:opacity-100 transition-opacity" />
                  <img src={r?.src || p.image_url} alt={p.name} className={`relative h-28 md:h-32 w-full group-hover:scale-105 transition-transform duration-500 ${r ? 'object-contain drop-shadow-[0_14px_16px_rgba(8,2,12,0.5)]' : 'object-cover rounded-2xl'}`} />
                  <p className="relative text-white text-sm leading-snug line-clamp-2 mt-4 mb-1.5">{p.name}</p>
                  <p className="relative text-arena text-sm font-semibold mt-auto">Gs. {p.price.toLocaleString('es-PY')}</p>
                </Link>
              )
            })}
          </div>
        </section>
      )}

      {(status !== 'ready' || grilla.length > 0) && <section className={`${ANCHO} pt-20 md:pt-28`}>
        <div className="flex items-end justify-between gap-4 mb-7">
          <h2 className={H2}>Para tu rutina</h2>
          <Link to="/catalogo" className="hidden sm:inline-flex items-center gap-2 text-arena hover:text-arena-light text-sm font-medium shrink-0 pb-1">Ver catálogo <ArrowRight size={16} /></Link>
        </div>
        {status === 'error' ? <LoadError /> : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-5">
            {status === 'loading' ? Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-[3/4] rounded-3xl bg-dark-700 animate-pulse" />) : grilla.map(p => <ProductCard key={p.id} product={p} />)}
          </div>
        )}
        <Link to="/catalogo" className="sm:hidden btn-outline mt-6 flex items-center justify-center gap-2">Ver todo el catálogo <ArrowRight size={16} /></Link>
      </section>}

      <section ref={combo} className={`${ANCHO} pt-20 md:pt-28`}>
        <div className="asoma relative overflow-hidden rounded-[28px] border border-white/10 bg-[#0b0a0a] lg:min-h-[440px] flex flex-col lg:flex-row lg:items-center">
          <img src="/portada/combo.webp" alt="" loading="lazy" className="h-64 sm:h-80 lg:h-full w-full lg:w-[58%] lg:absolute lg:right-0 lg:top-0 object-cover [mask-image:linear-gradient(#000_70%,transparent)] lg:[mask-image:linear-gradient(90deg,transparent,#000_34%)]" />
          <div className="relative p-6 md:p-12 -mt-8 lg:mt-0 lg:w-[48%]">
            <h2 className={`${H2} mb-4`}>Creá <span className="text-gradient">tu combo</span></h2>
            <p className="text-white/80 leading-relaxed mb-6">Elegís los productos, los ponés en una caja, bolsa o mesita y ves el total al instante. Después lo pedís por WhatsApp.</p>
            <Link to="/combo" className="btn-arena inline-flex items-center gap-2"><Sparkles size={18} /> Armar combo</Link>
          </div>
        </div>
      </section>

      <section className={`${ANCHO} pt-20 md:pt-28`}>
        <h2 className={`${H2} mb-9`}>Cómo comprar</h2>
        <ol className="grid md:grid-cols-3 gap-8 md:gap-10 md:border-t md:border-arena/40">
          {PASOS.map(([Icono, t, d], i) => (
            <li key={t} className="relative flex md:block gap-4 md:pt-9">
              <span className="md:absolute md:-top-5 shrink-0 w-10 h-10 rounded-full bg-arena text-dark-900 font-semibold flex items-center justify-center">{i + 1}</span>
              <div><h3 className="text-white font-semibold text-lg flex items-center gap-2"><Icono size={20} className="text-arena" /> {t}</h3><p className="text-white/75 mt-1.5 leading-relaxed">{d}</p></div>
            </li>
          ))}
        </ol>
        <p className="mt-9 text-white/75 flex items-start gap-3"><Truck size={22} className="text-arena shrink-0" /> {envio && `Delivery gratis ${condiciones(envio)}, en ${envio.ciudades}. `}Enviamos a todo el país. El costo y el día de entrega los coordinamos según tu ciudad.</p>
      </section>

      <section className="max-w-3xl mx-auto px-4 sm:px-6 pt-20 md:pt-28">
        <h2 className={`${H2} mb-6`}>Preguntas frecuentes</h2>
        {TEXTOS.preguntas.map(([p, r]) => (
          <details key={p} className="group border-b border-white/15">
            <summary className="flex items-center justify-between gap-4 py-5 text-white font-medium cursor-pointer list-none [&::-webkit-details-marker]:hidden">{p}<ChevronDown size={20} className="text-arena shrink-0 group-open:rotate-180 transition-transform" /></summary>
            <p className="text-white/75 leading-relaxed pb-5 pr-8">{r}</p>
          </details>
        ))}
        <p className="mt-8 text-white/75">¿Otra duda? <a href={`${WHATSAPP}?text=${encodeURIComponent('Hola Aura Poty, quiero hacer una consulta.')}`} target="_blank" rel="noopener noreferrer" className="text-arena font-medium hover:text-arena-light">Escribinos por WhatsApp</a></p>
      </section>
    </>
  )
}
