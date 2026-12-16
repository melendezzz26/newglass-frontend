# `E2E-PEDIDOS-02` — Dibujar piezas personalizadas por lados y ángulos

| Campo | Detalle |
|---|---|
| **Identificador** | `E2E-PEDIDOS-02` |
| **Módulo** | Pedidos |
| **Archivo de prueba** | [`hu007-custom-piece.spec.js`](../hu007-custom-piece.spec.js) |
| **Navegadores** | Chromium escritorio (1440 × 900) y móvil (390 × 844) |
| **Datos** | Backend local de pruebas sembrado por `tests/e2e_server` (usuarios y vidrios de prueba) |

## 1. Objetivo

Dibujar piezas personalizadas por lados y ángulos, rechazando figuras imposibles o cóncavas.

## 2. Precondiciones

- Backend clonado en `../backend` o indicado con `NEWGLASS_E2E_BACKEND_DIR`, con sus dependencias instaladas.
- PostgreSQL 16 o superior disponible para el servidor de pruebas.
- `npm ci` y `npx playwright install chromium` en el frontend.

## 3. Cómo ejecutar solo esta ficha

```bash
npx playwright test tests/e2e/hu007-custom-piece.spec.js
```

## 4. Escenarios y resultado

La columna «Resultado» se llena con lo que muestre el reporte (`tests/reportes/e2e/e2e-report.md`)
después de ejecutar; «Observación» es para lo que la persona vio al revisar el video o la traza.

| # | Escenario (título en el código) | Resultado | Observación |
|---:|---|---|---|
| 1 | ${sides.length} lados: fijar hasta n-3 ángulos y liberar para elegir otro vértice | | |
| 2 | lados independientes: triángulo 50/70/65 y rechazo de 10/10/30 | | |
| 3 | lados independientes: ángulo fijado cambia cuadrilátero sin cambiar lados | | |
| 4 | lados independientes: pentágono irregular con restricción cíclica explícita | | |
| 5 | TA-036: longitudes independientes y selección accesible en el lienzo único | | |
| 6 | TA-036: multiplicar explícitamente todos los lados conserva los ángulos | | |
| 7 | T02-E03: entrada numérica inválida ${value} muestra error y se recupera | | |
| 8 | T01-T02-E04: reiniciar invalida medidas; deshacer abierto elimina el último vértice | | |
| 9 | T03-E05: dimensiones completas validan convexidad automáticamente y borrar retira el éxito | | |
| 10 | TA-036: escalar un contorno cóncavo conserva su rechazo | | |
| 11 | T03-E07: bow-tie simétrico completo se rechaza por autointersección | | |
| 12 | T03-E08: estado accesible conserva el motivo actual del bloqueo | | |
