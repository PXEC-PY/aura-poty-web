import { BarChart3, BookImage, History, House, Package, RefreshCw, Settings, ShoppingBag, Store, Zap } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Toaster } from 'react-hot-toast'
import { App as Aparato } from '@capacitor/app'
import { abrirSistema } from './datos/abrir.js'
import { EN_TABLETA } from './datos/tableta.js'
import { useApp } from './estado.js'
import Ajustes from './pantallas/Ajustes.jsx'
import Catalogo from './pantallas/Catalogo.jsx'
import Comparar from './pantallas/Comparar.jsx'
import Ferias from './pantallas/Ferias.jsx'
import Historial from './pantallas/Historial.jsx'
import Inicio from './pantallas/Inicio.jsx'
import ModoFeria from './pantallas/ModoFeria.jsx'
import Ofertas from './pantallas/Ofertas.jsx'
import PrepararFeria from './pantallas/PrepararFeria.jsx'
import Productos from './pantallas/Productos.jsx'
import ResumenFeria from './pantallas/ResumenFeria.jsx'
import Vender from './pantallas/Vender.jsx'
import { ES_WEB, publico } from './modo.js'
import { Ventana } from './piezas/basicas.jsx'
import Conectar from './piezas/Conectar.jsx'

const MENU = [['inicio', 'Inicio', House], ['vender', 'Vender', ShoppingBag], ['productos', 'Productos', Package], ['ofertas', 'Ofertas', Zap, 'Ofertas relámpago'], ['ferias', 'Ferias', Store], ['comparar', 'Comparar', BarChart3], ['catalogo', 'Catálogo', BookImage], ['historial', 'Historial', History], ['ajustes', 'Ajustes', Settings]]
const PANTALLAS = { inicio: Inicio, vender: Vender, productos: Productos, ofertas: Ofertas, ferias: Ferias, prepararFeria: PrepararFeria, resumenFeria: ResumenFeria, comparar: Comparar, catalogo: Catalogo, historial: Historial, ajustes: Ajustes }
const GRUPO = { prepararFeria: 'ferias', resumenFeria: 'ferias' }

export function useConexion() {
  const [hay, setHay] = useState(navigator.onLine)
  useEffect(() => {
    const f = () => setHay(navigator.onLine)
    window.addEventListener('online', f)
    window.addEventListener('offline', f)
    return () => { window.removeEventListener('online', f); window.removeEventListener('offline', f) }
  }, [])
  return hay
}

/** Avance de la sincronización en la tablet, con lo que falta. */
function Avance() {
  const avance = useApp((s) => s.avance)
  const [, latir] = useState(0)
  const enMarcha = !!avance && !avance.listo && !avance.error
  useEffect(() => {
    if (!enMarcha) return
    const x = setInterval(() => latir((n) => n + 1), 500)
    return () => clearInterval(x)
  }, [enMarcha])
  if (!avance) return null
  const cerrar = () => useApp.setState({ avance: null })
  const { parte, texto, desde, error, listo, mandadas, quedan } = avance
  const paso = (Date.now() - desde) / 1000
  const falta = parte > 0.05 && paso > 2 ? (paso / parte) * (1 - parte) : null
  return (
    <Ventana titulo={listo ? 'Listo, quedó sincronizado' : error ? 'No se pudo terminar' : 'Sincronizando con el servidor'} alCerrar={enMarcha ? () => {} : cerrar}>
      {listo ? <>
        <p className="text-lg mb-5">{mandadas ? `Se ${mandadas === 1 ? 'mandó 1 venta' : `mandaron ${mandadas} ventas`}. ` : ''}{quedan ? 'Mientras tanto hubo cambios nuevos: sincronizá otra vez para mandarlos.' : 'Todo lo de esta tablet ya está también en el servidor.'}</p>
        <VersionNueva />
        <button type="button" className="boton-oro w-full min-h-14" onClick={cerrar}>Cerrar</button>
      </> : error ? <>
        <p role="alert" className="text-lg font-medium mb-2">{error}</p>
        <p className="mb-5">Todo sigue guardado en esta tablet. Podés probar ahora o más tarde.</p>
        <div className="grid sm:grid-cols-2 gap-3"><button type="button" className="boton-claro" onClick={cerrar}>Más tarde</button><button type="button" className="boton-oro" onClick={() => useApp.getState().sincronizar()}>Probar de nuevo</button></div>
      </> : <>
        <div role="progressbar" aria-label="Avance" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(parte * 100)} className="h-5 rounded-full bg-nude-light border border-nude-linea overflow-hidden"><div className="h-full bg-gold transition-[width] duration-500" style={{ width: `${Math.max(3, parte * 100)}%` }} /></div>
        <p className="flex justify-between gap-3 mt-3 text-lg"><span>{texto}</span><strong className="tabular-nums">{Math.round(parte * 100)} %</strong></p>
        <p className="text-tinta-media mt-1">{falta === null ? 'Calculando cuánto falta…' : falta < 5 ? 'Faltan unos segundos.' : falta < 90 ? `Faltan unos ${Math.ceil(falta / 5) * 5} segundos.` : `Faltan unos ${Math.ceil(falta / 60)} minutos.`} No cierres la app.</p>
      </>}
    </Ventana>
  )
}

