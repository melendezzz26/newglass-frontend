# Fichas de las pruebas E2E (Playwright)

Cada ficha describe un flujo de [`tests/e2e/`](..): qué valida, qué necesita y qué escenarios ejecuta.
Los escenarios son los títulos de cada `test(...)` del archivo, tal como aparecen en el reporte.

**Cómo ejecutarlas:** desde la raíz del frontend, con el backend clonado en `../backend` (o la variable
`NEWGLASS_E2E_BACKEND_DIR`) y `npx playwright install chromium`:

```bash
npm run test:report -- e2e                      # todas, con reporte MD, JSON y PDF
npx playwright test tests/e2e/<archivo>          # una sola ficha
```

Playwright levanta un backend local de pruebas (`python -m tests.e2e_server`, PostgreSQL temporal con
datos sembrados) y el frontend en `http://127.0.0.1:5173`; no usa Heroku ni datos reales. Cada escenario
se ejecuta en escritorio (1440 × 900) y en móvil (390 × 844).

| Ficha | Módulo | Archivo | Escenarios |
|---|---|---|---:|
| [`E2E-SESION-01`](E2E-SESION-01-ta-dashboard.md) | Sesión y panel de inicio | `ta-dashboard.spec.js` | 6 |
| [`E2E-CLIENTES-01`](E2E-CLIENTES-01-hu012-client-order.md) | Clientes | `hu012-client-order.spec.js` | 4 |
| [`E2E-PEDIDOS-01`](E2E-PEDIDOS-01-hu007-order-integration.md) | Pedidos | `hu007-order-integration.spec.js` | 3 |
| [`E2E-PEDIDOS-02`](E2E-PEDIDOS-02-hu007-custom-piece.md) | Pedidos | `hu007-custom-piece.spec.js` | 12 |
| [`E2E-PEDIDOS-03`](E2E-PEDIDOS-03-hu018-bulk-import.md) | Pedidos | `hu018-bulk-import.spec.js` | 3 |
| [`E2E-PEDIDOS-04`](E2E-PEDIDOS-04-ta046-keyboard.md) | Pedidos | `ta046-keyboard.spec.js` | 2 |
| [`E2E-PEDIDOS-05`](E2E-PEDIDOS-05-s1-post-review.md) | Pedidos | `s1-post-review.spec.js` | 2 |
| [`E2E-PEDIDOS-06`](E2E-PEDIDOS-06-sse-live-orders.md) | Pedidos en tiempo real | `sse-live-orders.spec.js` | 1 |
| [`E2E-INVENTARIO-01`](E2E-INVENTARIO-01-hu014-inventory-writeoff.md) | Inventario | `hu014-inventory-writeoff.spec.js` | 2 |
| [`E2E-INVENTARIO-02`](E2E-INVENTARIO-02-ta036-retazo-personalizado.md) | Inventario | `ta036-retazo-personalizado.spec.js` | 1 |
| [`E2E-OPTIMIZACION-01`](E2E-OPTIMIZACION-01-s1-optimization-ui.md) | Optimización | `s1-optimization-ui.spec.js` | 12 |
| [`E2E-OPTIMIZACION-02`](E2E-OPTIMIZACION-02-optimization-comparison.md) | Optimización | `optimization-comparison.spec.js` | 12 |
| [`E2E-OPTIMIZACION-03`](E2E-OPTIMIZACION-03-hu017-unified-flow.md) | Optimización | `hu017-unified-flow.spec.js` | 4 |
| [`E2E-OPTIMIZACION-04`](E2E-OPTIMIZACION-04-hu015-rasterization.md) | Optimización | `hu015-rasterization.spec.js` | 3 |
| [`E2E-OPTIMIZACION-05`](E2E-OPTIMIZACION-05-optimization-policy-audit.md) | Optimización | `optimization-policy-audit.spec.js` | 1 |
| [`E2E-OPTIMIZACION-06`](E2E-OPTIMIZACION-06-ta037-load-feedback.md) | Optimización | `ta037-load-feedback.spec.js` | 1 |
| [`E2E-OPTIMIZACION-07`](E2E-OPTIMIZACION-07-en-ux-004-cancel.md) | Optimización | `en-ux-004-cancel.spec.js` | 1 |
