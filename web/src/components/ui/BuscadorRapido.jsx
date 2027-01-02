import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Search } from 'lucide-react'
import { buscar } from '../../lib/buscar'

const CUANTOS = 5

// El buscador de la portada: muestra los productos mientras se escribe.
export default function BuscadorRapido({ products }) {
  const navigate = useNavigate()
  const [texto, setTexto] = useState('')
  const [abierto, setAbierto] = useState(false)
  const q = texto.trim()
  const lista = useMemo(() => (q.length > 1 ? buscar(products, q) : []), [products, q])
  const ver = abierto && lista.length > 0
  const todos = `/catalogo${q ? `?q=${encodeURIComponent(q)}` : ''}`

  // En el teléfono el teclado tapa media pantalla: el buscador sube para que se vean los resultados.
  const alEnfocar = (e) => { setAbierto(true); if (window.innerWidth < 1024) e.currentTarget.form.scrollIntoView({ behavior: 'smooth', block: 'start' }) }

  return (
    <form role="search" className="relative z-20 scroll-mt-24 max-w-lg mx-auto lg:mx-0" onSubmit={(e) => { e.preventDefault(); navigate(todos) }}
      onKeyDown={(e) => { if (e.key === 'Escape') setAbierto(false) }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setAbierto(false) }}>
      <div className="relative">
        <Search size={20} className="absolute left-5 top-1/2 -translate-y-1/2 text-white/60" />
        <input type="search" aria-label="Buscar productos o marcas" autoComplete="off" placeholder="Gloss, crema, rubor…" value={texto} onFocus={alEnfocar} onChange={(e) => { setTexto(e.target.value); setAbierto(true) }}
          className="w-full rounded-full bg-white/[0.07] border border-white/20 pl-12 pr-32 py-3.5 md:py-4 text-white placeholder:text-white/60 focus:outline-none focus:border-arena [&::-webkit-search-cancel-button]:hidden" />
        <button type="submit" className="btn-arena absolute right-1.5 top-1.5 bottom-1.5 !py-0">Buscar</button>
      </div>
      {ver && (
        <div onMouseDown={(e) => e.preventDefault()} className="absolute inset-x-0 top-full mt-2 rounded-3xl bg-dark-800 border border-white/15 shadow-2xl overflow-hidden text-left">
          {lista.aproximada && <p className="px-5 pt-3 text-xs text-white/60">Lo más parecido que tenemos</p>}
          <ul>
            {lista.slice(0, CUANTOS).map((p) => (
              <li key={p.id}><Link to={p.url} className="flex items-center gap-3 px-3 py-2 hover:bg-white/10 focus:bg-white/10 focus:outline-none">
                {p.image_url ? <img src={p.image_url} alt="" className="w-12 h-12 rounded-xl object-cover shrink-0" /> : <span className="w-12 h-12 rounded-xl bg-dark-600 flex items-center justify-center shrink-0">{p.emoji}</span>}
                <span className="min-w-0 flex-1 text-sm text-white leading-snug line-clamp-2">{p.name}</span>
                <span className="text-arena text-sm font-semibold shrink-0 pr-1">Gs. {p.price?.toLocaleString('es-PY')}</span>
              </Link></li>
            ))}
          </ul>
          {lista.length > CUANTOS && !lista.aproximada && <Link to={todos} className="block text-center py-3 text-sm text-arena border-t border-white/10 hover:bg-white/5">Ver los {lista.length} productos</Link>}
        </div>
      )}
    </form>
  )
}
