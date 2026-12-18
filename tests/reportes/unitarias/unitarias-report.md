# Pruebas unitarias del frontend

Modelos y reglas de la interfaz probados de forma aislada con node --test: geometría, importación CSV, progreso de optimización y validaciones.

- **Fecha de ejecución:** 2026-12-18 01:16:47 (hora de Lima)
- **Estado:** APROBADO
- **Resultado:** 225/225 aprobadas; 0 fallidas; 0 con error; 0 omitidas; 2.8 s
- **Entorno:** Windows_NT 10.0.26300, Node v22.20.0, 32 CPU
- **PDF:** `unitarias-latest.pdf` · **Captura de la terminal:** `unitarias-terminal.png`

## Comando

```
node --test tests/unit/*.test.js
```

## Resultado por archivo

| Archivo | Total | Aprobadas | Fallidas | Omitidas | Segundos |
|---|---:|---:|---:|---:|---:|
| `tests/unit/beamFallbackModel.test.js` | 2 | 2 | 0 | 0 | 0 |
| `tests/unit/bulkImportModel.test.js` | 8 | 8 | 0 | 0 | 0 |
| `tests/unit/comparisonV2Cancellation.test.js` | 2 | 2 | 0 | 0 | 0 |
| `tests/unit/constrainedGeometry.test.js` | 22 | 22 | 0 | 0 | 0.01 |
| `tests/unit/convexityValidation.test.js` | 46 | 46 | 0 | 0 | 0.01 |
| `tests/unit/dashboardResponses.test.js` | 6 | 6 | 0 | 0 | 0 |
| `tests/unit/distributedProgress.test.js` | 4 | 4 | 0 | 0 | 0.02 |
| `tests/unit/e2eGate.test.js` | 8 | 8 | 0 | 0 | 0.26 |
| `tests/unit/e2ePhases.test.js` | 27 | 27 | 0 | 0 | 0.16 |
| `tests/unit/firstFitModel.test.js` | 10 | 10 | 0 | 0 | 0.01 |
| `tests/unit/geometryScaling.test.js` | 40 | 40 | 0 | 0 | 0.01 |
| `tests/unit/layoutEquivalenceModel.test.js` | 3 | 3 | 0 | 0 | 0.03 |
| `tests/unit/materialGroups.test.js` | 4 | 4 | 0 | 0 | 0 |
| `tests/unit/originalMeasures.test.js` | 4 | 4 | 0 | 0 | 0 |
| `tests/unit/placementScene.test.js` | 9 | 9 | 0 | 0 | 0.01 |
| `tests/unit/rasterInspection.test.js` | 2 | 2 | 0 | 0 | 0 |
| `tests/unit/runContract.test.js` | 11 | 11 | 0 | 0 | 0.01 |
| `tests/unit/staging.test.js` | 17 | 17 | 0 | 0 | 0 |

## Pruebas fallidas

Ninguna.
