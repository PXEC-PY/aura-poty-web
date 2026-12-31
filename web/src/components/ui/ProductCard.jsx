import { ShoppingCart, Heart, Bell } from 'lucide-react'
import { useState } from 'react'
import { avisame } from '../../lib/constants'
import { useCartStore } from '../../store/useCartStore'
import { useFavoritesStore } from '../../store/useFavoritesStore'
import toast from 'react-hot-toast'
import ProductDetailModal from './ProductDetailModal'

export default function ProductCard({ product }) {
  const addItem = useCartStore(s => s.addItem)
  const toggleFavorite = useFavoritesStore(s => s.toggleFavorite)
  const isFav = useFavoritesStore(s => s.isFavorite(product.id))
  const variants = product.variants || []
  const soldOut = !(product.stock > 0)
  const hasMainImage = !!product.image_url

  // null = imagen principal del producto
  const [selectedVariant, setSelectedVariant] = useState(null)
  const [showDetail, setShowDetail] = useState(false)

  // La imagen principal siempre es el default (null = sin variante)
  const displayImage = selectedVariant?.image_url || product.image_url

  // Mostrar swatches solo si hay 2+ opciones de color en total
  // (imagen principal + 1 variante, o 2+ variantes sin imagen principal)
  const totalColorOptions = variants.length + (hasMainImage && variants.length > 0 ? 1 : 0)
  const showSwatches = totalColorOptions >= 2

  const handleSelectVariant = (e, variant) => {
    e.stopPropagation()
    setSelectedVariant(variant) // null = volver a la imagen principal
  }

  const handleAddToCart = (e) => {
    e.stopPropagation()
    // La portada muestra todos juntos: para elegir cuál, se abre el producto.
    if (variants.length && !selectedVariant && !product.main_option) return setShowDetail(true)
    if (!addItem(product, selectedVariant)) return toast.error('No queda más stock de este producto')
    const label = selectedVariant?.title || selectedVariant?.color_name
    toast.success(`${product.name}${label ? ` — ${label}` : ''} agregado`, {
      style: { background: '#282522', color: '#fff', border: '1px solid #dcc7a3' },
      iconTheme: { primary: '#dcc7a3', secondary: '#282522' },
    })
  }

  const displayName = selectedVariant?.title || product.name
  const displaySub = selectedVariant && !selectedVariant.title ? selectedVariant.color_name : product.main_option || null

  return (
    <>
      <div className="bg-dark-700 border border-white/10 rounded-2xl md:rounded-3xl overflow-hidden group hover:border-arena/40 transition-all duration-300 flex flex-col">

        {/* Imagen — click abre modal */}
        <div
          className="foto relative aspect-square overflow-hidden cursor-pointer shrink-0"
          onClick={() => setShowDetail(true)}
        >
          {displayImage ? (
            <img
              key={displayImage}
              src={displayImage}
              alt={displayName}
              loading="lazy"
              decoding="async"
              className={`${soldOut ? 'opacity-50 ' : ''}w-full h-full object-cover group-hover:scale-105 transition-transform duration-500`}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-4xl group-hover:scale-110 transition-transform duration-300">
              {product.emoji || '✨'}
            </div>
          )}

          {(soldOut || product.stock <= 3) && (
            <span className={`absolute top-2.5 left-2.5 text-xs font-medium px-2.5 py-1 rounded-full ${soldOut ? 'bg-dark-900/85 text-white' : 'bg-arena text-dark-900'}`}>
              {soldOut ? 'Agotado' : product.stock === 1 ? 'Queda 1' : `Quedan ${product.stock}`}
            </span>
          )}
          {product.normal_price && <span className="absolute bottom-2.5 left-2.5 text-xs font-bold px-2.5 py-1 rounded-full bg-arena text-dark-900">-{Math.round((1 - product.price / product.normal_price) * 100)}%</span>}
          <button
            onClick={(e) => { e.stopPropagation(); toggleFavorite(product) }}
            className={`absolute bottom-2 right-2 p-2.5 rounded-full backdrop-blur-sm border transition-all duration-200 active:scale-95 ${
              isFav
                ? 'bg-rose-500/20 text-rose-400 border-rose-500/30'
                : 'bg-dark-900/60 text-white/80 border-white/10 hover:text-rose-400 hover:border-rose-500/30 hover:bg-rose-500/10'
            }`}
            aria-label={isFav ? 'Quitar de favoritos' : 'Agregar a favoritos'}
          >
            <Heart size={16} fill={isFav ? 'currentColor' : 'none'} />
          </button>
        </div>

        {/* Info */}
        <div className="p-3 sm:p-4 flex flex-col flex-1 gap-2">
          <div>
            <h3 className="text-white font-medium text-sm md:text-base leading-snug line-clamp-2 group-hover:text-arena transition-colors">
              <a href={product.url} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); setShowDetail(true) }}>{displayName}</a>
            </h3>
            {displaySub && <p className="text-white/40 text-xs mt-0.5">{displaySub}</p>}
            {product.brand && <p className="text-white/60 text-xs mt-0.5">{product.brand}</p>}
          </div>

          {/* Swatches — solo si hay 2+ opciones de color */}
          {showSwatches && (
            <div className="flex gap-2 flex-wrap" onClick={e => e.stopPropagation()}>

              {/* Swatch de imagen principal (si existe + hay variantes) */}
              {hasMainImage && variants.length > 0 && (
                <button
                  onClick={(e) => handleSelectVariant(e, null)}
                  title={product.main_option || 'Todos'}
                  className={`w-6 h-6 rounded-md overflow-hidden transition-all duration-150 ${
                    selectedVariant === null
                      ? 'ring-2 ring-arena ring-offset-1 ring-offset-dark-700 scale-110'
                      : 'ring-1 ring-white/20 hover:ring-white/50 hover:scale-105'
                  }`}
                >
                  <img src={product.image_url} alt="Principal" className="w-full h-full object-cover" />
                </button>
              )}

              {/* Swatches de variantes */}
              {variants.slice(0, 7).map(v => {
                const isSelected = selectedVariant?.color_name === v.color_name
                return (
                  <button
                    key={v.id || v.color_name}
                    onClick={(e) => handleSelectVariant(e, v)}
                    title={v.color_name}
                    className={`w-6 h-6 rounded-md transition-all duration-150 overflow-hidden ${
                      isSelected
                        ? 'ring-2 ring-arena ring-offset-1 ring-offset-dark-700 scale-110'
                        : 'ring-1 ring-white/20 hover:ring-white/50 hover:scale-105'
                    }`}
                  >
                    {v.image_url ? (
                      <img src={v.image_url} alt={v.color_name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full" style={{ backgroundColor: v.color_hex }} />
                    )}
                  </button>
                )
              })}
              {variants.length > 7 && (
                <span className="text-white/30 text-xs self-center">+{variants.length - 7}</span>
              )}
            </div>
          )}

          {/* Precio + botón */}
          <div className="flex items-center justify-between gap-2 mt-auto pt-1">
            <span className="text-arena font-bold text-base sm:text-lg leading-none">
              Gs. {product.price?.toLocaleString('es-PY')}
              {product.normal_price && <s className="block text-white/60 text-xs font-normal mt-1.5">Gs. {product.normal_price.toLocaleString('es-PY')}</s>}
            </span>
          </div>

          {soldOut ? (
            <a href={avisame(displayName)} target="_blank" rel="noopener noreferrer" className="w-full flex items-center justify-center gap-2 border border-white/25 hover:border-arena text-white/85 hover:text-arena text-xs font-semibold py-3 rounded-xl transition-colors">
              <Bell size={14} className="shrink-0" /> <span>Avisame<span className="hidden sm:inline"> cuando vuelva</span></span>
            </a>
          ) : <button
            onClick={handleAddToCart}
            className="w-full flex items-center justify-center gap-2 bg-arena/10 hover:bg-arena border border-arena/30 hover:border-arena text-arena hover:text-dark-900 text-xs font-semibold py-3 rounded-xl transition-all duration-200 active:scale-95"
          >
            <ShoppingCart size={14} />
            Agregar al carrito
          </button>}
        </div>
      </div>

      {showDetail && (
        <ProductDetailModal
          product={product}
          initialVariant={selectedVariant}
          onClose={() => setShowDetail(false)}
        />
      )}
    </>
  )
}