export function VersionNueva() {
  const nueva = useApp((s) => s.versionNueva)
  const abierta = useApp((s) => s.ferias.some((f) => f.estado === 'abierta'))
  if (!nueva || abierta) return null
  return (
    <div className="border-2 border-gold bg-nude-light rounded-xl p-4 mb-4">
      <p className="mb-3"><strong>Hay una versión nueva de la app ({nueva.version}).</strong> Se instala encima, sin borrar la que tenés, y no se pierde nada.</p>
      <a className="boton-claro bg-white" href={nueva.url} target="_blank" rel="noreferrer">Descargar la versión nueva</a>
    </div>
  )
}

export function BotonSincronizar({ className = 'boton-oro', alTocar }) {
  const { conexion, sincronizando, sincronizar } = useApp()
  const [ver, setVer] = useState(false)
  return (
    <>
      <button type="button" className={className} disabled={sincronizando} onClick={() => { if (!conexion?.token) return setVer(true); alTocar?.(); sincronizar() }}>
        <RefreshCw size={18} className={`shrink-0 ${sincronizando ? 'animate-spin' : ''}`} /> {sincronizando ? 'Sincronizando…' : ES_WEB ? 'Actualizar' : 'Sincronizar con el servidor'}
      </button>
      {ver && <Ventana titulo="Conectar con el servidor" alCerrar={() => setVer(false)}><Conectar alTerminar={() => { setVer(false); alTocar?.() }} /></Ventana>}
    </>
  )
}

// Botón "atrás" de la tablet: cierra la ventana abierta, vuelve a Inicio o deja la app en segundo plano.
if (EN_TABLETA) Aparato.addListener('backButton', () => {
  const { pantalla, ir } = useApp.getState()
  if (document.querySelector('[role="dialog"]')) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  else if (['inicio', 'modoFeria'].includes(pantalla.nombre)) Aparato.minimizeApp()
  else ir('inicio')
})

