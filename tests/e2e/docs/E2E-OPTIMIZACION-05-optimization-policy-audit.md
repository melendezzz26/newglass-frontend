# `E2E-OPTIMIZACION-05` — Verificar que las fuentes y contornos 2D/3D que se muestran corresponden a los del backend

| Campo | Detalle |
|---|---|
| **Identificador** | `E2E-OPTIMIZACION-05` |
| **Módulo** | Optimización |
| **Archivo de prueba** | [`optimization-policy-audit.spec.js`](../optimization-policy-audit.spec.js) |
| **Navegadores** | Chromium escritorio (1440 × 900) y móvil (390 × 844) |
| **Datos** | Backend local de pruebas sembrado por `tests/e2e_server` (usuarios y vidrios de prueba) |

## 1. Objetivo

Verificar que las fuentes y contornos 2D/3D que se muestran corresponden a los del backend.

## 2. Precondiciones

- Backend clonado en `../backend` o indicado con `NEWGLASS_E2E_BACKEND_DIR`, con sus dependencias instaladas.
- PostgreSQL 16 o superior disponible para el servidor de pruebas.
- `npm ci` y `npx playwright install chromium` en el frontend.

## 3. Cómo ejecutar solo esta ficha

```bash
npx playwright test tests/e2e/optimization-policy-audit.spec.js
```

## 4. Escenarios y resultado

La columna «Resultado» se llena con lo que muestre el reporte (`tests/reportes/e2e/e2e-report.md`)
después de ejecutar; «Observación» es para lo que la persona vio al revisar el video o la traza.

| # | Escenario (título en el código) | Resultado | Observación |
|---:|---|---|---|
| 1 | políticas reales <escenario>: fuentes y contornos 2D/3D corresponden al backend | | |
