# Reportes de pruebas

Cada carpeta `tests/reportes/<tipo>/` guarda cuatro archivos:

| Archivo | Quién lo crea | Contenido |
|---|---|---|
| `<tipo>-report.md` | `npm run test:report -- <tipo>` | Fecha (hora de Lima), comando, totales y detalle por archivo |
| `<tipo>-report.json` | el mismo comando | Los mismos datos en formato máquina |
| `<tipo>-latest.pdf` | el mismo comando (Chromium de Playwright) | Versión imprimible del reporte |
| `<tipo>-terminal.png` | el integrante, con Win+Shift+S | Captura de la terminal al terminar |

Tipos: `unitarias`, `componentes`, `lint` y `e2e`.

El veredicto es **APROBADO** solo si no hay fallos ni errores. Un reporte con
fallos también se sube: muestra el estado real del sistema.
