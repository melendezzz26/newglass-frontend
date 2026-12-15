# Pruebas del frontend

Cada tipo de prueba tiene su carpeta y un comando que deja la evidencia en
`tests/reportes/<tipo>/` (Markdown, JSON y PDF). Los números de los reportes
salen del ejecutor real (JUnit de Vitest, node --test y Playwright, o el JSON de
ESLint); no se escriben a mano.

| Tipo | Qué prueba | Dónde está | Comando con reporte |
|---|---|---|---|
| Unitarias | Lógica pura: validaciones, cálculos, formateo | `tests/unit/` (node --test) | `npm run test:report -- unitarias` |
| Componentes | Componentes React con Testing Library | `src/**/__tests__/` (Vitest) | `npm run test:report -- componentes` |
| Lint | Estilo y errores estáticos | todo el repositorio (ESLint) | `npm run test:report -- lint` |
| E2E funcionales | Flujos completos en navegador con backend hermano | `tests/e2e/*.spec.js` (Playwright) | `npm run test:report -- e2e` |
| Fichas E2E | Objetivo, precondiciones y escenarios de cada spec | [`tests/e2e/docs/`](e2e/docs/README.md) | se llenan a mano tras ejecutar |
| Casos de prueba | Matriz de casos, caja negra y pasos por módulo | [`tests/casos-de-prueba/`](casos-de-prueba/README.md) | se llenan a mano |
| Usabilidad (SUS) | Cuestionario con personas reales | [`docs/calidad/usabilidad`](../docs/calidad/usabilidad) | encuesta manual |
| Multiusuario y manuales | Laboratorios históricos | `tests/multiuser/`, `tests/manual/` | ver cada carpeta |

Las pruebas del backend (unitarias, caja negra, integración, caja blanca, smoke,
seguridad, carga y estrés) están en el repositorio `newglass-backend`, en su
carpeta `tests/`.

## Preparación

```bash
npm ci
npx playwright install chromium   # necesario para el PDF y para E2E
```

Las E2E necesitan el backend clonado como carpeta hermana (`../backend`) o la
variable `NEWGLASS_E2E_BACKEND_DIR`, con PostgreSQL temporal. Nunca apuntan a
Staging. Ver la sección de pruebas del README principal.

## Cómo dejar la evidencia de una prueba

1. Ejecutar el comando de la tabla en la terminal de VS Code.
2. Tomar una captura de la terminal con el resumen final y guardarla como
   `tests/reportes/<tipo>/<tipo>-terminal.png`.
3. Revisar el `<tipo>-report.md` generado. Si algo falló, el reporte lo dice tal
   cual; no se edita para que aparezca aprobado.
4. Subir los cuatro archivos en una rama `pruebas/<nombre>` y abrir un PR.
