// Esquema SQLite. Reglas del proyecto:
// - negocio_id en todas las tablas.
// - Guaraníes enteros (INTEGER), sin decimales.
// - El stock NO se guarda como número: es la suma de movimientos_stock.
// - sincronizado = 0 marca lo que falta mandar al servidor.
import { TABLAS } from './tablas.js'

// Al tocar algo que ya estaba en el servidor se guarda cómo estaba antes. Así el servidor sabe qué dato cambió este
// aparato y puede juntarlo con lo que cambió el otro, en vez de pisarlo.
const recordar = ['negocios', 'productos', 'ferias', 'gastos'].map((t) => `CREATE TRIGGER IF NOT EXISTS ${t}_antes AFTER UPDATE ON ${t}
  WHEN OLD.sincronizado = 1 AND NEW.sincronizado = 0 BEGIN
    DELETE FROM antes WHERE tabla = '${t}' AND id = OLD.${t === 'negocios' ? 'negocio_id' : 'id'};
    INSERT INTO antes (tabla, id, datos) VALUES ('${t}', OLD.${t === 'negocios' ? 'negocio_id' : 'id'}, json_object(${TABLAS[t].map((c) => `'${c}', OLD.${c}`).join(', ')}));
  END`)

export const ESQUEMA = [
  `CREATE TABLE IF NOT EXISTS negocios (
    negocio_id TEXT PRIMARY KEY,
    nombre TEXT NOT NULL,
    casa_lugar TEXT,
    casa_lat REAL,
    casa_lng REAL,
    creado_en TEXT NOT NULL,
    actualizado_en TEXT NOT NULL,
    sincronizado INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS productos (
    id TEXT PRIMARY KEY,
    negocio_id TEXT NOT NULL REFERENCES negocios(negocio_id),
    nombre TEXT NOT NULL,
    marca TEXT,
    descripcion TEXT,
    precio INTEGER NOT NULL CHECK (typeof(precio) = 'integer' AND precio >= 0),
    costo INTEGER NOT NULL CHECK (typeof(costo) = 'integer' AND costo >= 0),
    categoria TEXT NOT NULL,
    genero TEXT NOT NULL CHECK (genero IN ('femenino', 'masculino', 'unisex')),
    emoji TEXT,
    imagen TEXT,
    colores TEXT NOT NULL DEFAULT '[]',
    activo INTEGER NOT NULL DEFAULT 1,
    stock_minimo INTEGER NOT NULL DEFAULT 0 CHECK (typeof(stock_minimo) = 'integer' AND stock_minimo >= 0),
    creado_en TEXT NOT NULL,
    actualizado_en TEXT NOT NULL,
    sincronizado INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS ferias (
    id TEXT PRIMARY KEY,
    negocio_id TEXT NOT NULL REFERENCES negocios(negocio_id),
    nombre TEXT NOT NULL,
    sale_de TEXT,
    lugar TEXT,
    lat REAL,
    lng REAL,
    fecha TEXT NOT NULL,
    hora TEXT,
    estado TEXT NOT NULL CHECK (estado IN ('preparada', 'abierta', 'cerrada')),
    personas INTEGER,
    gastos_confirmados INTEGER NOT NULL DEFAULT 0,
    abierta_en TEXT,
    cerrada_en TEXT,
    creado_en TEXT NOT NULL,
    actualizado_en TEXT NOT NULL,
    sincronizado INTEGER NOT NULL DEFAULT 0
  )`,
  // Una sola feria abierta a la vez por negocio.
  `CREATE UNIQUE INDEX IF NOT EXISTS una_feria_abierta ON ferias (negocio_id) WHERE estado = 'abierta'`,
  `CREATE TABLE IF NOT EXISTS gastos (
    id TEXT PRIMARY KEY,
    negocio_id TEXT NOT NULL REFERENCES negocios(negocio_id),
    feria_id TEXT NOT NULL REFERENCES ferias(id),
    tipo TEXT NOT NULL CHECK (tipo IN ('combustible', 'comida', 'stand', 'otros')),
    estimado INTEGER NOT NULL DEFAULT 0 CHECK (typeof(estimado) = 'integer' AND estimado >= 0),
    gastado INTEGER CHECK (gastado IS NULL OR (typeof(gastado) = 'integer' AND gastado >= 0)),
    creado_en TEXT NOT NULL,
    actualizado_en TEXT NOT NULL,
    sincronizado INTEGER NOT NULL DEFAULT 0,
    UNIQUE (feria_id, tipo)
  )`,
  `CREATE TABLE IF NOT EXISTS ventas (
    id TEXT PRIMARY KEY,
    negocio_id TEXT NOT NULL REFERENCES negocios(negocio_id),
    feria_id TEXT REFERENCES ferias(id),
    total INTEGER NOT NULL CHECK (typeof(total) = 'integer' AND total >= 0),
    efectivo INTEGER NOT NULL CHECK (typeof(efectivo) = 'integer' AND efectivo >= 0),
    transferencia INTEGER NOT NULL CHECK (typeof(transferencia) = 'integer' AND transferencia >= 0),
    anulada_en TEXT,
    creado_en TEXT NOT NULL,
    actualizado_en TEXT NOT NULL,
    sincronizado INTEGER NOT NULL DEFAULT 0,
    CHECK (efectivo + transferencia = total)
  )`,
  // nombre, precio y costo quedan copiados: si después cambian, las ventas viejas no se alteran.
  `CREATE TABLE IF NOT EXISTS venta_items (
    id TEXT PRIMARY KEY,
    negocio_id TEXT NOT NULL REFERENCES negocios(negocio_id),
    venta_id TEXT NOT NULL REFERENCES ventas(id),
    producto_id TEXT NOT NULL REFERENCES productos(id),
    nombre TEXT NOT NULL,
    cantidad INTEGER NOT NULL CHECK (typeof(cantidad) = 'integer' AND cantidad > 0),
    precio INTEGER NOT NULL CHECK (typeof(precio) = 'integer' AND precio >= 0),
    costo INTEGER NOT NULL CHECK (typeof(costo) = 'integer' AND costo >= 0),
    creado_en TEXT NOT NULL,
    sincronizado INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS movimientos_stock (
    id TEXT PRIMARY KEY,
    negocio_id TEXT NOT NULL REFERENCES negocios(negocio_id),
    producto_id TEXT NOT NULL REFERENCES productos(id),
    cantidad INTEGER NOT NULL CHECK (typeof(cantidad) = 'integer' AND cantidad <> 0),
    tipo TEXT NOT NULL CHECK (tipo IN ('inicial', 'compra', 'venta', 'anulacion', 'ajuste')),
    motivo TEXT,
    venta_id TEXT REFERENCES ventas(id),
    creado_en TEXT NOT NULL,
    sincronizado INTEGER NOT NULL DEFAULT 0
  )`,
  // Con qué servidor habla este aparato y hasta dónde ya recibió (posicion).
  `CREATE TABLE IF NOT EXISTS conexion (
    negocio_id TEXT PRIMARY KEY REFERENCES negocios(negocio_id),
    url TEXT NOT NULL,
    servidor_id TEXT NOT NULL,
    token TEXT,
    usuario TEXT NOT NULL,
    posicion INTEGER NOT NULL DEFAULT 0,
    ultima_vez TEXT
  )`,
  // Ventas a medio armar, una por lugar. Solo de este aparato: no se sincronizan.
  // Se borran en la misma transacción que guarda la venta, así un cierre de golpe nunca revive una venta ya hecha.
  `CREATE TABLE IF NOT EXISTS borradores (
    lugar TEXT PRIMARY KEY,
    negocio_id TEXT NOT NULL REFERENCES negocios(negocio_id),
    datos TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS antes (tabla TEXT NOT NULL, id TEXT NOT NULL, datos TEXT NOT NULL, PRIMARY KEY (tabla, id))`,
  // Acciones de administrador hechas sin internet, y lo último que se supo del servidor. Ver panel.js.
  `CREATE TABLE IF NOT EXISTS cola (clave TEXT PRIMARY KEY, negocio_id TEXT NOT NULL, id TEXT NOT NULL, accion TEXT NOT NULL, datos TEXT NOT NULL, creado_en TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS guardado (clave TEXT PRIMARY KEY, negocio_id TEXT NOT NULL, datos TEXT NOT NULL)`,
  // Qué se mandó en cada sincronización y cómo salió. Ver historial.js. "aparato" vacío: este mismo.
  `CREATE TABLE IF NOT EXISTS historial (id TEXT PRIMARY KEY, negocio_id TEXT NOT NULL, aparato TEXT, usuario TEXT, empezo_en TEXT NOT NULL, termino_en TEXT,
    estado TEXT NOT NULL, mensaje TEXT, detalle TEXT NOT NULL, sincronizado INTEGER NOT NULL DEFAULT 0)`,
  ...recordar,
  `CREATE INDEX IF NOT EXISTS mov_producto ON movimientos_stock (producto_id)`,
  `CREATE INDEX IF NOT EXISTS items_venta ON venta_items (venta_id)`,
  `CREATE INDEX IF NOT EXISTS items_producto ON venta_items (producto_id)`,
  `CREATE INDEX IF NOT EXISTS ventas_feria ON ventas (feria_id)`,
  `CREATE INDEX IF NOT EXISTS ventas_fecha ON ventas (creado_en)`,
]
