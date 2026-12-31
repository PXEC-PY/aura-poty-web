import { useEffect, useState } from 'react'
import { useConexion } from '../App.jsx'
import { idaPorCalleKm } from '../datos/nucleo.js'
import { buscarCamino, caminoGuardado, encendido } from '../servicios-mapa.js'

const redondo = (x) => (x < 10 ? Math.max(0.1, Math.round(x * 10) / 10) : Math.round(x)).toLocaleString('es-PY')

// Camino real por la calle. Sin internet, o si el servicio no responde, queda null y se usa el cálculo aproximado.
export function useCamino(casa, feria) {
  const hayInternet = useConexion()
  const [x, setX] = useState(null)
  const [a, b, c, d] = [casa?.lat, casa?.lng, feria?.lat, feria?.lng]
  const k = [a, b, c, d].join()
  useEffect(() => {
    if (a == null || c == null || !hayInternet || !encendido('camino') || caminoGuardado(casa, feria)) return
    let chau = false
    const t = setTimeout(() => buscarCamino({ lat: a, lng: b }, { lat: c, lng: d }).then((r) => { if (!chau) setX({ ...r, k }) }).catch(() => {}), 700)
    return () => { chau = true; clearTimeout(t) }
  }, [k, hayInternet]) // eslint-disable-line react-hooks/exhaustive-deps
  const [guardado, setGuardado] = useState({})
  if (guardado.k !== k) setGuardado({ k, r: caminoGuardado(casa, feria) })
  return x?.k === k ? x : guardado.k === k ? guardado.r : null
}

export default function Distancia({ casa, feria, camino }) {
  const ida = camino?.km ?? idaPorCalleKm(casa, feria)
  if (ida === null) return null
  return (
    <div className="bg-nude-light rounded-xl p-3" data-prueba="distancia" data-camino={camino ? 'real' : 'aproximado'}>
      <p className="flex flex-wrap gap-x-6 text-lg"><span>Ida: <strong>unos {redondo(ida)} km</strong></span><span>Ida y vuelta: <strong>unos {redondo(ida * 2)} km</strong></span></p>
      <p className="text-sm text-tinta-media">{camino ? `Por la calle, en auto. Son unos ${Math.max(1, camino.minutos)} minutos de ida sin tráfico.` : 'Es aproximado. El camino real puede ser un poco más largo o más corto.'}</p>
    </div>
  )
}
