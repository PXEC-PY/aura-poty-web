import { useProductsStore } from '../../store/useProductsStore'

export default function LoadError() {
  const cargar = useProductsStore(s => s.cargar)
  return (
    <div className="text-center py-20" role="alert">
      <p className="text-white/60 mb-5">No pudimos cargar los productos. Revisá tu conexión.</p>
      <button onClick={() => cargar(true)} className="btn-arena text-sm">Probar de nuevo</button>
    </div>
  )
}
