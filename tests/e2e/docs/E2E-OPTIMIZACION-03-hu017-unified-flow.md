# `E2E-OPTIMIZACION-03` — Optimizar varios pedidos a la vez

| Campo | Detalle |
|---|---|
| **Identificador** | `E2E-OPTIMIZACION-03` |
| **Módulo** | Optimización |
| **Archivo de prueba** | [`hu017-unified-flow.spec.js`](../hu017-unified-flow.spec.js) |
| **Navegadores** | Chromium escritorio (1440 × 900) y móvil (390 × 844) |
| **Datos** | Backend local de pruebas sembrado por `tests/e2e_server` (usuarios y vidrios de prueba) |

## 1. Objetivo

Optimizar varios pedidos a la vez, inspeccionar el resultado y simular sin consumir stock.

## 2. Precondiciones

- Backend clonado en `../backend` o indicado con `NEWGLASS_E2E_BACKEND_DIR`, con sus dependencias instaladas.
- PostgreSQL 16 o superior disponible para el servidor de pruebas.
- `npm ci` y `npx playwright install chromium` en el frontend.

## 3. Cómo ejecutar solo esta ficha

```bash
npx playwright test tests/e2e/hu017-unified-flow.spec.js
```

## 4. Escenarios y resultado

La columna «Resultado» se llena con lo que muestre el reporte (`tests/reportes/e2e/e2e-report.md`)
después de ejecutar; «Observación» es para lo que la persona vio al revisar el video o la traza.

| # | Escenario (título en el código) | Resultado | Observación |
|---:|---|---|---|
| 1 | HU-017 T01: multipedido unificado, inspección honesta y simulación sin consumo | | |
| 2 | HU-017: máscara orientada, controles por teclado y recuperación sin recalcular | | |
| 3 | HU-017: el POST sin perfil conserva V1 y sus permisos de consulta | | |
| 4 | HU-017 T01: SIN_SOLUCION conserva resultado parcial sin certificar etapas no observadas | | |
