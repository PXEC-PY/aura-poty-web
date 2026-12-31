import { idaPorCalleKm } from '../datos/nucleo.js'

const redondo = (x) => (x < 10 ? Math.max(0.1, Math.round(x * 10) / 10) : Math.round(x)).toLocaleString('es-PY')

export default function Distancia({ casa, feria }) {
  const ida = idaPorCalleKm(casa, feria)
  if (ida === null) return null
  return (
    <div className="bg-nude-light rounded-xl p-3" data-prueba="distancia">
      <p className="flex flex-wrap gap-x-6 text-lg"><span>Ida: <strong>unos {redondo(ida)} km</strong></span><span>Ida y vuelta: <strong>unos {redondo(ida * 2)} km</strong></span></p>
      <p className="text-sm text-tinta-media">Es aproximado. El camino real puede ser un poco más largo o más corto.</p>
    </div>
  )
}
