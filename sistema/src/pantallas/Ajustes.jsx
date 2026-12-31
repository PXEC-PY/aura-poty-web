import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { borrarTodo } from '../datos/disco.js'
import { cargarPrueba } from '../datos/prueba.js'
import { useApp, usePuedeCargar } from '../estado.js'
import { fechaHora } from '../formato.js'
import { VersionNueva } from '../App.jsx'
import { ES_WEB, VERSION } from '../modo.js'
import { llamar } from '../datos/sincronizar.js'
import { Campo, Confirmar, Ventana } from '../piezas/basicas.jsx'
import Conectar from '../piezas/Conectar.jsx'
import Usuarios from './Usuarios.jsx'
import DobleClave from '../piezas/DobleClave.jsx'
import BuscarLugar from '../piezas/BuscarLugar.jsx'
import Mapa, { pedirUbicacion } from '../piezas/Mapa.jsx'

export default function Ajustes() {
  const { db, sinc, conexion, negocio, productos, hacer } = useApp()
  const [casa, setCasa] = useState({ lugar: negocio.casa_lugar || 'Casa', lat: negocio.casa_lat, lng: negocio.casa_lng })
  const puede = usePuedeCargar()
  const zona = useRef(null)
  const [cargando, setCargando] = useState(false)
  const [paso, setPaso] = useState(0)
  const aca = async () => { try { const p = await pedirUbicacion(); setCasa((c) => ({ ...c, ...p })) } catch (e) { toast.error(e.message) } }
  async function borrar() {
    await borrarTodo()
    location.reload()
  }
  return (
    <div className="max-w-2xl grid gap-5">
      <h1 className="titulo">Ajustes</h1>
      <Servidor />
      {puede && <section className="tarjeta p-5 grid gap-4">
        <h2 className="font-semibold text-lg">Desde dónde salís</h2>
        <Campo etiqueta="Nombre del lugar"><input className="campo" value={casa.lugar} onChange={(e) => setCasa({ ...casa, lugar: e.target.value })} /></Campo>
        <BuscarLugar zona={zona} para="salida" alElegir={({ lat, lng }) => setCasa((c) => ({ ...c, lat, lng }))} />
        <Mapa casa={casa} alVer={(z) => { zona.current = z }} alMarcar={(p) => setCasa((c) => ({ ...c, ...p }))} className="h-80" />
        <div className="grid sm:grid-cols-2 gap-3">
          <button type="button" className="boton-claro" onClick={aca}>Estoy acá</button>
          <button type="button" className="boton-oro" onClick={() => hacer((n) => n.guardarCasa(casa), 'Lugar guardado')}>Guardar</button>
        </div>
      </section>}
      {!ES_WEB && <><section className="tarjeta p-5">
        <h2 className="font-semibold text-lg mb-1">Pruebas</h2>
        <p className="mb-4">Los datos de prueba son inventados: 14 productos y 2 ferias terminadas. Al borrar todo, el sistema queda vacío.</p>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="boton-oro" disabled={cargando || productos.length > 0} onClick={async () => { setCargando(true); await hacer(() => cargarPrueba(db), 'Datos de prueba cargados'); setCargando(false) }}>{cargando ? 'Cargando…' : 'Cargar datos de prueba'}</button>
          <button type="button" className="boton-claro text-alerta" onClick={async () => (conexion && await sinc.hayPendientes() ? toast.error('Hay datos que todavía no se mandaron al servidor. Sincronizá primero, así no se pierde nada.', { duration: 7000 }) : setPaso(1))}>Borrar todo</button>
        </div>
        {productos.length > 0 && <p className="text-sm text-tinta-media mt-3">Para cargar los datos de prueba, el sistema tiene que estar vacío.</p>}
      </section>
      <VersionNueva />
      <p className="text-sm text-tinta-media">Versión de la app: {VERSION}</p></>}
      {paso === 1 && <Confirmar titulo="¿Borrar todo?" texto="Se borran los productos, las fotos, las ventas y las ferias de este aparato. Lo que ya está en el servidor queda ahí." si="Sí, borrar" alCerrar={() => setPaso(0)} alConfirmar={() => setPaso(2)} />}
      {paso === 2 && <Confirmar key="2" titulo="Última confirmación" texto="No se puede deshacer. ¿Borramos todo?" si="Borrar todo ahora" alCerrar={() => setPaso(0)} alConfirmar={borrar} />}
    </div>
  )
}

