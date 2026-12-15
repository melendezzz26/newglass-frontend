# `E2E-OPTIMIZACION-01` — Optimizar uno o varios pedidos

| Campo | Detalle |
|---|---|
| **Identificador** | `E2E-OPTIMIZACION-01` |
| **Módulo** | Optimización |
| **Archivo de prueba** | [`s1-optimization-ui.spec.js`](../s1-optimization-ui.spec.js) |
| **Navegadores** | Chromium escritorio (1440 × 900) y móvil (390 × 844) |
| **Datos** | Backend local de pruebas sembrado por `tests/e2e_server` (usuarios y vidrios de prueba) |

## 1. Objetivo

Optimizar uno o varios pedidos, ver progreso, métricas y distribución, y confirmar consumiendo el stock correcto.

## 2. Precondiciones

- Backend clonado en `../backend` o indicado con `NEWGLASS_E2E_BACKEND_DIR`, con sus dependencias instaladas.
- PostgreSQL 16 o superior disponible para el servidor de pruebas.
- `npm ci` y `npx playwright install chromium` en el frontend.

## 3. Cómo ejecutar solo esta ficha

```bash
npx playwright test tests/e2e/s1-optimization-ui.spec.js
```

## 4. Escenarios y resultado

La columna «Resultado» se llena con lo que muestre el reporte (`tests/reportes/e2e/e2e-report.md`)
después de ejecutar; «Observación» es para lo que la persona vio al revisar el video o la traza.

| # | Escenario (título en el código) | Resultado | Observación |
|---:|---|---|---|
| 1 | S1-01 vista previa real conserva pendiente, permite First Fit y confirma con trazabilidad | | |
| 2 | E2E1 N=1 real: progreso, placements, métricas, confirmación, stock y pedido | | |
| 3 | E2E2 multipedido real: una corrida confirma todos | | |
| 4 | E2E3 multimaterial real: layouts y métricas separados | | |
| 5 | E2E4 plancha multiunidad real: 3 placements consumen 2 unidades | | |
| 6 | E2E5 retazo primero real: dos piezas consumen un retazo una sola vez | | |
| 7 | E2E6 SIN_SOLUCION real: diagnóstico, pedidos PENDIENTE y stock intacto | | |
| 8 | E2E7 409 real: stock cambiado, feedback y ninguna confirmación parcial | | |
| 9 | E2E8 RBAC real: sin view, view, execute y confirm independientes | | |
| 10 | E2E9 rotación real: contorno orientado se traduce una sola vez en 2D y 3D | | |
| 11 | E2E10 CA-28 conjunto: dos pedidos, dos materiales, cantidad y unidades físicas reales | | |
| 12 | E2E11 comercial: pedido UI, 8/8 a 1 mm, cámara XYZ, merma, confirmación y origen del retazo | | |
