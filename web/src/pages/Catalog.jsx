import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { MessageCircle, Search, SlidersHorizontal, X } from 'lucide-react'
import ProductCard from '../components/ui/ProductCard'
import LoadError from '../components/ui/LoadError'
import ProductDetailModal from '../components/ui/ProductDetailModal'
import { CATEGORIES as BASE_CATEGORIES, CATEGORY_META, categoriaDe, rutaCategoria, TEXTOS, WHATSAPP } from '../lib/constants'
import { buscar } from '../lib/buscar'
import { sinTildes, zonaDe, ZONAS } from '../lib/portada'
import { useTitulo } from '../lib/useTitulo'
import { useProductsStore } from '../store/useProductsStore'

const CATEGORIES = ['Todos', ...BASE_CATEGORIES]
const GENDERS = ['Todos', 'Femenino', 'Masculino', 'Unisex']

// La categoría y el producto van en la dirección (/catalogo/perfumes, /producto/...), así cada uno se puede compartir y aparece en Google.
export default function Catalog() {
  const { categoria, producto } = useParams()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const products = useProductsStore(s => s.products)
  const agotados = useProductsStore(s => s.agotados)
  const status = useProductsStore(s => s.status)
  const loading = status === 'loading'
  const q = searchParams.get('q')
  const [search, setSearch] = useState(q || '')
  useEffect(() => { if (q !== null) setSearch(q) }, [q])
  const [orden, setOrden] = useState('')
  const [showFilters, setShowFilters] = useState(false)

  const activeCategory = categoriaDe(categoria) || BASE_CATEGORIES.find(c => c === searchParams.get('cat')) || 'Todos'
  const zona = [categoria, searchParams.get('zona')].find(z => Object.hasOwn(ZONAS, z ?? '')) ?? null
  const meta = TEXTOS.zonas[zona] || CATEGORY_META[activeCategory] || TEXTOS.catalogo
  const abierto = producto && [...products, ...agotados].find(p => p.url === `/producto/${producto}`)
  useTitulo(abierto ? `${abierto.name}${abierto.brand && !sinTildes(abierto.name).includes(sinTildes(abierto.brand)) ? ` ${abierto.brand}` : ''} en Paraguay | Aura Poty` : producto ? null : meta.titulo)
  const activeGender = searchParams.get('gender') || 'Todos'

  const setFilter = (key, value) => {
    const params = new URLSearchParams(searchParams)
    if (key === 'cat') { params.delete('cat'); params.delete('zona'); return navigate({ pathname: value === 'Todos' ? '/catalogo' : rutaCategoria(value), search: params.toString() }, { preventScrollReset: true }) }
    if (value === 'Todos') params.delete(key)
    else params.set(key, value)
    setSearchParams(params)
  }

  const cerrar = useCallback(() => navigate(rutaCategoria(abierto?.category), { replace: true }), [navigate, abierto?.category])

  // Al buscar se mira todo el catálogo, primero lo que mejor coincide.
  const buscando = !!search.trim()
  const encontrados = useMemo(() => buscar(products, search), [products, search])
  const aproximada = buscando && encontrados.aproximada
  const filtered = encontrados.filter(p =>
    (buscando || activeCategory === 'Todos' || p.category?.toLowerCase() === activeCategory.toLowerCase())
    && (activeGender === 'Todos' || p.gender?.toLowerCase() === activeGender.toLowerCase())
    && (buscando || !zona || zonaDe(p) === zona))
  if (orden) filtered.sort((x, y) => orden === 'menor' ? x.price - y.price : y.price - x.price)

  return (
    <div className="min-h-screen pt-24 pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        <div className="mb-10">
          <h1 className="font-display text-4xl md:text-5xl text-white font-light tracking-wide">{meta.h1}</h1>
          <p className="text-white/65 mt-3 max-w-2xl">{meta.intro}</p>
          <p className="text-white/60 mt-3 text-sm">{status === 'ready' ? aproximada && filtered.length ? `No tenemos “${search.trim()}” ahora. Esto es lo más parecido:` : `${filtered.length} ${filtered.length === 1 ? 'producto encontrado' : 'productos encontrados'}` : '\u00a0'}</p>
        </div>

        {/* Search + Filter toggle */}
        <div className="flex gap-3 mb-6">
          <div className="flex-1 relative">
            <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/60" />
            <input
              type="search"
              aria-label="Buscar productos o marcas"
              autoFocus={q === ''}
              placeholder="Buscar productos o marcas..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full bg-dark-700 border border-white/10 rounded-full pl-11 pr-4 py-3 text-white placeholder:text-white/60 [&::-webkit-search-cancel-button]:hidden focus:outline-none focus:border-arena/50 text-sm"
            />
            {search && (
              <button aria-label="Borrar búsqueda" onClick={() => setSearch('')} className="absolute right-4 top-1/2 -translate-y-1/2 text-white/30 hover:text-white">
                <X size={16} />
              </button>
            )}
          </div>
          <select aria-label="Ordenar" value={orden} onChange={e => setOrden(e.target.value)} className="hidden sm:block bg-dark-700 border border-white/15 rounded-full px-4 text-sm text-white/80 focus:outline-none focus:border-arena/50">
            <option value="">{buscando ? 'Mejor resultado' : 'Más nuevos'}</option><option value="menor">Menor precio</option><option value="mayor">Mayor precio</option>
          </select>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`flex items-center gap-2 px-4 py-3 rounded-full border text-sm font-medium transition-all ${
              showFilters ? 'bg-arena text-dark-900 border-arena' : 'border-white/15 text-white/70 hover:border-arena/50 hover:text-white'
            }`}
          >
            <SlidersHorizontal size={16} />
            <span className="hidden sm:inline">Filtros</span>
          </button>
        </div>

        {/* Filters panel */}
        {showFilters && (
          <div className="bg-dark-700 border border-white/10 rounded-2xl p-5 mb-6 animate-slide-up">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <p className="text-white/50 text-xs uppercase tracking-wider mb-3">Categoría</p>
                <div className="flex flex-wrap gap-2">
                  {CATEGORIES.map(cat => (
                    <button key={cat} onClick={() => setFilter('cat', cat)}
                      className={`px-3 py-1.5 rounded-full text-sm border transition-all ${
                        activeCategory === cat && !zona
                          ? 'bg-arena text-dark-900 border-arena font-medium'
                          : 'border-white/15 text-white/70 hover:border-arena/40 hover:text-white'
                      }`}>
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-white/50 text-xs uppercase tracking-wider mb-3">Género</p>
                <div className="flex flex-wrap gap-2">
                  {GENDERS.map(g => (
                    <button key={g} onClick={() => setFilter('gender', g)}
                      className={`px-3 py-1.5 rounded-full text-sm border transition-all ${
                        activeGender === g
                          ? 'bg-arena text-dark-900 border-arena font-medium'
                          : 'border-white/15 text-white/70 hover:border-arena/40 hover:text-white'
                      }`}>
                      {g}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Category quick pills */}
        <div className="flex gap-2 overflow-x-auto scrollbar-hide mb-8 pb-1">
          {CATEGORIES.map(cat => (
            <button key={cat} onClick={() => setFilter('cat', cat)}
              className={`shrink-0 px-4 py-2 rounded-full text-sm border transition-all ${
                activeCategory === cat && !zona
                  ? 'bg-arena text-dark-900 border-arena font-medium'
                  : 'border-white/15 text-white/60 hover:border-arena/40 hover:text-white'
              }`}>
              {cat}
            </button>
          ))}
        </div>

        {/* Grid */}
        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="aspect-[3/4] rounded-2xl bg-dark-700 animate-pulse" />
            ))}
          </div>
        ) : status === 'error' ? <LoadError /> : filtered.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
            {filtered.map(product => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <div className="text-center py-20">
            <p className="text-4xl mb-4">🔍</p>
            <p className="text-white/60">{buscando ? <>No tenemos “{search.trim()}” ahora.</> : 'No encontramos productos con esos filtros.'}</p>
            {buscando && <div className="flex flex-wrap justify-center gap-3 mt-6">
              <button onClick={() => setSearch('')} className="rounded-full border border-white/20 px-5 py-3 text-sm text-white hover:border-arena">Ver todo el catálogo</button>
              <a href={`${WHATSAPP}?text=${encodeURIComponent(`Hola Aura Poty, estoy buscando ${search.trim()}. ¿Tienen?`)}`} target="_blank" rel="noopener noreferrer" className="btn-arena inline-flex items-center gap-2 text-sm"><MessageCircle size={17} /> Preguntar por WhatsApp</a>
            </div>}
          </div>
        )}
      </div>
      {producto && status === 'ready' && !abierto && <p role="alert" className="fixed bottom-24 inset-x-4 mx-auto max-w-md z-50 text-center rounded-xl bg-dark-600 border border-arena/40 text-white p-4">Ese producto ya no está disponible.</p>}
      {abierto && <ProductDetailModal key={abierto.id} product={abierto} onClose={cerrar} />}
    </div>
  )
}
