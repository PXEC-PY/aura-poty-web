import { Link } from 'react-router-dom'
import { ArrowRight, ChevronDown, MessageCircle, Package, ShieldCheck, ShoppingBag, Sparkles, Truck } from 'lucide-react'
import ProductCard from '../components/ui/ProductCard'
import LoadError from '../components/ui/LoadError'
import { CATEGORIES, CATEGORY_META, rutaCategoria, TEXTOS } from '../lib/constants'
import { useTitulo } from '../lib/useTitulo'
import { useProductsStore } from '../store/useProductsStore'

const VENTAJAS = [
  [Truck, 'Envíos a todo el país', 'A tu ciudad, donde estés'],
  [ShieldCheck, 'Productos originales', 'Marcas que conocés'],
  [MessageCircle, 'Atención por WhatsApp', 'Te respondemos nosotros'],
]
const PASOS = [
  [ShoppingBag, 'Elegí', 'Mirá el catálogo y agregá al carrito lo que te guste.'],
  [MessageCircle, 'Pedí por WhatsApp', 'El mensaje sale armado con tu lista y el total.'],
  [Package, 'Recibí', 'Coordinamos el pago y el envío a tu ciudad.'],
]

function Titulo({ arriba, children, enlace }) {
  return (
    <div className="flex items-end justify-between gap-4 mb-8">
      <div>
        <p className="text-gold text-xs tracking-[0.25em] uppercase mb-2">{arriba}</p>
        <h2 className="font-display text-4xl md:text-5xl text-white font-light">{children}</h2>
      </div>
      {enlace && <Link to={enlace} className="hidden sm:inline-flex items-center gap-2 text-gold hover:text-gold-light text-sm font-medium shrink-0 pb-2">Ver todo <ArrowRight size={16} /></Link>}
    </div>
  )
}

const foto = (p) => <img src={p.image_url} alt={p.name} className="w-full h-full object-cover" />

