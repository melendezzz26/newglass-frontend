# `E2E-OPTIMIZACION-06` — Seleccionar más pedidos de los permitidos y recibir un aviso claro

| Campo | Detalle |
|---|---|
| **Identificador** | `E2E-OPTIMIZACION-06` |
| **Módulo** | Optimización |
| **Archivo de prueba** | [`ta037-load-feedback.spec.js`](../ta037-load-feedback.spec.js) |
| **Navegadores** | Chromium escritorio (1440 × 900) y móvil (390 × 844) |
| **Datos** | Backend local de pruebas sembrado por `tests/e2e_server` (usuarios y vidrios de prueba) |

## 1. Objetivo

Seleccionar más pedidos de los permitidos y recibir un aviso claro, sin perder la selección ni tocar el stock.

## 2. Precondiciones

- Backend clonado en `../backend` o indicado con `NEWGLASS_E2E_BACKEND_DIR`, con sus dependencias instaladas.
- PostgreSQL 16 o superior disponible para el servidor de pruebas.
- `npm ci` y `npx playwright install chromium` en el frontend.

## 3. Cómo ejecutar solo esta ficha

```bash
npx playwright test tests/e2e/ta037-load-feedback.spec.js
```

## 4. Escenarios y resultado

La columna «Resultado» se llena con lo que muestre el reporte (`tests/reportes/e2e/e2e-report.md`)
después de ejecutar; «Observación» es para lo que la persona vio al revisar el video o la traza.

| # | Escenario (título en el código) | Resultado | Observación |
|---:|---|---|---|
| 1 | TA037 selección sobre el límite de cálculo: aviso comprensible, selección conservada, pedidos pendientes y stock intacto | | |
