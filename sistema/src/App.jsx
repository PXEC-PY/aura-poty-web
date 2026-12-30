import { BarChart3, House, Package, RefreshCw, Settings, ShoppingBag, Store } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Toaster } from 'react-hot-toast'
import { abrirSistema } from './datos/abrir.js'
import { useApp } from './estado.js'
import Ajustes from './pantallas/Ajustes.jsx'
import Comparar from './pantallas/Comparar.jsx'
import Ferias from './pantallas/Ferias.jsx'
import Inicio from './pantallas/Inicio.jsx'
import ModoFeria from './pantallas/ModoFeria.jsx'
import PrepararFeria from './pantallas/PrepararFeria.jsx'
import Productos from './pantallas/Productos.jsx'
import ResumenFeria from './pantallas/ResumenFeria.jsx'
import Vender from './pantallas/Vender.jsx'
import { Ventana } from './piezas/basicas.jsx'

const MENU = [['inicio', 'Inicio', House], ['vender', 'Vender', ShoppingBag], ['productos', 'Productos', Package], ['ferias', 'Ferias', Store], ['comparar', 'Comparar', BarChart3], ['ajustes', 'Ajustes', Settings]]
const PANTALLAS = { inicio: Inicio, vender: Vender, productos: Productos, ferias: Ferias, prepararFeria: PrepararFeria, resumenFeria: ResumenFeria, comparar: Comparar, ajustes: Ajustes }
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

export function BotonSincronizar({ className = 'boton-oro' }) {
  const [ver, setVer] = useState(false)
  return (
    <>
      <button type="button" className={className} onClick={() => setVer(true)}><RefreshCw size={18} className="shrink-0" /> Sincronizar con el servidor</button>
      {ver && <Ventana titulo="Todavía no hay servidor" alCerrar={() => setVer(false)}>
        <p className="mb-5">Este botón se conecta en la etapa 3. Por ahora todo queda guardado en este aparato y no se envió nada.</p>
        <button type="button" className="boton-oro w-full" onClick={() => setVer(false)}>Entendido</button>
      </Ventana>}
    </>
  )
}

export default function App() {
  const listo = useApp((s) => !!s.nucleo && !!s.negocio)
  const { nombre, ...props } = useApp((s) => s.pantalla)
  const ir = useApp((s) => s.ir)
  const pendientes = useApp((s) => s.pendientes)
  const abierta = useApp((s) => s.ferias.find((f) => f.estado === 'abierta'))
  const hayInternet = useConexion()
  const [error, setError] = useState(null)

  useEffect(() => { abrirSistema().then((x) => useApp.getState().iniciar(x)).catch((e) => { console.error(e); setError(e.message) }) }, [])

  const avisos = <Toaster position="bottom-center" containerStyle={{ bottom: 72 }} toastOptions={{ duration: 2000, style: { background: '#151413', color: '#fff', fontWeight: 500 } }} />
  if (error) return <main className="min-h-screen flex flex-col items-center justify-center p-8 text-center"><h1 className="titulo mb-3">No se pudo abrir el sistema</h1><p>{error}</p></main>
  if (!listo) return <main className="min-h-screen flex items-center justify-center"><p>Abriendo…</p></main>
  if (nombre === 'modoFeria') return <>{avisos}<ModoFeria key={props.id} {...props} /></>

  const Pantalla = PANTALLAS[nombre]
  return (
    <div className="flex min-h-screen">
      {avisos}
      <aside className="w-20 lg:w-52 shrink-0 bg-tinta text-white p-2 lg:p-3 flex flex-col gap-1.5 sticky top-0 h-screen overflow-y-auto">
        <div className="text-center my-2 lg:mb-4">
          <img src="/logo.webp" alt="" className="w-14 h-14 lg:w-24 lg:h-24 mx-auto rounded-full border-2 border-gold" />
          <p className="hidden lg:block font-display font-bold text-2xl text-gold-light mt-1">Aura Poty</p>
        </div>
        <nav className="flex flex-col gap-1.5">
          {MENU.map(([k, t, Icono]) => {
            const aca = (GRUPO[nombre] || nombre) === k
            return (
              <button type="button" key={k} onClick={() => ir(k)} aria-current={aca ? 'page' : undefined}
                className={`flex flex-col lg:flex-row items-center gap-1 lg:gap-3 min-h-14 lg:min-h-12 px-1 lg:px-3 justify-center lg:justify-start rounded-xl text-xs lg:text-base font-medium focus-visible:outline-gold-light ${aca ? 'bg-gold text-tinta' : 'hover:bg-white/10'}`}>
                <Icono size={22} /> {t}
              </button>
            )
          })}
        </nav>
        <div className="mt-auto bg-white/10 rounded-xl p-2 lg:p-3 text-xs lg:text-sm text-center lg:text-left">
          <p className="font-semibold text-gold-light">{hayInternet ? 'Con internet' : 'Sin internet'}</p>
          <p>{pendientes} {pendientes === 1 ? 'venta' : 'ventas'}<span className="hidden lg:inline"> {pendientes === 1 ? 'guardada' : 'guardadas'}</span></p>
          {hayInternet && <span className="hidden lg:block mt-2"><BotonSincronizar className="boton-oro w-full px-2 text-sm leading-tight" /></span>}
        </div>
      </aside>
      <main className="flex-1 min-w-0 p-4 lg:p-6 max-w-[1500px]">
        {abierta && (
          <button type="button" className="boton-negro w-full mb-4 justify-between" onClick={() => ir('modoFeria', { id: abierta.id })}>
            <span>{abierta.nombre} está abierta</span><span className="text-gold-light">Volver a la feria</span>
          </button>
        )}
        <Pantalla {...props} />
      </main>
    </div>
  )
}
