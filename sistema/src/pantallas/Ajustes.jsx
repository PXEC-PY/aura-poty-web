import { useState } from 'react'
import toast from 'react-hot-toast'
import { borrarTodo } from '../datos/disco.js'
import { cargarPrueba } from '../datos/prueba.js'
import { useApp, useVenta } from '../estado.js'
import { Campo, Confirmar } from '../piezas/basicas.jsx'
import Mapa, { pedirUbicacion } from '../piezas/Mapa.jsx'

export default function Ajustes() {
  const { db, negocio, productos, hacer } = useApp()
  const [casa, setCasa] = useState({ lugar: negocio.casa_lugar || 'Casa', lat: negocio.casa_lat, lng: negocio.casa_lng })
  const [cargando, setCargando] = useState(false)
  const [paso, setPaso] = useState(0)
  const aca = async () => { try { const p = await pedirUbicacion(); setCasa((c) => ({ ...c, ...p })) } catch (e) { toast.error(e.message) } }
  async function borrar() {
    await borrarTodo()
    useVenta.setState({ ventas: {} })
    location.reload()
  }
  return (
    <div className="max-w-2xl grid gap-5">
      <h1 className="titulo">Ajustes</h1>
      <section className="tarjeta p-5 grid gap-4">
        <h2 className="font-semibold text-lg">Desde dónde salís</h2>
        <Campo etiqueta="Nombre del lugar"><input className="campo" value={casa.lugar} onChange={(e) => setCasa({ ...casa, lugar: e.target.value })} /></Campo>
        <Mapa casa={casa} alMarcar={(p) => setCasa((c) => ({ ...c, ...p }))} />
        <div className="grid sm:grid-cols-2 gap-3">
          <button type="button" className="boton-claro" onClick={aca}>Estoy acá</button>
          <button type="button" className="boton-oro" onClick={() => hacer((n) => n.guardarCasa(casa), 'Lugar guardado')}>Guardar</button>
        </div>
      </section>
      <section className="tarjeta p-5">
        <h2 className="font-semibold text-lg mb-1">Pruebas</h2>
        <p className="mb-4">Los datos de prueba son inventados: 14 productos y 2 ferias terminadas. Al borrar todo, el sistema queda vacío.</p>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="boton-oro" disabled={cargando || productos.length > 0} onClick={async () => { setCargando(true); await hacer(() => cargarPrueba(db), 'Datos de prueba cargados'); setCargando(false) }}>{cargando ? 'Cargando…' : 'Cargar datos de prueba'}</button>
          <button type="button" className="boton-claro text-alerta" onClick={() => setPaso(1)}>Borrar todo</button>
        </div>
        {productos.length > 0 && <p className="text-sm text-tinta-media mt-3">Para cargar los datos de prueba, el sistema tiene que estar vacío.</p>}
      </section>
      {paso === 1 && <Confirmar titulo="¿Borrar todo?" texto="Se borran los productos, las fotos, las ventas y las ferias de este aparato." si="Sí, borrar" alCerrar={() => setPaso(0)} alConfirmar={() => setPaso(2)} />}
      {paso === 2 && <Confirmar key="2" titulo="Última confirmación" texto="No se puede deshacer. ¿Borramos todo?" si="Borrar todo ahora" alCerrar={() => setPaso(0)} alConfirmar={borrar} />}
    </div>
  )
}