export default function Home() {
  const products = useProductsStore(s => s.products)
  const offers = useProductsStore(s => s.offers)
  const status = useProductsStore(s => s.status)
  useTitulo(TEXTOS.inicio.titulo, '/')

  const conFoto = products.filter(p => p.image_url && p.stock > 0)
  // Una por categoría primero, para que la portada muestre variedad.
  const vistas = new Set()
  const portada = [...conFoto.filter(p => !vistas.has(p.category) && vistas.add(p.category)), ...conFoto].filter((p, i, a) => a.indexOf(p) === i).slice(0, 5)
  const nuevos = conFoto.slice(0, 8)
  const categorias = CATEGORIES.map(nombre => ({ nombre, productos: products.filter(p => p.category === nombre) })).filter(c => status !== 'ready' || c.productos.length)

  return (
    <>
      <section className="relative overflow-hidden pt-24 md:pt-28">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(201,168,116,0.16),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(143,172,138,0.10),transparent_55%)]" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-[1fr_1.1fr] gap-10 lg:gap-14 items-center pb-14 lg:min-h-[calc(100vh-7rem)]">
          <div className="text-center lg:text-left">
            <p className="font-display text-3xl text-gradient mb-4">Aura Poty</p>
            <h1 className="font-display text-5xl sm:text-6xl xl:text-7xl text-white font-light leading-[1.02] mb-6">{TEXTOS.inicio.h1}</h1>
            <p className="text-white/70 text-base md:text-lg max-w-lg mx-auto lg:mx-0 mb-8 leading-relaxed">{TEXTOS.inicio.intro}</p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center lg:justify-start">
              <Link to="/catalogo" className="btn-gold inline-flex items-center gap-2 justify-center">Ver catálogo <ArrowRight size={18} /></Link>
              <Link to="/combo" className="btn-outline inline-flex items-center gap-2 justify-center"><Sparkles size={18} /> Creá tu combo</Link>
            </div>
          </div>
          <div className="grid grid-cols-3 grid-rows-2 gap-3 md:gap-4 aspect-[3/2]" aria-hidden={status !== 'ready'}>
            {Array.from({ length: 5 }, (_, i) => portada[i]).map((p, i) => {
              const forma = `rounded-2xl md:rounded-3xl overflow-hidden bg-dark-700 border border-white/10 ${i === 0 ? 'row-span-2 !rounded-t-full' : ''}`
              return p
                ? <Link key={p.id} to={p.url} aria-label={p.name} className={`${forma} group animate-fade-in hover:border-gold/60 transition-colors`}><div className="w-full h-full group-hover:scale-105 transition-transform duration-700">{foto(p)}</div></Link>
                : <div key={i} className={`${forma} ${status === 'loading' ? 'animate-pulse' : ''}`} />
            })}
          </div>
        </div>
      </section>

      <section className="border-y border-white/10 bg-dark-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid sm:grid-cols-3 gap-5">
          {VENTAJAS.map(([Icono, t, d]) => (
            <div key={t} className="flex items-center gap-3 sm:justify-center">
              <Icono size={22} className="text-gold shrink-0" />
              <div><p className="text-white text-sm font-medium">{t}</p><p className="text-white/60 text-xs">{d}</p></div>
            </div>
          ))}
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-20">
        <Titulo arriba="Categorías" enlace="/catalogo">Qué estás buscando</Titulo>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-5">
          {categorias.map(({ nombre, productos }, i) => {
            const p = productos.find(x => x.image_url && x.stock > 0) || productos.find(x => x.image_url)
            return (
              <Link key={nombre} to={rutaCategoria(nombre)} className={`group relative overflow-hidden rounded-2xl md:rounded-3xl border border-white/10 hover:border-gold/60 transition-colors bg-dark-700 ${i === 0 ? 'col-span-2 aspect-[2/1]' : 'aspect-square lg:aspect-auto'}`}>
                {p ? <div className="absolute inset-0 group-hover:scale-105 transition-transform duration-700">{foto(p)}</div> : <span className="absolute inset-0 flex items-center justify-center text-5xl" aria-hidden="true">{CATEGORY_META[nombre].emoji}</span>}
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-4 md:p-5">
                  <h3 className="font-display text-2xl md:text-3xl text-white leading-tight">{nombre}</h3>
                  <p className="text-white/75 text-xs md:text-sm mt-1">{CATEGORY_META[nombre].desc}</p>
                </div>
              </Link>
            )
          })}
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-20">
        <Titulo arriba="Novedades" enlace="/catalogo">Recién llegados</Titulo>
        {status === 'error' ? <LoadError /> : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-5">
            {status === 'loading' ? Array.from({ length: 8 }, (_, i) => <div key={i} className="aspect-[3/4] rounded-2xl bg-dark-700 animate-pulse" />) : nuevos.map(p => <ProductCard key={p.id} product={p} />)}
          </div>
        )}
        <Link to="/catalogo" className="sm:hidden btn-outline mt-6 flex items-center justify-center gap-2">Ver todo el catálogo <ArrowRight size={16} /></Link>
      </section>

      {offers.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-20">
          <Link to="/ofertas" className="flex flex-wrap items-center justify-between gap-4 rounded-3xl p-6 md:p-8 border border-orange-400/40 bg-gradient-to-r from-orange-500/20 to-rose-500/10 hover:border-orange-400 transition-colors">
            <div><p className="font-display text-3xl md:text-4xl text-white">{offers.length === 1 ? 'Hay 1 oferta activa' : `Hay ${offers.length} ofertas activas`}</p><p className="text-white/75 mt-1">Precios rebajados por tiempo limitado.</p></div>
            <span className="btn-gold inline-flex items-center gap-2">Ver ofertas <ArrowRight size={18} /></span>
          </Link>
        </section>
      )}

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-20">
        <div className="rounded-3xl border border-gold/25 bg-gradient-to-br from-dark-700 to-dark-800 p-6 md:p-12 grid md:grid-cols-2 gap-8 items-center">
          <div>
            <h2 className="font-display text-4xl md:text-5xl text-white font-light mb-4">Un regalo armado <span className="text-gradient">por vos</span></h2>
            <p className="text-white/70 leading-relaxed mb-6">Elegís los productos, los ponés en una caja, bolsa o mesita y ves el total al instante. Después lo pedís por WhatsApp.</p>
            <Link to="/combo" className="btn-gold inline-flex items-center gap-2"><Sparkles size={18} /> Creá tu combo</Link>
          </div>
          <div className="flex justify-center -space-x-6">
            {conFoto.slice(-3).map((p, i) => <div key={p.id} className={`w-32 h-40 md:w-44 md:h-56 rounded-3xl overflow-hidden border-4 border-dark-700 shadow-2xl ${['-rotate-6', 'z-10 -translate-y-3', 'rotate-6'][i]}`}>{foto(p)}</div>)}
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-20">
        <Titulo arriba="Tienda online">Cómo comprar</Titulo>
        <ol className="grid md:grid-cols-3 gap-4 md:gap-5">
          {PASOS.map(([Icono, t, d], i) => (
            <li key={t} className="rounded-3xl bg-dark-700 border border-white/10 p-6">
              <div className="flex items-center justify-between mb-5"><Icono size={26} className="text-gold" /><span className="font-display text-4xl text-white/50">{i + 1}</span></div>
              <h3 className="text-white font-semibold mb-1">{t}</h3><p className="text-white/65 text-sm leading-relaxed">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="max-w-3xl mx-auto px-4 sm:px-6 pt-20">
        <h2 className="font-display text-4xl md:text-5xl text-white font-light mb-6 text-center">Preguntas frecuentes</h2>
        {TEXTOS.preguntas.map(([p, r]) => (
          <details key={p} className="group border-b border-white/15">
            <summary className="flex items-center justify-between gap-4 py-5 text-white font-medium cursor-pointer list-none [&::-webkit-details-marker]:hidden">{p}<ChevronDown size={20} className="text-gold shrink-0 group-open:rotate-180 transition-transform" /></summary>
            <p className="text-white/70 leading-relaxed pb-5 pr-8">{r}</p>
          </details>
        ))}
      </section>
    </>
  )
}
