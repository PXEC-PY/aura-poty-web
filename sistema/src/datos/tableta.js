// En la tablet: SQLite de Android y fotos como archivos, a través de TabletaPlugin.java.
// Ofrece lo mismo que sqlite.js y disco.js, que se usan en el navegador.
import { Capacitor, registerPlugin } from '@capacitor/core'
import { crearFila } from './sqlite.js'

export const EN_TABLETA = Capacitor.isNativePlatform()
const Tableta = registerPlugin('Tableta')
let carpeta

export async function abrirBase(puente = Tableta) {
  carpeta = (await puente.abrir()).carpeta
  const enFila = crearFila()
  const limpiar = (params = []) => params.map((p) => p ?? null)
  const consultar = async (sql, params) => (await puente.consultar({ sql, params: limpiar(params) })).filas
  const ejecutar = async (sql, params) => { await puente.ejecutar({ sql, params: limpiar(params) }) }
  return {
    consultar: (sql, params) => enFila(() => consultar(sql, params)),
    transaccion: (fn) => enFila(async () => {
      await puente.empezar()
      let resultado
      try {
        resultado = await fn({ consultar, ejecutar })
      } catch (e) {
        await puente.deshacer()
        throw e
      }
      try {
        await puente.confirmar()
      } catch (e) {
        await puente.deshacer()
        throw new Error('No se pudo guardar en la tablet. La última acción no quedó registrada.', { cause: e })
      }
      return resultado
    }),
  }
}

export async function guardarFoto(ruta, blob) {
  const datos = await new Promise((ok, mal) => {
    const l = new FileReader()
    l.onload = () => ok(l.result.split(',')[1])
    l.onerror = () => mal(l.error)
    l.readAsDataURL(blob)
  })
  await Tableta.guardarFoto({ ruta, datos })
}

export async function leerFoto(ruta) {
  const r = await fetch(Capacitor.convertFileSrc(`file://${carpeta}/${ruta}`))
  return r.ok ? r.blob() : undefined
}

export const borrarTodo = () => Tableta.borrarTodo()
