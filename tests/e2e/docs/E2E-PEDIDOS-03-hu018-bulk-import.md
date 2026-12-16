# `E2E-PEDIDOS-03` — Importar piezas desde un archivo CSV

| Campo | Detalle |
|---|---|
| **Identificador** | `E2E-PEDIDOS-03` |
| **Módulo** | Pedidos |
| **Archivo de prueba** | [`hu018-bulk-import.spec.js`](../hu018-bulk-import.spec.js) |
| **Navegadores** | Chromium escritorio (1440 × 900) y móvil (390 × 844) |
| **Datos** | Backend local de pruebas sembrado por `tests/e2e_server` (usuarios y vidrios de prueba) |

## 1. Objetivo

Importar piezas desde un archivo CSV, corregir filas observadas y registrar el pedido con exactamente esas piezas.

## 2. Precondiciones

- Backend clonado en `../backend` o indicado con `NEWGLASS_E2E_BACKEND_DIR`, con sus dependencias instaladas.
- PostgreSQL 16 o superior disponible para el servidor de pruebas.
- `npm ci` y `npx playwright install chromium` en el frontend.

## 3. Cómo ejecutar solo esta ficha

```bash
npx playwright test tests/e2e/hu018-bulk-import.spec.js
```

## 4. Escenarios y resultado

La columna «Resultado» se llena con lo que muestre el reporte (`tests/reportes/e2e/e2e-report.md`)
después de ejecutar; «Observación» es para lo que la persona vio al revisar el video o la traza.

| # | Escenario (título en el código) | Resultado | Observación |
|---:|---|---|---|
| 1 | importación con corrección: el pedido queda con exactamente las piezas del archivo | | |
| 2 | un archivo no admitido muestra el error sin registrar nada | | |
| 3 | una observación bloquea guardar piezas manuales hasta corregirla | | |
