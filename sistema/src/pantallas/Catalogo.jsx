import { useMemo, useState } from 'react'
import { useApp } from '../estado.js'
import { gs } from '../formato.js'
import { publico } from '../modo.js'
import { Campo, Foto, Vacio } from '../piezas/basicas.jsx'

const COLUMNAS = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3' }

// Se guarda como PDF con el cuadro de impresión del navegador.
export default function Catalogo() {
  const productos = useApp((s) => s.productos)
  const [porFila, setPorFila] = useState(2)
  const [categoria, setCategoria] = useState('Todos')
  const [conPrecio, setConPrecio] = useState(true)
  const [soloStock, setSoloStock] = useState(true)
  const categorias = useMemo(() => ['Todos', ...new Set(productos.map((p) => p.categoria))], [productos])
  const lista = productos.filter((p) => p.activo && (!soloStock || p.stock > 0) && (categoria === 'Todos' || p.categoria === categoria))
  return (
    <>
      <section className="print:hidden">
        <h1 className="titulo mb-4">Catálogo en PDF</h1>
        <div className="tarjeta p-5 mb-6 grid gap-4 max-w-2xl">
          <div>
            <p className="etiqueta">Fotos por fila</p>
            <div className="grid grid-cols-3 gap-2">{[1, 2, 3].map((n) => <button type="button" key={n} aria-pressed={porFila === n} onClick={() => setPorFila(n)} className={`min-h-12 rounded-xl border-2 font-medium ${porFila === n ? 'border-gold-tinta bg-nude-light' : 'border-nude-linea'}`}>{n}</button>)}</div>
          </div>
          <Campo etiqueta="Categoría"><select className="campo" value={categoria} onChange={(e) => setCategoria(e.target.value)}>{categorias.map((c) => <option key={c}>{c}</option>)}</select></Campo>
          <label className="flex items-center gap-3 min-h-11"><input type="checkbox" className="w-6 h-6 accent-gold-tinta" checked={conPrecio} onChange={(e) => setConPrecio(e.target.checked)} /> Mostrar precios</label>
          <label className="flex items-center gap-3 min-h-11"><input type="checkbox" className="w-6 h-6 accent-gold-tinta" checked={soloStock} onChange={(e) => setSoloStock(e.target.checked)} /> Solo lo que hay en stock</label>
          <button type="button" className="boton-oro" disabled={!lista.length} onClick={() => window.print()}>Guardar como PDF</button>
          <p className="text-sm text-tinta-media">En el cuadro que se abre, elegí “Guardar como PDF”. Entran {lista.length} productos.</p>
        </div>
      </section>
      {!lista.length && <Vacio>No hay productos para mostrar.</Vacio>}
      <section className="hoja bg-white p-6 max-w-[210mm]">
        <header className="text-center mb-6"><img src={publico('logo.webp')} alt="" className="w-24 h-24 mx-auto rounded-full border-2 border-gold" /><p className="titulo mt-2">Aura Poty</p></header>
        <div className={`grid gap-5 ${COLUMNAS[porFila]}`}>
          {lista.map((p) => (
            <figure key={p.id} className="break-inside-avoid text-center">
              <Foto producto={p} className="w-full aspect-square rounded-xl" />
              <figcaption className="mt-2"><strong className="block leading-tight">{p.nombre}</strong>{p.marca && <span className="block text-sm text-tinta-media">{p.marca}</span>}{conPrecio && <span className="font-semibold text-gold-tinta">{gs(p.precio)}</span>}</figcaption>
            </figure>
          ))}
        </div>
      </section>
    </>
  )
}
