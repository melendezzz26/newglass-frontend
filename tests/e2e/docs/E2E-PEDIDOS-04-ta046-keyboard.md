# `E2E-PEDIDOS-04` — Registrar un pedido completo solo con el teclado

| Campo | Detalle |
|---|---|
| **Identificador** | `E2E-PEDIDOS-04` |
| **Módulo** | Pedidos |
| **Archivo de prueba** | [`ta046-keyboard.spec.js`](../ta046-keyboard.spec.js) |
| **Navegadores** | Chromium escritorio (1440 × 900) y móvil (390 × 844) |
| **Datos** | Backend local de pruebas sembrado por `tests/e2e_server` (usuarios y vidrios de prueba) |

## 1. Objetivo

Registrar un pedido completo solo con el teclado, sin mouse (accesibilidad).

## 2. Precondiciones

- Backend clonado en `../backend` o indicado con `NEWGLASS_E2E_BACKEND_DIR`, con sus dependencias instaladas.
- PostgreSQL 16 o superior disponible para el servidor de pruebas.
- `npm ci` y `npx playwright install chromium` en el frontend.

## 3. Cómo ejecutar solo esta ficha

```bash
npx playwright test tests/e2e/ta046-keyboard.spec.js
```

## 4. Escenarios y resultado

La columna «Resultado» se llena con lo que muestre el reporte (`tests/reportes/e2e/e2e-report.md`)
después de ejecutar; «Observación» es para lo que la persona vio al revisar el video o la traza.

| # | Escenario (título en el código) | Resultado | Observación |
|---:|---|---|---|
| 1 | registro de pedido completo solo con teclado, sin mouse | | |
| 2 | al eliminar un vidrio el foco sigue en el diálogo y Escape lo cierra | | |
