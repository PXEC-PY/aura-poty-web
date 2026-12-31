# Web pública de Aura Poty

La web de aurapoty.com. Muestra los productos, el stock y las ofertas del sistema central (`servidor/`), sin copia propia.
Los pedidos salen por WhatsApp. No tiene panel: todo se carga en el sistema.

- `src/`: la web (React). `npm install` y `npm run build` dejan en `dist/` lo que se copia al hosting.
- `public/datos.php`: productos activos y ofertas. Es público: nunca salen costos, ventas ni el stock exacto (más de 20 dice 20).
- `public/fotos.php`: solo fotos de productos activos.
- `public/central.php`: encuentra el sistema en la carpeta de al lado (`../aura-sistema` o `../aura`).

En el hosting va en `aura-web`, al lado de `aura-sistema`. No borrar lo que cPanel agrega al final del `.htaccess`.
La web vieja (raíz del repo, en Vercel) no depende de esta carpeta.
