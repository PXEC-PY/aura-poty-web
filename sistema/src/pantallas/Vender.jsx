import { useCallback, useEffect, useState } from 'react'
import { useApp } from '../estado.js'
import Caja from '../piezas/Caja.jsx'
import Vendidos from '../piezas/Vendidos.jsx'

export default function Vender() {
  const nucleo = useApp((s) => s.nucleo)
  const [ventas, setVentas] = useState([])
  const cargar = useCallback(() => {
    const a = new Date(); a.setHours(0, 0, 0, 0)
    const b = new Date(a); b.setDate(b.getDate() + 1)
    nucleo.ventasSinFeria(a.toISOString(), b.toISOString()).then(setVentas)
  }, [nucleo])
  useEffect(cargar, [cargar])
  return (
    <>
      <h1 className="titulo mb-3">Nueva venta <span className="font-sans font-normal text-base text-tinta-media">fuera de una feria</span></h1>
      <Caja lugar="tienda" alVender={cargar} />
      <section className="tarjeta p-5 mt-6"><h2 className="font-semibold text-lg mb-1">Vendido hoy</h2><Vendidos ventas={ventas} alCambiar={cargar} /></section>
    </>
  )
}
