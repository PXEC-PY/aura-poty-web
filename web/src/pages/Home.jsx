import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, ChevronDown, MessageCircle, Package, Search, ShoppingBag, Sparkles, Truck } from 'lucide-react'
import ProductCard from '../components/ui/ProductCard'
import Escena from '../components/ui/Escena'
import LoadError from '../components/ui/LoadError'
import { CATEGORIES, rutaCategoria, TEXTOS, WHATSAPP } from '../lib/constants'
import { destacados, imagenes, paraGrilla, recorteDe, zonaDe, ZONAS } from '../lib/portada'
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

// Recortada: flota sobre la luz. Si el producto todavía no tiene recorte, va su foto con las puntas redondeadas.
const Imagen = ({ de, clase }) => <img src={de.src} alt="" loading="lazy" className={`${clase} ${de.recorte ? 'object-contain drop-shadow-[0_14px_16px_rgba(8,2,12,0.5)]' : 'aspect-square object-cover rounded-3xl'}`} />

function Mosaico({ to, titulo, desc, cantidad, imagen, luz }) {
  return (
    <Link to={to} style={{ '--luz': luz }} className={`group relative overflow-hidden rounded-[28px] bg-dark-700 border border-white/10 hover:border-rosa/60 transition-colors p-5 md:p-6 flex flex-col min-h-[250px] md:min-h-[330px]`}>
      <div className="resplandor absolute w-[120%] aspect-square -right-[30%] -bottom-[45%] opacity-70 group-hover:opacity-100 transition-opacity duration-500" />
      <div className="relative">
        <h3 className="font-display text-lg md:text-xl text-white">{titulo}</h3>
        <p className="text-white/75 text-sm mt-1.5 leading-snug">{desc}</p>
      </div>
      {imagen && <Imagen de={imagen} clase={`relative mt-auto mx-auto h-28 md:h-40 group-hover:scale-105 transition-transform duration-500 ${imagen.recorte ? 'w-full' : ''}`} />}
      {cantidad > 0 && <p className="relative text-rosa text-sm font-medium mt-4 inline-flex items-center gap-1.5">{cuantos(cantidad)} <ArrowRight size={15} className="group-hover:translate-x-1 transition-transform" /></p>}
    </Link>
  )
}

