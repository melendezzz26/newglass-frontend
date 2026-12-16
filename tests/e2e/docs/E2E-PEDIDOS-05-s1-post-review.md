# `E2E-PEDIDOS-05` — Editar un pedido varias veces sin perder su identificador

| Campo | Detalle |
|---|---|
| **Identificador** | `E2E-PEDIDOS-05` |
| **Módulo** | Pedidos |
| **Archivo de prueba** | [`s1-post-review.spec.js`](../s1-post-review.spec.js) |
| **Navegadores** | Chromium escritorio (1440 × 900) y móvil (390 × 844) |
| **Datos** | Backend local de pruebas sembrado por `tests/e2e_server` (usuarios y vidrios de prueba) |

## 1. Objetivo

Editar un pedido varias veces sin perder su identificador, sus piezas ni su selección en optimización.

## 2. Precondiciones

- Backend clonado en `../backend` o indicado con `NEWGLASS_E2E_BACKEND_DIR`, con sus dependencias instaladas.
- PostgreSQL 16 o superior disponible para el servidor de pruebas.
- `npm ci` y `npx playwright install chromium` en el frontend.

## 3. Cómo ejecutar solo esta ficha

```bash
npx playwright test tests/e2e/s1-post-review.spec.js
```

## 4. Escenarios y resultado

La columna «Resultado» se llena con lo que muestre el reporte (`tests/reportes/e2e/e2e-report.md`)
después de ejecutar; «Observación» es para lo que la persona vio al revisar el video o la traza.

| # | Escenario (título en el código) | Resultado | Observación |
|---:|---|---|---|
| 1 | editar tres veces conserva ID, cantidad de pedidos y selección en optimización | | |
| 2 | crear polígono actualiza medidas parciales y mantiene referencia provisional | | |
