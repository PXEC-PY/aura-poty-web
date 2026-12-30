// Conexión a SQLite. Las pantallas y las reglas usan solo consultar() y transaccion(),
// así en la etapa 2 se cambia esta pieza por el SQLite nativo de Android sin tocar el resto.
//
// guardar(bytes) deja la base en disco. Una transacción recién se da por buena cuando
// guardar() terminó: si falla, se vuelve a la última copia buena y se avisa el error.
export function crearConexion(SQL, bytes, guardar = async () => {}) {
  let buenos = bytes || null
  let base = abrir(buenos)
  let cola = Promise.resolve()

  function abrir(b) {
    const nueva = b ? new SQL.Database(b) : new SQL.Database()
    nueva.run('PRAGMA foreign_keys = ON')
    return nueva
  }

  function leer(sql, params = []) {
    const st = base.prepare(sql)
    try {
      st.bind(params)
      const filas = []
      while (st.step()) filas.push(st.getAsObject())
      return filas
    } finally {
      st.free()
    }
  }

  // Todo pasa de a uno, en orden, para que dos toques seguidos no se mezclen.
  function enFila(tarea) {
    const turno = cola.then(tarea)
    cola = turno.catch(() => {})
    return turno
  }

  return {
    consultar: (sql, params) => enFila(async () => leer(sql, params)),

    transaccion: (fn) => enFila(async () => {
      base.run('BEGIN')
      let resultado
      try {
        resultado = await fn({
          consultar: async (sql, params) => leer(sql, params),
          ejecutar: async (sql, params = []) => { base.run(sql, params) },
        })
        base.run('COMMIT')
      } catch (e) {
        base.run('ROLLBACK')
        throw e
      }
      const nuevos = base.export()
      base.run('PRAGMA foreign_keys = ON') // export() lo apaga
      try {
        await guardar(nuevos)
        buenos = nuevos
      } catch (e) {
        base.close()
        base = abrir(buenos)
        throw new Error('No se pudo guardar en el disco. La última acción no quedó registrada.', { cause: e })
      }
      return resultado
    }),
  }
}
