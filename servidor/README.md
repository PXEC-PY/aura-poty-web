# Aura Poty | Servidor

API en PHP + MySQL, sin frameworks ni dependencias. Corre en cualquier cPanel y en XAMPP.
Necesita PHP 8.0 o más nuevo con `pdo_mysql`, `mbstring` y `openssl` (y `curl`, para el control de contraseñas robadas).

- `instalar.php`: se usa una sola vez. Crea las tablas y el primer usuario, que es administrador.
- `api/index.php`: la única puerta de entrada (`api/?r=ACCION`).
- `api/privado/`: esquema, reglas y, ya instalado, `config.php` y las fotos. No se puede abrir desde afuera.

## Armar el paquete

Desde `sistema/`: `npm install` y `npm run paquete`. Deja en `paquete/` todo lo que hay que copiar
(web para teléfono y notebook, API e instalador) y el código de instalación en `CODIGO.txt`.

## Instalar (igual en XAMPP y en cPanel)

1. Crear una base MySQL vacía. En cPanel, también un usuario con todos los permisos sobre esa base.
2. Copiar el contenido de `paquete/` a la carpeta del sitio (`htdocs/aura` en XAMPP).
3. Abrir `instalar.php` en el navegador y completar los datos.
4. `instalar.php` y el código se borran solos. Si alguno queda, borrarlo a mano.

## Actualizar una instalación

Copiar `paquete/` encima, sin borrar `api/privado/config.php` ni `api/privado/fotos/`. Las tablas se
actualizan solas la primera vez que alguien entra. Antes, hacer una copia de la base.

## Copias de la base

`api/privado/respaldar.php` hace una copia comprimida y guarda las últimas 30. En cPanel, un cron por día:

```
php /home/CUENTA/aura-sistema/api/privado/respaldar.php /home/CUENTA/aura-respaldos
```

La carpeta va fuera de la web. Cada tanto conviene bajar una copia a otro lado, junto con `config.php`.

## Usuarios

Se manejan en la web, en Ajustes, y solo los ve un administrador.

- Administrador: hace todo. Desde la web también carga productos, stock, fotos y las ofertas de la web pública. Siempre queda por lo menos uno.
- Vendedor: vende con la tablet y mira la web.
- Solo consulta: mira la web. El servidor no le deja vender.

El usuario nuevo recibe una contraseña temporal y elige la suya al entrar. Cada uno puede activar un
código de 6 números (Google Authenticator o parecida). Si pierde el teléfono, se lo saca otro administrador.

## Reglas

- Contraseñas de 10 caracteres o más, guardadas con bcrypt. De la sesión se guarda solo la huella.
- La contraseña temporal vence a los 3 días. Las nuevas se comparan con la lista de contraseñas robadas de Have I Been Pwned.
- El secreto del código de 6 números se guarda cifrado. La llave está en `config.php`: sin ese archivo no se puede leer.
- Detrás de Cloudflare se usa la IP real de la persona, solo si la conexión viene de las IP de Cloudflare (`base.php`).
- 8 intentos por conexión y 20 por usuario cada 15 minutos.
- La sesión vence: 7 días sin uso en la web, 180 en la tablet.
- Fuera de la red local solo responde por HTTPS.
- Vende un solo aparato a la vez. Desde la web nadie carga ventas ni ferias, y solo un administrador carga productos. Lo controla el servidor.
- Cada fila lleva el id que le puso la tablet: reenviar no duplica.
- Del stock viajan movimientos (+/-), nunca el total.
- `negocio_id` está en todas las tablas y dentro de las claves.

## Pruebas

Con un servidor recién instalado y vacío, desde `sistema/`:

```
AURA_API=http://localhost/aura/api/ AURA_USUARIO=usuario AURA_CLAVE=contraseña npm test
```

Para probar también la web pública (`web/`), agregar `AURA_WEB=http://localhost:8091/`.
