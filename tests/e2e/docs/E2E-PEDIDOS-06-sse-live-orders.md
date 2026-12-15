# `E2E-PEDIDOS-06` — Ver aparecer en vivo un pedido creado por otro usuario

| Campo | Detalle |
|---|---|
| **Identificador** | `E2E-PEDIDOS-06` |
| **Módulo** | Pedidos en tiempo real |
| **Archivo de prueba** | [`sse-live-orders.spec.js`](../sse-live-orders.spec.js) |
| **Navegadores** | Chromium escritorio (1440 × 900) y móvil (390 × 844) |
| **Datos** | Backend local de pruebas sembrado por `tests/e2e_server` (usuarios y vidrios de prueba) |

## 1. Objetivo

Ver aparecer en vivo un pedido creado por otro usuario, sin consultas periódicas.

## 2. Precondiciones

- Backend clonado en `../backend` o indicado con `NEWGLASS_E2E_BACKEND_DIR`, con sus dependencias instaladas.
- PostgreSQL 16 o superior disponible para el servidor de pruebas.
- `npm ci` y `npx playwright install chromium` en el frontend.

## 3. Cómo ejecutar solo esta ficha

```bash
npx playwright test tests/e2e/sse-live-orders.spec.js
```

## 4. Escenarios y resultado

La columna «Resultado» se llena con lo que muestre el reporte (`tests/reportes/e2e/e2e-report.md`)
después de ejecutar; «Observación» es para lo que la persona vio al revisar el video o la traza.

| # | Escenario (título en el código) | Resultado | Observación |
|---:|---|---|---|
| 1 | un pedido de otro usuario aparece en vivo y sin consultas periódicas | | |
