# `E2E-INVENTARIO-01` — Registrar una baja de inventario como Almacenero y comprobar que el Operario consulta pero no gestiona

| Campo | Detalle |
|---|---|
| **Identificador** | `E2E-INVENTARIO-01` |
| **Módulo** | Inventario |
| **Archivo de prueba** | [`hu014-inventory-writeoff.spec.js`](../hu014-inventory-writeoff.spec.js) |
| **Navegadores** | Chromium escritorio (1440 × 900) y móvil (390 × 844) |
| **Datos** | Backend local de pruebas sembrado por `tests/e2e_server` (usuarios y vidrios de prueba) |

## 1. Objetivo

Registrar una baja de inventario como Almacenero y comprobar que el Operario consulta pero no gestiona.

## 2. Precondiciones

- Backend clonado en `../backend` o indicado con `NEWGLASS_E2E_BACKEND_DIR`, con sus dependencias instaladas.
- PostgreSQL 16 o superior disponible para el servidor de pruebas.
- `npm ci` y `npx playwright install chromium` en el frontend.

## 3. Cómo ejecutar solo esta ficha

```bash
npx playwright test tests/e2e/hu014-inventory-writeoff.spec.js
```

## 4. Escenarios y resultado

La columna «Resultado» se llena con lo que muestre el reporte (`tests/reportes/e2e/e2e-report.md`)
después de ejecutar; «Observación» es para lo que la persona vio al revisar el video o la traza.

| # | Escenario (título en el código) | Resultado | Observación |
|---:|---|---|---|
| 1 | HU-014: Almacenero registra una baja y consulta el movimiento persistido | | |
| 2 | HU-014: Operario consulta inventario, pero no ve acciones de gestión | | |
