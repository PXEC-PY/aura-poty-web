# Aura Poty | Ventas y stock

Sistema de PXEC-PY para vender en ferias sin internet. Va aparte de la web: no comparte código ni datos con ella.

**Etapa 1: prueba en la PC.** Los datos quedan en el navegador de este aparato. No hay servidor ni claves.

## Correrlo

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
- `src/datos/sqlite.js`: conexión. En la etapa 2 se cambia por el SQLite nativo de Android.
- `src/datos/disco.js` y `fotos.js`: guardado en el navegador y fotos WebP de hasta 1000 px.
- `src/pantallas` y `src/piezas`: la parte visual.

El stock nunca se guarda como número: es la suma de `movimientos_stock`.