export default function App() {
  const listo = useApp((s) => !!s.nucleo && !!s.negocio)
  const { nombre, ...props } = useApp((s) => s.pantalla)
  const ir = useApp((s) => s.ir)
  const pendientes = useApp((s) => s.pendientes)
  const rol = useApp((s) => s.rol)
  const menu = MENU.filter(([k]) => !ES_WEB || rol === 'admin' || !['vender', 'ofertas'].includes(k)) // En la web, quien solo consulta no vende.
  const abierta = useApp((s) => s.ferias.find((f) => f.estado === 'abierta'))
  const conectado = useApp((s) => !!s.conexion?.token)
  const porMandar = useApp((s) => ES_WEB && s.porMandar && !s.sincronizando)
  const cambios = useApp((s) => s.porMandar && !!s.conexion)
  const hayInternet = useConexion()
  const [error, setError] = useState(null)

  useEffect(() => { abrirSistema().then((x) => useApp.getState().iniciar(x)).catch((e) => { console.error(e); setError(e.message) }) }, [])

  useEffect(() => {
    if (!porMandar) return
    const f = (e) => e.preventDefault()
    window.addEventListener('beforeunload', f)
    return () => window.removeEventListener('beforeunload', f)
  }, [porMandar])

  const avisos = <>{!ES_WEB && <Avance />}<Toaster position="bottom-center" containerClassName="print:hidden" containerStyle={{ bottom: 72 }} toastOptions={{ duration: 2000, style: { background: '#151413', color: '#fff', fontWeight: 500 } }} /></>
  if (error) return <main className="min-h-screen flex flex-col items-center justify-center p-8 text-center"><h1 className="titulo mb-3">No se pudo abrir el sistema</h1><p>{error}</p></main>
  if (!listo) return <main className="min-h-screen flex items-center justify-center"><p>Abriendo…</p></main>
  if (ES_WEB && !conectado) return (
    <>{avisos}<main className="min-h-screen flex items-center justify-center p-4"><div className="tarjeta p-6 w-full max-w-sm">
      <img src={publico('logo.webp')} alt="" className="w-24 h-24 mx-auto rounded-full border-2 border-gold" /><h1 className="titulo text-center mt-2 mb-4">Aura Poty</h1><Conectar />
    </div></main></>
  )
  if (nombre === 'modoFeria') return <>{avisos}<ModoFeria key={props.id} {...props} /></>

  const Pantalla = PANTALLAS[nombre]
  const ancho = nombre !== 'vender' // Al vender, el menú queda en íconos y entran más productos.
  return (
    <div className="flex min-h-screen pb-[calc(4.5rem+var(--abajo))] sm:pb-0 print:block">
      {avisos}
      <aside className={`print:hidden fixed inset-x-0 bottom-0 z-20 sm:z-auto sm:sticky sm:inset-x-auto sm:bottom-auto sm:top-[var(--arriba)] sm:h-[calc(100vh-var(--arriba))] sm:w-20 ${ancho ? 'lg:w-52 lg:p-3' : ''} shrink-0 bg-tinta text-white p-1 sm:p-2 pb-[calc(.25rem+var(--abajo))] sm:pb-[calc(.5rem+var(--abajo))] flex flex-col gap-1.5 sm:overflow-y-auto`}>
        <div className={`hidden sm:block text-center my-2 ${ancho ? 'lg:mb-4' : ''}`}>
          <img src={publico('logo.webp')} alt="" className={`w-14 h-14 ${ancho ? 'lg:w-24 lg:h-24' : ''} mx-auto rounded-full border-2 border-gold`} />
          {ancho && <p className="hidden lg:block font-display font-bold text-2xl text-gold-light mt-1">Aura Poty</p>}
        </div>
        <nav className="flex overflow-x-auto sm:overflow-visible sm:flex-col gap-0.5 sm:gap-1.5">
          {menu.map(([k, t, Icono, largo]) => {
            const aca = (GRUPO[nombre] || nombre) === k
            return (
              <button type="button" key={k} onClick={() => ir(k)} aria-current={aca ? 'page' : undefined}
                className={`flex-1 min-w-[3.4rem] sm:min-w-0 flex flex-col items-center gap-1 min-h-14 px-0.5 sm:px-1 justify-center rounded-xl text-[10px] sm:text-xs font-medium ${ancho ? 'lg:flex-row lg:gap-3 lg:min-h-12 lg:px-3 lg:justify-start lg:text-base' : ''} focus-visible:outline-gold-light ${aca ? 'bg-gold text-tinta' : 'hover:bg-white/10'}`}>
                <Icono size={22} className="shrink-0" /> {largo && ancho ? <><span className="lg:hidden">{t}</span><span className="hidden lg:inline text-left leading-tight">{largo}</span></> : t}
              </button>
            )
          })}
        </nav>
        <div className={`hidden sm:block mt-auto bg-white/10 rounded-xl p-1.5 text-[11px] leading-tight text-center break-words ${ancho ? 'lg:p-3 lg:text-sm lg:text-left' : ''}`}>
          <p className="font-semibold text-gold-light">{hayInternet ? 'Con internet' : 'Sin internet'}</p>
          {!ES_WEB && <p>{pendientes ? `${pendientes} ${pendientes === 1 ? 'venta' : 'ventas'} sin sincronizar` : cambios ? 'Hay cambios sin sincronizar' : 'Ventas al día'}</p>}
          {hayInternet && ancho && <span className="hidden lg:block mt-2"><BotonSincronizar className="boton-oro w-full px-2 text-sm leading-tight" /></span>}
        </div>
      </aside>
      <main className={`flex-1 min-w-0 p-4 print:p-0 ${ancho ? 'lg:p-6 max-w-[1500px]' : 'sm:p-3'}`}>
        {abierta && !ES_WEB && (
          <button type="button" className="boton-negro w-full mb-4 justify-between" onClick={() => ir('modoFeria', { id: abierta.id })}>
            <span>{abierta.nombre} está abierta</span><span className="text-gold-light">Volver a la feria</span>
          </button>
        )}
        {porMandar && <div role="alert" className="tarjeta p-4 mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <p className="font-medium">Hay cambios sin mandar al servidor. Quedaron guardados en este aparato.</p>
          <button type="button" className="boton-oro" onClick={() => useApp.getState().sincronizar()}>Mandar ahora</button>
        </div>}
        {!ES_WEB && pendientes > 0 && !abierta && nombre === 'inicio' && <div role="status" className="border-2 border-gold bg-nude-light rounded-2xl p-5 mb-4 flex flex-wrap items-center justify-between gap-4">
          <p className="text-lg"><strong>{pendientes === 1 ? 'Hay 1 venta' : `Hay ${pendientes} ventas`} solo en esta tablet.</strong><br />Con internet, tocá Sincronizar.</p><BotonSincronizar className="boton-oro min-h-14 text-lg" />
        </div>}
        <Pantalla {...props} />
      </main>
    </div>
  )
}
