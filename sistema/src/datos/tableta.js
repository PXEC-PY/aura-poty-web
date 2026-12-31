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

const enBase64 = (blob) => new Promise((ok, mal) => {
  const l = new FileReader()
  l.onload = () => ok(l.result.split(',')[1])
  l.onerror = () => mal(l.error)
  l.readAsDataURL(blob)
})

export async function guardarFoto(ruta, blob) {
  const datos = await enBase64(blob)
  await Tableta.guardarFoto({ ruta, datos })
}

export async function leerFoto(ruta) {
  const r = await fetch(Capacitor.convertFileSrc(`file://${carpeta}/${ruta}`))
  return r.ok ? r.blob() : undefined
}

/** Abre el menú de Android para mandar el archivo por WhatsApp, correo, etc. */
export const compartirPdf = async (nombre, blob) => Tableta.compartirPdf({ nombre, datos: await enBase64(blob) })

export const compartirPlanilla = async (nombre, blob) => Tableta.compartirPdf({ nombre, datos: await enBase64(blob), extension: 'csv', tipo: 'text/csv', titulo: 'Guardar una copia' })

export const borrarTodo = () => Tableta.borrarTodo()
