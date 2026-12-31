import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import toast from 'react-hot-toast'
import { recorteDe } from '../../lib/portada'
import { useCartStore } from '../../store/useCartStore'

const QUIETO = matchMedia('(prefers-reduced-motion: reduce)')

/** El producto flotando en su luz. Cambia solo, y se puede elegir cuál mirar. */
export default function Escena({ productos }) {
  const [n, setN] = useState(0)
  const [pausa, setPausa] = useState(QUIETO.matches)
  const addItem = useCartStore(s => s.addItem)
  const p = productos[n % (productos.length || 1)]
  useEffect(() => {
    if (pausa || productos.length < 2) return
    const t = setInterval(() => document.hidden || setN(x => (x + 1) % productos.length), 5000)
    return () => clearInterval(t)
  }, [pausa, productos.length])
  // Las demás se piden después de la primera, así al cambiar ya están.
  useEffect(() => { if (productos.length) setTimeout(() => productos.forEach(x => { new Image().src = recorteDe(x)?.src || x.image_url }), 1200) }, [productos])

  const r = recorteDe(p)
  return (
    <div className="escena relative w-full max-w-[620px] mx-auto" style={{ '--luz': r?.luz || '#ff9dbb' }} onPointerEnter={(e) => e.pointerType === 'mouse' && setPausa(true)} onPointerLeave={(e) => e.pointerType === 'mouse' && setPausa(QUIETO.matches)}>
      <div className="relative aspect-square max-w-[300px] sm:max-w-none sm:max-h-[62vh] mx-auto">
        <div className="resplandor absolute -inset-[14%]" />
        <div className="halo absolute inset-[3%] rounded-full" />
        <div className="halo absolute inset-[11%] rounded-full opacity-40 [animation-direction:reverse]" />
        {p && (
          <Link key={p.id} to={p.url} aria-label={`Ver ${p.name}`} className="entra absolute inset-[9%] flex items-center justify-center">
            {r
              ? <img src={r.src} alt={p.name} fetchPriority="high" className="animate-float w-full h-full object-contain drop-shadow-[0_28px_30px_rgba(8,2,12,0.55)]" />
              : <span className="foto block w-[86%] aspect-square rounded-full overflow-hidden"><img src={p.image_url} alt={p.name} className="w-full h-full object-cover" /></span>}
          </Link>
        )}
      </div>

      <div className="relative glass rounded-3xl p-3 sm:p-4 -mt-8 mx-auto max-w-md min-h-[84px] flex items-center gap-3">
        {p && <>
          <Link to={p.url} className="flex-1 min-w-0 pl-1">
            <p className="text-white font-medium leading-snug line-clamp-2">{p.name}</p>
            <p className="text-white/70 text-sm mt-0.5">{p.brand && `${p.brand.replace(/\.$/, '')}, `}<span className="text-rosa font-semibold">Gs. {p.price.toLocaleString('es-PY')}</span></p>
          </Link>
          <button type="button" aria-label={`Agregar ${p.name} al carrito`} onClick={() => (addItem(p, null) ? toast.success(`${p.name} agregado`) : toast.error('No queda más stock de este producto'))}
            className="btn-rosa !px-4 inline-flex items-center gap-1.5 text-sm shrink-0"><Plus size={18} /> Agregar</button>
        </>}
      </div>

      <div className="relative flex justify-center gap-2 mt-4 min-h-[52px]" role="group" aria-label="Elegir producto">
        {productos.map((x, i) => {
          const rx = recorteDe(x)
          return (
            <button key={x.id} type="button" aria-label={x.name} aria-pressed={x === p} onClick={() => { setN(i); setPausa(true) }}
              className={`w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-2xl p-1.5 border transition-colors ${x === p ? 'border-rosa bg-rosa/20' : 'border-white/10 bg-white/5 hover:border-white/40'}`}>
              <img src={rx?.src || x.image_url} alt="" className="w-full h-full object-contain rounded-lg" />
            </button>
          )
        })}
      </div>
    </div>
  )
}
