# `E2E-PEDIDOS-01` — Registrar un pedido con varias piezas (rectángulos y polígonos) y comprobar que el backend guarda y devuelve las mismas medidas

| Campo | Detalle |
|---|---|
| **Identificador** | `E2E-PEDIDOS-01` |
| **Módulo** | Pedidos |
| **Archivo de prueba** | [`hu007-order-integration.spec.js`](../hu007-order-integration.spec.js) |
| **Navegadores** | Chromium escritorio (1440 × 900) y móvil (390 × 844) |
| **Datos** | Backend local de pruebas sembrado por `tests/e2e_server` (usuarios y vidrios de prueba) |

## 1. Objetivo

Registrar un pedido con varias piezas (rectángulos y polígonos) y comprobar que el backend guarda y devuelve las mismas medidas.

## 2. Precondiciones

- Backend clonado en `../backend` o indicado con `NEWGLASS_E2E_BACKEND_DIR`, con sus dependencias instaladas.
- PostgreSQL 16 o superior disponible para el servidor de pruebas.
- `npm ci` y `npx playwright install chromium` en el frontend.

## 3. Cómo ejecutar solo esta ficha

```bash
npx playwright test tests/e2e/hu007-order-integration.spec.js
```

## 4. Escenarios y resultado

La columna «Resultado» se llena con lo que muestre el reporte (`tests/reportes/e2e/e2e-report.md`)
después de ejecutar; «Observación» es para lo que la persona vio al revisar el video o la traza.

| # | Escenario (título en el código) | Resultado | Observación |
|---:|---|---|---|
| 1 | lados independientes: POST y lectura real conservan triángulo, cuadrilátero angular y pentágono | | |
| 2 | T04: login JWT real, múltiples piezas locales, POST único y 201 | | |
| 3 | T04: error de red conserva pieza y reintento llega al backend real | | |
