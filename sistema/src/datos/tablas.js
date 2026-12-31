// Lo que viaja de cada tabla entre los aparatos y el servidor. Las mismas columnas están en servidor/api/privado/tablas.php.
export const TABLAS = {
  negocios: ['nombre', 'casa_lugar', 'casa_lat', 'casa_lng', 'creado_en', 'actualizado_en'],
  productos: ['id', 'nombre', 'marca', 'descripcion', 'precio', 'costo', 'categoria', 'genero', 'emoji', 'imagen', 'colores', 'activo', 'stock_minimo', 'creado_en', 'actualizado_en'],
  ferias: ['id', 'nombre', 'sale_de', 'lugar', 'lat', 'lng', 'fecha', 'hora', 'estado', 'personas', 'gastos_confirmados', 'abierta_en', 'cerrada_en', 'creado_en', 'actualizado_en'],
  gastos: ['id', 'feria_id', 'tipo', 'estimado', 'gastado', 'creado_en', 'actualizado_en'],
  ventas: ['id', 'feria_id', 'total', 'efectivo', 'transferencia', 'anulada_en', 'creado_en', 'actualizado_en'],
  venta_items: ['id', 'venta_id', 'producto_id', 'nombre', 'cantidad', 'precio', 'costo', 'creado_en'],
  movimientos_stock: ['id', 'producto_id', 'cantidad', 'tipo', 'motivo', 'venta_id', 'creado_en'],
}
