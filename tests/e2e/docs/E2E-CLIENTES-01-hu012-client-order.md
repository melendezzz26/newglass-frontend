# `E2E-CLIENTES-01` — Registrar un cliente desde el pedido

| Campo | Detalle |
|---|---|
| **Identificador** | `E2E-CLIENTES-01` |
| **Módulo** | Clientes |
| **Archivo de prueba** | [`hu012-client-order.spec.js`](../hu012-client-order.spec.js) |
| **Navegadores** | Chromium escritorio (1440 × 900) y móvil (390 × 844) |
| **Datos** | Backend local de pruebas sembrado por `tests/e2e_server` (usuarios y vidrios de prueba) |

## 1. Objetivo

Registrar un cliente desde el pedido, impedir pedidos sin cliente, controlar duplicados y búsqueda por DNI o RUC.

## 2. Precondiciones

- Backend clonado en `../backend` o indicado con `NEWGLASS_E2E_BACKEND_DIR`, con sus dependencias instaladas.
- PostgreSQL 16 o superior disponible para el servidor de pruebas.
- `npm ci` y `npx playwright install chromium` en el frontend.

## 3. Cómo ejecutar solo esta ficha

```bash
npx playwright test tests/e2e/hu012-client-order.spec.js
```

## 4. Escenarios y resultado

La columna «Resultado» se llena con lo que muestre el reporte (`tests/reportes/e2e/e2e-report.md`)
después de ejecutar; «Observación» es para lo que la persona vio al revisar el video o la traza.

| # | Escenario (título en el código) | Resultado | Observación |
|---:|---|---|---|
| 1 | un DNI incompleto no envía el registro | | |
| 2 | T03: alta contextual, bloqueo sin cliente, persistencia y lectura real | | |
| 3 | T03: duplicado controlado, búsqueda documental y cambio a cliente inactivo | | |
| 4 | vidrios plegables conservan piezas, edición contraída, teclado y footer visible | | |
