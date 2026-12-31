import { useState } from 'react'
import { direccionApi } from '../datos/sincronizar.js'
import { EN_TABLETA } from '../datos/tableta.js'
import { useApp } from '../estado.js'
import { ES_WEB } from '../modo.js'
import { Campo } from './basicas.jsx'

const nombreAparato = () => {
  const u = navigator.userAgent
  const que = EN_TABLETA ? 'Tablet' : /iPhone|Android.*Mobile/.test(u) ? 'Teléfono' : /iPad|Android/.test(u) ? 'Tablet' : 'Computadora'
  return `${que}, ${new Date().toLocaleDateString('es-PY')}`
}

export default function Conectar({ alTerminar }) {
  const { sinc, conexion, productos, recargar, sincronizar } = useApp()
  const [d, setD] = useState({ url: conexion?.url?.replace(/api\/$/, '') || (ES_WEB ? '' : 'sistema.aurapoty.com'), usuario: conexion?.usuario || '', clave: '', codigo: '', nueva: '' })
  const [error, setError] = useState(null)
  const [otro, setOtro] = useState(null)
  const [pide, setPide] = useState({}) // lo que el servidor pidió además: código, contraseña nueva
  const [ocupado, setOcupado] = useState(false)
  const poner = (k) => (e) => { setD({ ...d, [k]: e.target.value }); setOtro(null); if (k === 'usuario' || k === 'url') setPide({}) }

  async function entrar(reemplazar) {
    setOcupado(true)
    setError(null)
    try {
      const { url, local } = ES_WEB ? { url: new URL('api/', document.baseURI).href, local: true } : direccionApi(d.url)
      if (!local && productos.some((p) => p.imagen?.startsWith('demo/'))) throw new Error('Este aparato tiene los datos de prueba. Borralos en Ajustes antes de conectarlo al servidor de verdad.')
      await sinc.conectar({ url, usuario: d.usuario, clave: d.clave, codigo: d.codigo, nueva: d.nueva, aparato: nombreAparato(), tipo: ES_WEB ? 'consulta' : 'vende', reemplazar })
      await recargar()
      alTerminar?.()
      await sincronizar()
    } catch (e) {
      if (e.tipo === 'codigo') setD((x) => ({ ...x, codigo: '' }))
      if (e.tipo === 'otro_aparato') setOtro(e.message)
      else if (e.estado === 409 && e.tipo) setPide((x) => ({ ...x, [e.tipo]: e.message }))
      else setError(e.message)
    }
    setOcupado(false)
  }
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); entrar(!!otro) }}>
      {!ES_WEB && <Campo etiqueta="Dirección del servidor"><input className="campo" inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="sistema.midominio.com" value={d.url} onChange={poner('url')} required /></Campo>}
      <Campo etiqueta="Usuario"><input className="campo" autoCapitalize="none" autoCorrect="off" autoComplete="username" value={d.usuario} onChange={poner('usuario')} required /></Campo>
      <Campo etiqueta="Contraseña"><input type="password" className="campo" autoComplete="current-password" value={d.clave} onChange={poner('clave')} required /></Campo>
      {pide.codigo && <Campo etiqueta={pide.codigo}><input className="campo tabular-nums" inputMode="numeric" autoComplete="one-time-code" maxLength={7} autoFocus value={d.codigo} onChange={poner('codigo')} required /></Campo>}
      {pide.nueva && <Campo etiqueta={`${pide.nueva} (10 caracteres o más)`}><input type="password" className="campo" autoComplete="new-password" minLength={10} autoFocus value={d.nueva} onChange={poner('nueva')} required /></Campo>}
      {error && <p role="alert" className="text-alerta font-medium">{error}</p>}
      {otro && <p role="alert" className="bg-nude-light border border-gold rounded-xl p-3">{otro} Si seguís, ese aparato deja de poder mandar ventas hasta que vuelva a entrar.</p>}
      <button type="submit" className="boton-oro" disabled={ocupado}>{ocupado ? 'Entrando…' : otro ? 'Vender desde este aparato' : 'Entrar'}</button>
    </form>
  )
}
