// Administrar usuarios, aparatos conectados y ver quién entró. Solo en la web y solo para administradores.
import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { llamar } from '../datos/sincronizar.js'
import { fechaHora } from '../formato.js'
import { Campo, Ventana } from '../piezas/basicas.jsx'

const ROL = { admin: 'Administrador', vende: 'Vendedor', consulta: 'Solo consulta' }
const EXPLICA = { admin: 'Hace todo, también manejar usuarios.', vende: 'Vende con la tablet y mira la web.', consulta: 'Solo mira la web. No puede vender.' }
const TITULO = { nuevo: 'Nuevo usuario', rol: 'Cambiar permiso', clave: 'Dar contraseña temporal', doble: 'Sacar el código de 6 números', sacar: 'Sacar usuario', volver: 'Volver a habilitar' }
const TEXTO = {
  clave: 'La contraseña que tiene deja de servir y se cierran sus aparatos. Le pasás una temporal y, al entrar, elige la suya.',
  doble: 'Va a poder entrar solo con la contraseña. Sirve si perdió el teléfono con la app de códigos.',
  sacar: 'No va a poder entrar más y se cierran sus aparatos. Las ventas que cargó quedan.',
  volver: 'Va a poder entrar de nuevo con la contraseña que tenía.',
}

export default function Usuarios({ conexion }) {
  const [d, setD] = useState(null)
  const [error, setError] = useState(null)
  const [accion, setAccion] = useState(null)
  const cargar = useCallback(() => llamar(conexion.url, 'administrar', { token: conexion.token }).then((x) => { setD(x); setError(null) }).catch((e) => setError(e.message)), [conexion.url, conexion.token])
  useEffect(() => { cargar() }, [cargar])

  async function cerrar(a) {
    try { await llamar(conexion.url, 'aparato_cerrar', { token: conexion.token, cuerpo: { id: a.id } }); toast.success('Aparato cerrado') } catch (e) { toast.error(e.message) }
    cargar()
  }
  if (!d) return <section className="tarjeta p-5"><h2 className="font-semibold text-lg">Usuarios</h2><p>{error || 'Cargando…'}</p></section>
  return (
    <>
      <section className="tarjeta p-5">
        <div className="flex items-center justify-between gap-3 mb-2"><h2 className="font-semibold text-lg">Usuarios</h2><button type="button" className="boton-oro" onClick={() => setAccion({ que: 'nuevo' })}>Nuevo usuario</button></div>
        <ul>{d.usuarios.map((u) => (
          <li key={u.id} className="py-3 border-t border-nude-light first:border-t-0">
            <p><strong className={u.activo ? '' : 'line-through font-normal'}>{u.usuario}</strong>{u.id === d.yo && ' (vos)'}</p>
            <p className="text-sm text-tinta-media">{[u.activo ? ROL[u.rol] : 'Sin acceso', u.clave_temporal ? 'todavía no eligió su contraseña' : null, u.doble ? 'con código de 6 números' : null].filter(Boolean).join(', ')}</p>
            {u.id !== d.yo && <div className="flex flex-wrap gap-x-4">
              {(u.activo ? ['rol', 'clave', ...(u.doble ? ['doble'] : []), 'sacar'] : ['volver']).map((que) => <button type="button" key={que} className={`underline min-h-11 ${que === 'sacar' ? 'text-alerta' : ''}`} onClick={() => setAccion({ que, u })}>{{ rol: 'Permiso', clave: 'Contraseña', doble: 'Sacar código', sacar: 'Sacar', volver: 'Habilitar' }[que]}</button>)}
            </div>}
          </li>
        ))}</ul>
      </section>
      <section className="tarjeta p-5">
        <h2 className="font-semibold text-lg">Aparatos conectados</h2>
        <p className="text-sm text-tinta-media mb-1">Si se pierde uno, cerralo acá. Lo que ya tenía guardado no se borra del aparato.</p>
        <ul>{d.aparatos.map((a) => (
          <li key={a.id} className="linea">
            <span><strong>{a.aparato}</strong>{a.este ? ' (este)' : ''}<span className="block text-sm text-tinta-media">{a.usuario}, {a.tipo === 'vende' ? 'vende' : 'consulta'}. Último uso: {fechaHora(a.usado_en)}</span></span>
            {!a.este && <button type="button" className="boton-claro shrink-0" onClick={() => cerrar(a)}>Cerrar</button>}
          </li>
        ))}</ul>
      </section>
      <details className="tarjeta p-5"><summary className="font-semibold text-lg cursor-pointer">Quién entró y qué cambió</summary>
        <ul className="mt-2 text-sm">{d.registro.map((r) => <li key={r.id} className="py-2 border-t border-nude-light"><strong>{r.usuario}</strong>: {r.que}<span className="block text-tinta-media">{fechaHora(r.creado_en)}, desde {r.ip}</span></li>)}</ul>
      </details>
      {accion && <Accion {...accion} conexion={conexion} alCerrar={() => { setAccion(null); cargar() }} />}
    </>
  )
}

