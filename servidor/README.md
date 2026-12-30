# Aura Poty | Servidor

API en PHP + MySQL, sin frameworks ni dependencias. Corre en cualquier cPanel y en XAMPP.
Necesita PHP 8.0 o más nuevo con `pdo_mysql` y `mbstring`.

- `instalar.php`: se usa una sola vez. Crea las tablas y el primer usuario.
- `api/index.php`: la única puerta de entrada (`api/?r=ACCION`).
- `api/privado/`: esquema, reglas y, ya instalado, `config.php` y las fotos. No se puede abrir desde afuera.

## Armar el paquete

Desde `sistema/`: `npm install` y `npm run paquete`. Deja en `paquete/` todo lo que hay que copiar
(web para teléfono y notebook, API e instalador) y el código de instalación en `CODIGO.txt`.

## Instalar (igual en XAMPP y en cPanel)

1. Crear una base MySQL vacía. En cPanel, también un usuario con todos los permisos sobre esa base.
2. Copiar el contenido de `paquete/` a la carpeta del sitio (`htdocs/aura` en XAMPP).
3. Abrir `instalar.php` en el navegador y completar los datos.
4. Borrar `instalar.php`.

## Reglas

- Fuera de la red local solo responde por HTTPS.
- Vende un solo aparato a la vez. La web solo consulta, y lo controla el servidor.
- Cada fila lleva el id que le puso la tablet: reenviar no duplica.
- Del stock viajan movimientos (+/-), nunca el total.
- `negocio_id` está en todas las tablas y dentro de las claves.

## Pruebas

Con un servidor recién instalado y vacío, desde `sistema/`:

```
AURA_API=http://localhost/aura/api/ AURA_USUARIO=usuario AURA_CLAVE=contraseña npm test
```
