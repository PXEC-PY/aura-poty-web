// Código de 6 números al entrar, con Google Authenticator o una app parecida.
import qrcode from 'qrcode-generator'
import { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { llamar } from '../datos/sincronizar.js'
import { Campo, Ventana } from './basicas.jsx'

function Qr({ texto }) {
  const { n, camino } = useMemo(() => {
    const q = qrcode(0, 'M')
    q.addData(texto)
    q.make()
    const lado = q.getModuleCount()
    let c = ''
    for (let y = 0; y < lado; y++) for (let x = 0; x < lado; x++) if (q.isDark(y, x)) c += `M${x + 4} ${y + 4}h1v1h-1z`
    return { n: lado + 8, camino: c }
  }, [texto])
  return <svg viewBox={`0 0 ${n} ${n}`} className="w-56 h-56 mx-auto" role="img" aria-label="Código QR para la app de códigos" shapeRendering="crispEdges"><rect width={n} height={n} fill="#fff" /><path d={camino} /></svg>
}

export default function DobleClave({ conexion, activo, alCerrar }) {
  const [clave, setClave] = useState('')
  const [alta, setAlta] = useState(null)
  const [codigo, setCodigo] = useState('')
  const [error, setError] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const pedir = (accion, cuerpo) => llamar(conexion.url, accion, { token: conexion.token, cuerpo: { mi_clave: clave, ...cuerpo } })
  async function seguir(e) {
    e.preventDefault()
    setOcupado(true)
    setError(null)
    try {
      if (activo) { await pedir('doble_sacar'); toast.success('Código desactivado'); return alCerrar() }
      if (!alta) setAlta(await pedir('doble_empezar'))
      else { await pedir('doble_confirmar', { secreto: alta.secreto, codigo }); toast.success('Código activado'); return alCerrar() }
    } catch (err) { setError(err.message) }
    setOcupado(false)
  }
  return (
    <Ventana titulo={activo ? 'Sacar el código de 6 números' : 'Código de 6 números'} alCerrar={alCerrar}>
      <form className="grid gap-4" onSubmit={seguir}>
        {activo ? <p>Vas a entrar solo con tu contraseña, que es menos seguro.</p> : !alta
          ? <p>Aunque alguien sepa tu contraseña, no puede entrar sin el código que aparece en tu teléfono. Antes instalá Google Authenticator o una app parecida.</p>
          : <><p>Escaneá esto con la app y escribí el código que te muestra.</p><Qr texto={alta.enlace} /><p className="text-sm">Si no podés escanear, <a className="underline" href={alta.enlace}>abrila en este teléfono</a> o cargá esta clave a mano: <span className="font-mono break-all select-all" data-prueba="secreto">{alta.secreto}</span></p></>}
        {!alta && <Campo etiqueta="Tu contraseña"><input type="password" className="campo" autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} required /></Campo>}
        {alta && <Campo etiqueta="Código de 6 números"><input className="campo tabular-nums" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={codigo} onChange={(e) => setCodigo(e.target.value)} required /></Campo>}
        {error && <p role="alert" className="text-alerta font-medium">{error}</p>}
        <button type="submit" className="boton-oro" disabled={ocupado}>{activo ? 'Sacar' : alta ? 'Activar' : 'Seguir'}</button>
      </form>
    </Ventana>
  )
}
