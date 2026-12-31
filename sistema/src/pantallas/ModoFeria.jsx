import { Eye, EyeOff } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useApp, useVenta } from '../estado.js'
import { gs } from '../formato.js'
import { publico } from '../modo.js'
import { Confirmar } from '../piezas/basicas.jsx'
import Caja from '../piezas/Caja.jsx'
import Vendidos from '../piezas/Vendidos.jsx'

export default function ModoFeria({ id }) {
  const { nucleo, hacer, ir } = useApp()
  const f = useApp((s) => s.ferias.find((x) => x.id === id))
  const oculta = useVenta((s) => s.ocultarGanancia)
  const pendiente = useVenta((s) => s.ventas[id]?.items.length > 0)
  const [ventas, setVentas] = useState([])
  const [paso, setPaso] = useState(0)
  const cargar = useCallback(() => { nucleo.ventasDeFeria(id).then(setVentas) }, [nucleo, id])
  useEffect(cargar, [cargar])
  const unidades = `${f.unidades} ${f.unidades === 1 ? 'producto' : 'productos'}`

  return (
    <main className="p-3 pb-28 max-w-[1700px] mx-auto" style={{ '--pie': '3.75rem' }}>
      <Caja logo={<h1 className="shrink-0"><img src={publico('logo.webp')} alt={`Aura Poty, ${f.nombre}`} className="w-14 h-14 rounded-full border-2 border-gold" /></h1>} lugar={id} feriaId={id} alVender={cargar} />
      <section className="tarjeta p-5 mt-8"><h2 className="font-semibold text-lg mb-1">Vendidos en esta feria</h2><Vendidos ventas={ventas} alCambiar={cargar} /></section>
      <div className="flex flex-wrap gap-3 mt-6">
        <button type="button" className="boton-negro flex-1 min-h-14 text-lg" onClick={() => setPaso(1)}>Terminar feria</button>
        <button type="button" className="boton-claro min-h-14" onClick={() => ir('inicio')}>Ir al menú sin terminar</button>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 bg-tinta text-white pl-4 pr-2 py-1 flex items-center gap-2" role="status" style={{ paddingBottom: 'calc(.25rem + var(--abajo))' }}>
        <div className="tabular-nums flex flex-wrap gap-x-6"><p>Vendidos: <strong data-prueba="vendidos">{f.unidades}</strong></p><p>Ganancia: <strong className="text-gold-light" data-prueba="ganancia">{oculta ? '•••' : gs(f.gananciaProductos)}</strong></p></div>
        <button type="button" aria-label={oculta ? 'Mostrar ganancia' : 'Ocultar ganancia'} className="p-3 rounded-lg focus-visible:outline-gold-light" onClick={() => useVenta.getState().alternarGanancia()}>{oculta ? <Eye /> : <EyeOff />}</button>
      </div>

      {paso === 1 && <Confirmar titulo="¿Seguro que querés terminar la feria?" texto={`${f.nombre}: ${unidades}, ${gs(f.ventas)} en ventas.${pendiente ? ' Ojo: hay una venta sin confirmar, que no se va a guardar.' : ''}`}
        si="Sí, terminar" no="No, seguir vendiendo" alCerrar={() => setPaso(0)} alConfirmar={() => setPaso(2)} />}
      {paso === 2 && <Confirmar key="2" titulo="Última confirmación" texto="Después de terminar no se pueden agregar ni borrar ventas de esta feria."
        si="Terminar la feria" no="Volver a vender" alCerrar={() => setPaso(0)}
        alConfirmar={async () => { if (await hacer((n) => n.terminarFeria(id))) { useVenta.getState().vaciar(id); ir('resumenFeria', { id, cargarGastos: true }) } else setPaso(0) }} />}
    </main>
  )
}