function Accion({ que, u, conexion, alCerrar }) {
  const [d, setD] = useState({ usuario: '', rol: u?.rol || 'consulta', mi_clave: '' })
  const [error, setError] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const [dada, setDada] = useState(null)
  async function guardar(e) {
    e.preventDefault()
    setOcupado(true)
    setError(null)
    try {
      const r = await llamar(conexion.url, que === 'nuevo' ? 'usuario_nuevo' : 'usuario_cambiar', { token: conexion.token, cuerpo: que === 'nuevo' ? d : { que, id: u.id, rol: d.rol, mi_clave: d.mi_clave } })
      if (r.clave) setDada({ usuario: r.usuario || u.usuario, clave: r.clave })
      else { toast.success('Listo'); alCerrar() }
    } catch (err) { setError(err.message) }
    setOcupado(false)
  }
  if (dada) return (
    <Ventana titulo="Contraseña temporal" alCerrar={alCerrar}>
      <p className="mb-3">Pasale estos datos a la persona. Al entrar por primera vez, va a elegir su propia contraseña. Esta no se vuelve a mostrar.</p>
      <p className="bg-nude-light rounded-xl p-4 mb-4 select-all">Usuario: <strong>{dada.usuario}</strong><br />Contraseña: <strong className="tabular-nums" data-prueba="temporal">{dada.clave}</strong></p>
      <button type="button" className="boton-oro w-full" onClick={alCerrar}>Ya la anoté</button>
    </Ventana>
  )
  return (
    <Ventana titulo={TITULO[que]} alCerrar={alCerrar}>
      <form className="grid gap-4" onSubmit={guardar}>
        {u && <p>Usuario: <strong>{u.usuario}</strong></p>}
        {TEXTO[que] && <p>{TEXTO[que]}</p>}
        {que === 'nuevo' && <Campo etiqueta="Usuario (sin espacios ni acentos)"><input className="campo" autoCapitalize="none" autoComplete="off" value={d.usuario} onChange={(e) => setD({ ...d, usuario: e.target.value })} required /></Campo>}
        {(que === 'nuevo' || que === 'rol') && <fieldset className="grid gap-2"><legend className="etiqueta">Qué puede hacer</legend>
          {Object.keys(ROL).map((k) => <label key={k} className={`flex items-start gap-3 rounded-xl border-2 p-3 ${d.rol === k ? 'border-gold-tinta bg-nude-light' : 'border-nude-linea'}`}><input type="radio" name="rol" className="w-5 h-5 mt-0.5 accent-gold-tinta" checked={d.rol === k} onChange={() => setD({ ...d, rol: k })} /><span><strong>{ROL[k]}</strong><span className="block text-sm">{EXPLICA[k]}</span></span></label>)}
        </fieldset>}
        <Campo etiqueta="Tu contraseña, para confirmar"><input type="password" className="campo" autoComplete="current-password" value={d.mi_clave} onChange={(e) => setD({ ...d, mi_clave: e.target.value })} required /></Campo>
        {error && <p role="alert" className="text-alerta font-medium">{error}</p>}
        <button type="submit" className="boton-oro" disabled={ocupado}>{que === 'nuevo' ? 'Crear' : 'Confirmar'}</button>
      </form>
    </Ventana>
  )
}
