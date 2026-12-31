-- Borra pruebas para siempre, a pedido. Antes: copia de la base y SET @ferias, @ventas, @historial (ids separados por coma).
-- Quedan anotadas en "borrados" para que cada aparato las saque al sincronizar. No borra ventas de una feria que no estén en la lista.
START TRANSACTION;
INSERT IGNORE INTO borrados SELECT negocio_id, 'ferias', id, UTC_TIMESTAMP() FROM ferias WHERE FIND_IN_SET(id, @ferias);
INSERT IGNORE INTO borrados SELECT negocio_id, 'gastos', id, UTC_TIMESTAMP() FROM gastos WHERE FIND_IN_SET(feria_id, @ferias);
INSERT IGNORE INTO borrados SELECT negocio_id, 'ventas', id, UTC_TIMESTAMP() FROM ventas WHERE FIND_IN_SET(id, @ventas);
INSERT IGNORE INTO borrados SELECT negocio_id, 'venta_items', id, UTC_TIMESTAMP() FROM venta_items WHERE FIND_IN_SET(venta_id, @ventas);
INSERT IGNORE INTO borrados SELECT negocio_id, 'movimientos_stock', id, UTC_TIMESTAMP() FROM movimientos_stock WHERE FIND_IN_SET(venta_id, @ventas);
INSERT IGNORE INTO borrados SELECT negocio_id, 'historial', id, UTC_TIMESTAMP() FROM historial WHERE FIND_IN_SET(id, @historial);
DELETE FROM movimientos_stock WHERE FIND_IN_SET(venta_id, @ventas);
DELETE FROM venta_items WHERE FIND_IN_SET(venta_id, @ventas);
DELETE FROM ventas WHERE FIND_IN_SET(id, @ventas);
DELETE FROM gastos WHERE FIND_IN_SET(feria_id, @ferias);
DELETE FROM ferias WHERE FIND_IN_SET(id, @ferias);
DELETE FROM historial WHERE FIND_IN_SET(id, @historial);
COMMIT;
