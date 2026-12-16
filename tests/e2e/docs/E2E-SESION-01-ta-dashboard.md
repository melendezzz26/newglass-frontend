# `E2E-SESION-01` — Comprobar que la sesión se conserva al recargar

| Campo | Detalle |
|---|---|
| **Identificador** | `E2E-SESION-01` |
| **Módulo** | Sesión y panel de inicio |
| **Archivo de prueba** | [`ta-dashboard.spec.js`](../ta-dashboard.spec.js) |
| **Navegadores** | Chromium escritorio (1440 × 900) y móvil (390 × 844) |
| **Datos** | Backend local de pruebas sembrado por `tests/e2e_server` (usuarios y vidrios de prueba) |

## 1. Objetivo

Comprobar que la sesión se conserva al recargar, que cerrar sesión la elimina y que un usuario sin permisos solo ve lo que le corresponde.

## 2. Precondiciones

- Backend clonado en `../backend` o indicado con `NEWGLASS_E2E_BACKEND_DIR`, con sus dependencias instaladas.
- PostgreSQL 16 o superior disponible para el servidor de pruebas.
- `npm ci` y `npx playwright install chromium` en el frontend.

## 3. Cómo ejecutar solo esta ficha

```bash
npx playwright test tests/e2e/ta-dashboard.spec.js
```

## 4. Escenarios y resultado

La columna «Resultado» se llena con lo que muestre el reporte (`tests/reportes/e2e/e2e-report.md`)
después de ejecutar; «Observación» es para lo que la persona vio al revisar el video o la traza.

| # | Escenario (título en el código) | Resultado | Observación |
|---:|---|---|---|
| 1 | Dashboard real para ${role.label}: datos, permisos y navegación | | |
| 2 | refresh conserva sesión real mediante GET /api/auth/me | | |
| 3 | logout elimina la sesión real y devuelve al login | | |
| 4 | Dashboard real a ${width}px: sin overflow y Sidebar utilizable | | |
| 5 | sesión real sin permisos conserva Inicio y logout sin consultar módulos restringidos | | |
| 6 | CONTROLLED FAILURE SCENARIO — NOT REAL BACKEND FAILURE: muestra error parcial conservando otras fuentes reales | | |
