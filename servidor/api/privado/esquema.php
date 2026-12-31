<?php
// Tablas del servidor. Mismas reglas que la app (sistema/src/datos/esquema.js):
// - negocio_id en todas, y dentro de cada clave: un negocio nunca puede tocar datos de otro.
// - Guaraníes enteros. El stock no se guarda: es la suma de movimientos_stock.
// - cambio: número que crece con cada modificación. Los aparatos piden "todo lo posterior a N".
declare(strict_types=1);

$fin = ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
$id = 'CHAR(36) CHARACTER SET ascii COLLATE ascii_bin';
$neg = "negocio_id $id NOT NULL";
$instante = 'VARCHAR(30) CHARACTER SET ascii COLLATE ascii_bin';
$fechas = "creado_en $instante NOT NULL, actualizado_en $instante NOT NULL";
$cambio = 'cambio BIGINT NOT NULL, PRIMARY KEY (negocio_id, id), KEY por_cambio (negocio_id, cambio)';

return [
    "CREATE TABLE IF NOT EXISTS negocios (
        $neg PRIMARY KEY, nombre VARCHAR(120) NOT NULL,
        casa_lugar VARCHAR(200), casa_lat DOUBLE, casa_lng DOUBLE,
        $fechas, cambio BIGINT NOT NULL, ultimo_cambio BIGINT NOT NULL DEFAULT 0 $fin",

    "CREATE TABLE IF NOT EXISTS usuarios (
        id $id PRIMARY KEY, $neg, usuario VARCHAR(60) NOT NULL UNIQUE, clave VARCHAR(255) NOT NULL,
        rol ENUM('admin', 'vende', 'consulta') NOT NULL, activo TINYINT NOT NULL DEFAULT 1, clave_temporal TINYINT NOT NULL DEFAULT 0,
        temporal_vence DATETIME NULL, doble_clave VARCHAR(160) NULL, doble_paso BIGINT NOT NULL DEFAULT 0,
        creado_en DATETIME NOT NULL,
        FOREIGN KEY (negocio_id) REFERENCES negocios (negocio_id) $fin",

    // Del token se guarda solo la huella: si alguien lee la base, no puede entrar con ella.
    "CREATE TABLE IF NOT EXISTS sesiones (
        huella CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY, id $id NOT NULL UNIQUE, $neg, usuario_id $id NOT NULL,
        tipo ENUM('vende', 'consulta') NOT NULL, aparato VARCHAR(120) NOT NULL,
        creado_en DATETIME NOT NULL, usado_en DATETIME NOT NULL,
        KEY por_negocio (negocio_id, tipo),
        FOREIGN KEY (usuario_id) REFERENCES usuarios (id) $fin",

    "CREATE TABLE IF NOT EXISTS intentos (
        id BIGINT AUTO_INCREMENT PRIMARY KEY, negocio_id $id NULL, ip VARCHAR(45) NOT NULL, usuario VARCHAR(60) NOT NULL,
        creado_en DATETIME NOT NULL, KEY por_fecha (creado_en) $fin",

    // Quién entró y qué se tocó de los usuarios. Lo ven los administradores.
    "CREATE TABLE IF NOT EXISTS registro (
        id BIGINT AUTO_INCREMENT PRIMARY KEY, $neg, usuario VARCHAR(60) NOT NULL, que VARCHAR(200) NOT NULL, ip VARCHAR(45) NOT NULL,
        creado_en DATETIME NOT NULL, KEY por_negocio (negocio_id, id),
        FOREIGN KEY (negocio_id) REFERENCES negocios (negocio_id) $fin",

    "CREATE TABLE IF NOT EXISTS productos (
        id $id NOT NULL, $neg, nombre VARCHAR(200) NOT NULL, marca VARCHAR(120), descripcion TEXT,
        precio BIGINT NOT NULL, costo BIGINT NOT NULL, categoria VARCHAR(80) NOT NULL, genero VARCHAR(20) NOT NULL,
        emoji VARCHAR(32), imagen VARCHAR(80), colores TEXT NOT NULL, activo TINYINT NOT NULL, stock_minimo BIGINT NOT NULL,
        $fechas, $cambio,
        FOREIGN KEY (negocio_id) REFERENCES negocios (negocio_id) $fin",

    "CREATE TABLE IF NOT EXISTS ferias (
        id $id NOT NULL, $neg, nombre VARCHAR(200) NOT NULL, sale_de VARCHAR(200), lugar VARCHAR(200), lat DOUBLE, lng DOUBLE,
        fecha CHAR(10) NOT NULL, hora VARCHAR(5), estado VARCHAR(12) NOT NULL, personas BIGINT, gastos_confirmados TINYINT NOT NULL,
        abierta_en $instante, cerrada_en $instante, $fechas, $cambio,
        FOREIGN KEY (negocio_id) REFERENCES negocios (negocio_id) $fin",

    "CREATE TABLE IF NOT EXISTS gastos (
        id $id NOT NULL, $neg, feria_id $id NOT NULL, tipo VARCHAR(20) NOT NULL, estimado BIGINT NOT NULL, gastado BIGINT,
        $fechas, $cambio,
        UNIQUE KEY uno_por_tipo (negocio_id, feria_id, tipo),
        FOREIGN KEY (negocio_id, feria_id) REFERENCES ferias (negocio_id, id) $fin",

    "CREATE TABLE IF NOT EXISTS ventas (
        id $id NOT NULL, $neg, feria_id $id, total BIGINT NOT NULL, efectivo BIGINT NOT NULL, transferencia BIGINT NOT NULL,
        anulada_en $instante, $fechas, $cambio,
        FOREIGN KEY (negocio_id, feria_id) REFERENCES ferias (negocio_id, id) $fin",

    "CREATE TABLE IF NOT EXISTS venta_items (
        id $id NOT NULL, $neg, venta_id $id NOT NULL, producto_id $id NOT NULL, nombre VARCHAR(200) NOT NULL,
        cantidad BIGINT NOT NULL, precio BIGINT NOT NULL, costo BIGINT NOT NULL, creado_en $instante NOT NULL, $cambio,
        FOREIGN KEY (negocio_id, venta_id) REFERENCES ventas (negocio_id, id),
        FOREIGN KEY (negocio_id, producto_id) REFERENCES productos (negocio_id, id) $fin",

    "CREATE TABLE IF NOT EXISTS movimientos_stock (
        id $id NOT NULL, $neg, producto_id $id NOT NULL, cantidad BIGINT NOT NULL, tipo VARCHAR(20) NOT NULL, motivo VARCHAR(300),
        venta_id $id, creado_en $instante NOT NULL, $cambio,
        FOREIGN KEY (negocio_id, producto_id) REFERENCES productos (negocio_id, id),
        FOREIGN KEY (negocio_id, venta_id) REFERENCES ventas (negocio_id, id) $fin",

    // Precio rebajado que se muestra en la web pública. La tablet no las usa.
    "CREATE TABLE IF NOT EXISTS ofertas (
        id $id NOT NULL, $neg, producto_id $id NOT NULL, precio BIGINT NOT NULL, termina_en $instante,
        creado_en DATETIME NOT NULL, PRIMARY KEY (negocio_id, id), UNIQUE (negocio_id, producto_id),
        FOREIGN KEY (negocio_id, producto_id) REFERENCES productos (negocio_id, id) $fin",

    // Lo que la dueña ajusta para la web: 'envio' (delivery gratis) y 'ofertas_no' (sugerencias rechazadas).
    "CREATE TABLE IF NOT EXISTS ajustes_web (
        $neg, clave VARCHAR(40) NOT NULL, valor TEXT NOT NULL, PRIMARY KEY (negocio_id, clave) $fin",

    // El mismo dato cambiado en la tablet y en el sistema antes de sincronizar: quedó uno, el otro se guarda acá para poder elegirlo.
    "CREATE TABLE IF NOT EXISTS choques (
        id $id NOT NULL, $neg, huella CHAR(64) CHARACTER SET ascii NOT NULL, tabla VARCHAR(20) NOT NULL, fila_id VARCHAR(36) NOT NULL, nombre VARCHAR(200) NOT NULL,
        campo VARCHAR(40) NOT NULL, quedo TEXT NULL, otro TEXT NULL, quedo_de VARCHAR(10) NOT NULL, visto TINYINT NOT NULL DEFAULT 0, creado_en DATETIME NOT NULL,
        PRIMARY KEY (negocio_id, id), UNIQUE (negocio_id, huella) $fin",

    // Histórico: qué mandó cada aparato en cada sincronización y cómo salió. Solo se agrega, nunca se cambia ni se borra.
    "CREATE TABLE IF NOT EXISTS historial (
        orden BIGINT AUTO_INCREMENT UNIQUE, id $id NOT NULL, $neg, aparato VARCHAR(120) NOT NULL, usuario VARCHAR(60) NOT NULL,
        empezo_en $instante NOT NULL, termino_en $instante, estado ENUM('bien', 'error', 'cortada') NOT NULL, mensaje VARCHAR(500) NULL, detalle MEDIUMTEXT NOT NULL,
        creado_en DATETIME NOT NULL, PRIMARY KEY (negocio_id, id) $fin",

    // Pruebas borradas a pedido de la dueña. Cada aparato las saca al sincronizar y, si las reenvía, no vuelven a entrar.
    "CREATE TABLE IF NOT EXISTS borrados (
        $neg, tabla VARCHAR(20) CHARACTER SET ascii NOT NULL, fila_id $id NOT NULL, creado_en DATETIME NOT NULL, PRIMARY KEY (negocio_id, tabla, fila_id) $fin",
];
