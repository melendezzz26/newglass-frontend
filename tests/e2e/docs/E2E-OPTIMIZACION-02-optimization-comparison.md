# `E2E-OPTIMIZACION-02` — Comparar los motores de optimización

| Campo | Detalle |
|---|---|
| **Identificador** | `E2E-OPTIMIZACION-02` |
| **Módulo** | Optimización |
| **Archivo de prueba** | [`optimization-comparison.spec.js`](../optimization-comparison.spec.js) |
| **Navegadores** | Chromium escritorio (1440 × 900) y móvil (390 × 844) |
| **Datos** | Backend local de pruebas sembrado por `tests/e2e_server` (usuarios y vidrios de prueba) |

## 1. Objetivo

Comparar los motores de optimización, elegir un resultado y confirmarlo una sola vez, con trazabilidad de los retazos.

## 2. Precondiciones

- Backend clonado en `../backend` o indicado con `NEWGLASS_E2E_BACKEND_DIR`, con sus dependencias instaladas.
- PostgreSQL 16 o superior disponible para el servidor de pruebas.
- `npm ci` y `npx playwright install chromium` en el frontend.

## 3. Cómo ejecutar solo esta ficha

```bash
npx playwright test tests/e2e/optimization-comparison.spec.js
```

## 4. Escenarios y resultado

La columna «Resultado» se llena con lo que muestre el reporte (`tests/reportes/e2e/e2e-report.md`)
después de ejecutar; «Observación» es para lo que la persona vio al revisar el video o la traza.

| # | Escenario (título en el código) | Resultado | Observación |
|---:|---|---|---|
| 1 | HU-MAT-001: dos fuentes reales y sobrantes confirmados conservan su origen | | |
| 2 | HU-MAT-001: trazabilidad real para <escenario> en seis motores | | |
| 3 | S2: ocho fuentes se revisan en el dialogo sin desbordamiento ni consumo duplicado | | |
| 4 | TA-043 B08 smoke: seleccion manual y confirmacion v2 atomica real | | |
| 5 | TA-043 B06 smoke: API publica seis motores, recuperacion y compatibilidad real | | |
| 6 | TA-043 B07 smoke: interfaz v2, seis distribuciones y recuperacion visual real | | |
| 7 | TA-043 B02 smoke: historia v1 y FF intacta después del upgrade PostgreSQL | | |
| 8 | TA-043 B01 smoke: arranque real, comparison-v1 y runs legacy sin consumir stock | | |
| 9 | comparar tres motores, revisar fases y solicitud, elegir BF y confirmar una sola vez | | |
| 10 | FF falla al persistir y BF se confirma una vez, regresando al listado | | |
| 11 | rotación real de 90 grados y movimiento reducido sin ejecutar otro trabajo al cambiar pestañas | | |
| 12 | consulta sin permisos de ejecución recupera resultados sin permitir elección ni consumo | | |
