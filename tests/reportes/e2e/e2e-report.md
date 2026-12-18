# Pruebas E2E del frontend (Playwright)

Flujos completos en un navegador real contra un backend local con PostgreSQL: pedidos, clientes, inventario, optimización y confirmación. Ver las fichas en tests/e2e/docs/.

- **Fecha de ejecución:** 2026-12-18 01:32:34 (hora de Lima)
- **Estado:** CON FALLOS
- **Resultado:** 158/160 aprobadas; 0 fallidas; 2 con error; 0 omitidas; 479.5 s
- **Entorno:** Linux 6.18.33.2-microsoft-standard-WSL2, Node v22.20.0, 32 CPU
- **PDF:** `e2e-latest.pdf` · **Captura de la terminal:** `e2e-terminal.png`

## Comando

```
npx playwright test
```

## Resultado por archivo

| Archivo | Total | Aprobadas | Fallidas | Omitidas | Segundos |
|---|---:|---:|---:|---:|---:|
| `en-ux-004-cancel.spec.js` | 2 | 2 | 0 | 0 | 7.72 |
| `hu007-custom-piece.spec.js` | 30 | 30 | 0 | 0 | 20.11 |
| `hu007-order-integration.spec.js` | 6 | 6 | 0 | 0 | 10.73 |
| `hu012-client-order.spec.js` | 8 | 8 | 0 | 0 | 11.75 |
| `hu014-inventory-writeoff.spec.js` | 4 | 4 | 0 | 0 | 4.87 |
| `hu015-rasterization.spec.js` | 6 | 6 | 0 | 0 | 9.19 |
| `hu017-unified-flow.spec.js` | 8 | 8 | 0 | 0 | 21.62 |
| `hu018-bulk-import.spec.js` | 6 | 6 | 0 | 0 | 8.11 |
| `optimization-comparison.spec.js` | 26 | 24 | 2 | 0 | 168.95 |
| `optimization-policy-audit.spec.js` | 4 | 4 | 0 | 0 | 27.09 |
| `s1-optimization-ui.spec.js` | 24 | 24 | 0 | 0 | 83.49 |
| `s1-post-review.spec.js` | 4 | 4 | 0 | 0 | 9.66 |
| `sse-live-orders.spec.js` | 2 | 2 | 0 | 0 | 42.36 |
| `ta-dashboard.spec.js` | 22 | 22 | 0 | 0 | 32.43 |
| `ta036-retazo-personalizado.spec.js` | 2 | 2 | 0 | 0 | 2.83 |
| `ta037-load-feedback.spec.js` | 2 | 2 | 0 | 0 | 4.74 |
| `ta046-keyboard.spec.js` | 4 | 4 | 0 | 0 | 4.07 |

## Pruebas fallidas

- `optimization-comparison.spec.js` — TA-043 B02 smoke: historia v1 y FF intacta después del upgrade PostgreSQL: Command failed: python -c """B02 schema round-trip on the private PostgreSQL started for this Playwright phase."""
- `optimization-comparison.spec.js` — TA-043 B02 smoke: historia v1 y FF intacta después del upgrade PostgreSQL: Command failed: python -c """B02 schema round-trip on the private PostgreSQL started for this Playwright phase."""
