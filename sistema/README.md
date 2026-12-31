# Aura Poty | Ventas y stock

Sistema de PXEC-PY para vender en ferias sin internet. Va aparte de la web: no comparte código ni datos con ella.

Los datos quedan en el aparato. Con internet se sincronizan con el servidor (`../servidor`).

## Correrlo en la PC

Hace falta [Node.js](https://nodejs.org) 22 o más nuevo, y Chrome o Edge.

```
cd sistema
npm install
npm run dev
```

Después abrir http://localhost:5180. Para probar rápido: Ajustes > Cargar datos de prueba (son inventados).

`npm test` corre las pruebas de stock, ventas, ferias y ganancias.

## Cómo está armado

- `src/datos/esquema.js`: tablas SQLite, todas con `negocio_id`.
- `src/datos/nucleo.js`: reglas de stock, ventas, ferias y ganancias.
- `src/datos/sqlite.js`: conexión en el navegador. En la tablet la reemplaza `tableta.js` + `TabletaPlugin.java`, con el SQLite de Android y las fotos como archivos.
- `src/datos/disco.js` y `fotos.js`: dónde se guarda y fotos WebP de hasta 1000 px.
- `src/datos/sincronizar.js`: envío y recepción con el servidor.
- `src/modo.js`: la web para teléfono y notebook es el mismo código. Un administrador hace lo mismo que en la tablet, menos vender en una feria, empezarla o terminarla. Quien solo consulta, mira.
- `src/datos/panel.js`: ofertas, delivery y avisos. En la tablet cada acción queda en cola y sale al sincronizar.
- `src/datos/historial.js`: antes de cada sincronización guarda una foto de lo que va a salir y después anota cómo terminó. No se edita ni se borra; se comparte por la tabla `historial` del servidor. La sección Historial muestra eso y todas las ventas, sincronizadas o no.
- Si el mismo producto, feria o gasto se cambia en los dos lados, el servidor junta dato por dato (`mezclar` en `servidor/api/privado/tablas.php`). Si es el mismo dato, queda el último y Inicio muestra el otro para elegirlo.
- `src/pantallas` y `src/piezas`: la parte visual.

El stock nunca se guarda como número: es la suma de `movimientos_stock`.

## APK para la tablet

Hace falta Node 24, Java 21 y el SDK de Android (plataforma 37).

```
npm run build
npx cap sync android
cd android
./gradlew assembleRelease
```

Para firmarlo: variables `AURA_FIRMA` (ruta del .keystore) y `AURA_FIRMA_CLAVE`. La firma no está en el repo.
Todas las versiones tienen que llevar la misma firma; si no, la tablet obliga a desinstalar y se pierden los datos.
En cada versión nueva, subir `versionCode` en `android/app/build.gradle`.
