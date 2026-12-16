# `E2E-OPTIMIZACION-04` — Comprobar que la vista de la pieza coincide con la máscara que calcula el backend (círculos y polígonos)

| Campo | Detalle |
|---|---|
| **Identificador** | `E2E-OPTIMIZACION-04` |
| **Módulo** | Optimización |
| **Archivo de prueba** | [`hu015-rasterization.spec.js`](../hu015-rasterization.spec.js) |
| **Navegadores** | Chromium escritorio (1440 × 900) y móvil (390 × 844) |
| **Datos** | Backend local de pruebas sembrado por `tests/e2e_server` (usuarios y vidrios de prueba) |

## 1. Objetivo

Comprobar que la vista de la pieza coincide con la máscara que calcula el backend (círculos y polígonos).

## 2. Precondiciones

- Backend clonado en `../backend` o indicado con `NEWGLASS_E2E_BACKEND_DIR`, con sus dependencias instaladas.
- PostgreSQL 16 o superior disponible para el servidor de pruebas.
- `npm ci` y `npx playwright install chromium` en el frontend.

## 3. Cómo ejecutar solo esta ficha

```bash
npx playwright test tests/e2e/hu015-rasterization.spec.js
```

## 4. Escenarios y resultado

La columna «Resultado» se llena con lo que muestre el reporte (`tests/reportes/e2e/e2e-report.md`)
después de ejecutar; «Observación» es para lo que la persona vio al revisar el video o la traza.

| # | Escenario (título en el código) | Resultado | Observación |
|---:|---|---|---|
| 1 | HU-015: flujo real de pieza cantidad 5, raster, recuperación, resolución y responsive | | |
| 2 | HU-015: CIRCUNFERENCIA se compara con la máscara real del backend | | |
| 3 | HU-015: POLIGONO_CONVEXO conserva vertices_mm negativos y columnas sobre 53 | | |