function Servidor() {
  const { conexion, sinc, sincronizar, sincronizando, recargar } = useApp()
  const [ventana, setVentana] = useState(null)
  const conectado = !!conexion?.token
  const [yo, setYo] = useState(null)
  const [vez, setVez] = useState(0)
  const token = conexion?.token
  const url = conexion?.url
  useEffect(() => { // Solo con internet. Sin conexión, estos botones no aparecen y listo.
    let vivo = true
    if (!token) setYo(null)
    else llamar(url, 'yo', { token }).then((x) => { if (vivo) setYo(x) }).catch(() => {})
    return () => { vivo = false }
  }, [token, url, vez])
  async function salir() {
    const pendientes = await sinc.hayPendientes()
    if (pendientes && !window.confirm(ES_WEB ? 'Hay cambios sin mandar al servidor. Si salís, se pierden. ¿Salir igual?' : 'Hay datos sin mandar al servidor. Quedan guardados en este aparato. ¿Salir igual?')) return
    await sinc.salir({ borrarDatos: ES_WEB })
    await recargar()
  }
  return (<>
    <section className="tarjeta p-5 grid gap-3">
      <h2 className="font-semibold text-lg">{ES_WEB ? 'Mi cuenta' : 'Servidor'}</h2>
      {conectado
        ? <p>Entraste como <strong>{conexion.usuario}</strong>. {conexion.ultima_vez ? `Última sincronización: ${fechaHora(conexion.ultima_vez)}.` : 'Todavía no se sincronizó.'}</p>
        : <p>Este aparato no está conectado. Todo funciona igual y queda guardado acá.</p>}
      <div className="flex flex-wrap gap-3">
        {conectado ? <>
          <button type="button" className="boton-oro" disabled={sincronizando} onClick={sincronizar}>{sincronizando ? 'Sincronizando…' : ES_WEB ? 'Actualizar' : 'Sincronizar'}</button>
          <button type="button" className="boton-claro" onClick={() => setVentana('clave')}>Cambiar contraseña</button>
          {yo && <button type="button" className="boton-claro" onClick={() => setVentana('doble')}>{yo.doble ? 'Sacar código de 6 números' : 'Activar código de 6 números'}</button>}
          <button type="button" className="boton-claro" onClick={salir}>Salir</button>
        </> : <button type="button" className="boton-oro" onClick={() => setVentana('conectar')}>Conectar</button>}
      </div>
      {ventana === 'conectar' && <Ventana titulo="Conectar con el servidor" alCerrar={() => setVentana(null)}><Conectar alTerminar={() => setVentana(null)} /></Ventana>}
      {yo?.rol === 'admin' && !yo.doble && <p className="bg-nude-light border border-gold rounded-xl p-3 text-sm">Sos administrador. Te conviene activar el código de 6 números: protege la cuenta aunque alguien sepa tu contraseña.</p>}
      {ventana === 'clave' && <CambiarClave conexion={conexion} alCerrar={() => setVentana(null)} />}
      {ventana === 'doble' && yo && <DobleClave conexion={conexion} activo={yo.doble} alCerrar={() => { setVentana(null); setVez((n) => n + 1) }} />}
    </section>
    {yo?.rol === 'admin' && <Usuarios key={vez} conexion={conexion} />}
  </>)
}

function CambiarClave({ conexion, alCerrar }) {
  const [d, setD] = useState({ actual: '', nueva: '' })
  const [ocupado, setOcupado] = useState(false)
  async function guardar(e) {
    e.preventDefault()
    setOcupado(true)
    try {
      await llamar(conexion.url, 'clave', { token: conexion.token, cuerpo: d })
      toast.success('Contraseña cambiada')
      alCerrar()
    } catch (err) { toast.error(err.message); setOcupado(false) }
  }
  return (
    <Ventana titulo="Cambiar contraseña" alCerrar={alCerrar}>
      <form className="grid gap-4" onSubmit={guardar}>
        <p>Tus otros aparatos van a tener que entrar de nuevo.</p>
        <Campo etiqueta="Contraseña actual"><input type="password" className="campo" autoComplete="current-password" value={d.actual} onChange={(e) => setD({ ...d, actual: e.target.value })} required /></Campo>
        <Campo etiqueta="Contraseña nueva (10 caracteres o más)"><input type="password" className="campo" autoComplete="new-password" minLength={10} value={d.nueva} onChange={(e) => setD({ ...d, nueva: e.target.value })} required /></Campo>
        <button type="submit" className="boton-oro" disabled={ocupado}>Guardar</button>
      </form>
    </Ventana>
  )
}