export default function Home() {
  const { products, offers, status } = useProductsStore()
  const navigate = useNavigate()
  const [buscar, setBuscar] = useState('')
  useTitulo(TEXTOS.inicio.titulo, '/')

  const arriba = useMemo(() => destacados(products), [products])
  const grilla = useMemo(() => paraGrilla(products), [products])
  const hay = products.filter(p => p.stock > 0)
  const perfumes = imagenes(products.filter(p => p.category === 'Perfumes'), 2, 'yara-rosa')
  // Para el regalo, otros que los de arriba si alcanzan.
  const regalo = imagenes(products.filter(p => zonaDe(p) && recorteDe(p)).slice().reverse(), 3, 'primer-barra')
  const zonas = [['labios', '#f0468c'], ['ojos', '#c9a2ff'], ['rostro', '#ff8f7a'], ['piel', '#ff7d92']].filter(([z]) => status !== 'ready' || hay.some(p => zonaDe(p) === z))
  const deCategoria = (c) => hay.filter(p => p.category === c).length
  const otras = CATEGORIES.filter(c => !['Maquillaje', 'Skincare', 'Perfumes'].includes(c) && (status !== 'ready' || deCategoria(c)))

  return (
    <>
      <section className="relative overflow-hidden pt-20 md:pt-24">
        <div className="absolute inset-0 [mask-image:linear-gradient(#000_70%,transparent)] bg-[radial-gradient(ellipse_70%_60%_at_85%_10%,rgba(201,162,255,0.20),transparent_70%),radial-gradient(ellipse_60%_60%_at_0%_100%,rgba(255,125,146,0.16),transparent_70%)]" />
        <div className={`relative ${ANCHO} grid lg:grid-cols-2 gap-6 lg:gap-12 items-center pt-4 md:pt-6 pb-14 lg:min-h-[calc(100vh-6rem)]`}>
          <div className="text-center lg:text-left">
            <h1 className="font-display font-light text-white text-[1.75rem] sm:text-4xl xl:text-5xl leading-[1.18] text-balance mb-5">{TEXTOS.inicio.h1.replace(' en Paraguay', '')} <span className="text-gradient">en Paraguay</span></h1>
            <p className="text-white/75 text-base md:text-lg max-w-lg mx-auto lg:mx-0 mb-5 md:mb-7 leading-relaxed">{TEXTOS.inicio.intro}</p>
            <form className="relative max-w-lg mx-auto lg:mx-0" onSubmit={(e) => { e.preventDefault(); navigate(`/catalogo${buscar.trim() ? `?q=${encodeURIComponent(buscar.trim())}` : ''}`) }}>
              <Search size={20} className="absolute left-5 top-1/2 -translate-y-1/2 text-white/60" />
              <input type="search" aria-label="Buscar productos o marcas" placeholder="Gloss, crema, rubor…" value={buscar} onChange={(e) => setBuscar(e.target.value)}
                className="w-full rounded-full bg-white/[0.07] border border-white/20 pl-12 pr-32 py-3.5 md:py-4 text-white placeholder:text-white/60 focus:outline-none focus:border-rosa [&::-webkit-search-cancel-button]:hidden" />
              <button type="submit" className="btn-rosa absolute right-1.5 top-1.5 bottom-1.5 !py-0">Buscar</button>
            </form>
            <div className="flex gap-1.5 sm:gap-2 mt-4 justify-center lg:justify-start">
              {Object.entries(ZONAS).map(([z, { nombre }]) => <Link key={z} to={`/catalogo?zona=${z}`} className="rounded-full border border-white/15 px-3.5 sm:px-4 py-2.5 text-sm text-white/85 hover:border-rosa hover:text-rosa transition-colors">{nombre}</Link>)}
              <Link to="/catalogo" className="hidden sm:inline-flex rounded-full px-4 py-2.5 text-sm text-rosa hover:text-rosa-light font-medium items-center gap-1.5">Ver todo <ArrowRight size={15} /></Link>
            </div>
          </div>
          <Escena productos={arriba} />
        </div>
      </section>

      <section className={`${ANCHO} pt-10 md:pt-16`}>
        <h2 className={`${H2} mb-7`}>¿Qué estás buscando?</h2>
        <div className="grid grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3 md:gap-5">
          {zonas.map(([z, luz]) => (
            <Mosaico key={z} to={`/catalogo?zona=${z}`} titulo={ZONAS[z].nombre} desc={ZONAS[z].desc} imagen={imagenes(products.filter(p => zonaDe(p) === z), 1, ZONAS[z].recorte)[0]} luz={luz} cantidad={hay.filter(p => zonaDe(p) === z).length} />
          ))}
          <Link to={rutaCategoria('Perfumes')} style={{ '--luz': '#ffab2e' }} className="group relative overflow-hidden col-span-full rounded-[28px] bg-dark-700 border border-white/10 hover:border-rosa/60 transition-colors p-6 md:px-10 flex items-center justify-between gap-4 min-h-[180px]">
            <div className="resplandor absolute w-[70%] aspect-square right-[-8%] top-1/2 -translate-y-1/2 opacity-60 group-hover:opacity-90 transition-opacity duration-500" />
            <div className="relative max-w-sm">
              <h3 className="font-display text-xl md:text-2xl text-white">Perfumes</h3>
              <p className="text-white/75 text-sm md:text-base mt-2">Fragancias árabes y occidentales</p>
              <p className="text-rosa text-sm font-medium mt-4 inline-flex items-center gap-1.5">Ver perfumes <ArrowRight size={15} className="group-hover:translate-x-1 transition-transform" /></p>
            </div>
            <div className="relative flex shrink-0 -space-x-6 md:space-x-4 -my-2">
              {perfumes.map((x, i) => <Imagen key={x.id} de={x} clase={`h-28 md:h-44 w-auto ${i ? 'hidden sm:block' : ''}`} />)}
            </div>
          </Link>
        </div>
        {otras.length > 0 && (
          <p className="mt-5 text-sm text-white/70 flex flex-wrap items-center gap-x-5 gap-y-2">También tenemos:
            {otras.map(c => <Link key={c} to={rutaCategoria(c)} className="text-white underline decoration-white/30 underline-offset-4 hover:text-rosa hover:decoration-rosa">{c}</Link>)}
          </p>
        )}
      </section>

      {(status !== 'ready' || grilla.length > 0) && <section className={`${ANCHO} pt-20 md:pt-28`}>
        <div className="flex items-end justify-between gap-4 mb-7">
          <h2 className={H2}>Para tu rutina</h2>
          <Link to="/catalogo" className="hidden sm:inline-flex items-center gap-2 text-rosa hover:text-rosa-light text-sm font-medium shrink-0 pb-1">Ver catálogo <ArrowRight size={16} /></Link>
        </div>
        {status === 'error' ? <LoadError /> : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-5">
            {status === 'loading' ? Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-[3/4] rounded-3xl bg-dark-700 animate-pulse" />) : grilla.map(p => <ProductCard key={p.id} product={p} />)}
          </div>
        )}
        <Link to="/catalogo" className="sm:hidden btn-outline mt-6 flex items-center justify-center gap-2">Ver todo el catálogo <ArrowRight size={16} /></Link>
      </section>}

      {offers.length > 0 && (
        <section className={`${ANCHO} pt-20`}>
          <Link to="/ofertas" className="flex flex-wrap items-center justify-between gap-5 rounded-[28px] p-6 md:p-10 text-dark-900 bg-[linear-gradient(100deg,#ff9dbb,#ffbf9b_55%,#c9a2ff)]">
            <div><p className="font-display text-xl md:text-3xl">{offers.length === 1 ? 'Hay 1 oferta activa' : `Hay ${offers.length} ofertas activas`}</p><p className="mt-2 font-medium">Precios rebajados por tiempo limitado.</p></div>
            <span className="rounded-full bg-dark-900 text-white font-semibold px-6 py-3 inline-flex items-center gap-2">Ver ofertas <ArrowRight size={18} /></span>
          </Link>
        </section>
      )}

      <section className={`${ANCHO} pt-20 md:pt-28`}>
        <div style={{ '--luz': '#ff9dbb' }} className="relative overflow-hidden rounded-[28px] border border-white/10 bg-dark-700 p-6 md:p-12 grid md:grid-cols-2 gap-8 items-center">
          <div className="resplandor absolute w-[70%] aspect-square right-[-12%] top-1/2 -translate-y-1/2" />
          <div className="relative">
            <h2 className={`${H2} mb-4`}>Un regalo <span className="text-gradient">armado por vos</span></h2>
            <p className="text-white/75 leading-relaxed mb-6">Elegís los productos, los ponés en una caja, bolsa o mesita y ves el total al instante. Después lo pedís por WhatsApp.</p>
            <Link to="/combo" className="btn-rosa inline-flex items-center gap-2"><Sparkles size={18} /> Creá tu combo</Link>
          </div>
          <div className="relative flex justify-center items-end" aria-hidden="true">
            {regalo.map((x, i) => <Imagen key={x.id} de={x} clase={['w-[34%] -mr-4 mb-2 -rotate-6', 'w-[38%] relative z-10', 'w-[34%] -ml-4 rotate-6'][i]} />)}
          </div>
        </div>
      </section>

      <section className={`${ANCHO} pt-20 md:pt-28`}>
        <h2 className={`${H2} mb-9`}>Cómo comprar</h2>
        <ol className="grid md:grid-cols-3 gap-8 md:gap-10 md:border-t md:border-rosa/40">
          {PASOS.map(([Icono, t, d], i) => (
            <li key={t} className="relative flex md:block gap-4 md:pt-9">
              <span className="md:absolute md:-top-5 shrink-0 w-10 h-10 rounded-full bg-rosa text-dark-900 font-semibold flex items-center justify-center">{i + 1}</span>
              <div><h3 className="text-white font-semibold text-lg flex items-center gap-2"><Icono size={20} className="text-rosa" /> {t}</h3><p className="text-white/75 mt-1.5 leading-relaxed">{d}</p></div>
            </li>
          ))}
        </ol>
        <p className="mt-9 text-white/75 flex items-start gap-3"><Truck size={22} className="text-rosa shrink-0" /> Enviamos a todo el país. El costo y el día de entrega los coordinamos según tu ciudad.</p>
      </section>

      <section className="max-w-3xl mx-auto px-4 sm:px-6 pt-20 md:pt-28">
        <h2 className={`${H2} mb-6`}>Preguntas frecuentes</h2>
        {TEXTOS.preguntas.map(([p, r]) => (
          <details key={p} className="group border-b border-white/15">
            <summary className="flex items-center justify-between gap-4 py-5 text-white font-medium cursor-pointer list-none [&::-webkit-details-marker]:hidden">{p}<ChevronDown size={20} className="text-rosa shrink-0 group-open:rotate-180 transition-transform" /></summary>
            <p className="text-white/75 leading-relaxed pb-5 pr-8">{r}</p>
          </details>
        ))}
        <p className="mt-8 text-white/75">¿Otra duda? <a href={`${WHATSAPP}?text=${encodeURIComponent('Hola Aura Poty, quiero hacer una consulta.')}`} target="_blank" rel="noopener noreferrer" className="text-rosa font-medium hover:text-rosa-light">Escribinos por WhatsApp</a></p>
      </section>
    </>
  )
}
