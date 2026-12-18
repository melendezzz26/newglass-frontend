# Frontend de NewGlass

> **Repositorio independiente:** `melendezzz26/newglass-frontend`.
> Los comandos se ejecutan desde su raíz. La API se desarrolla en
> [newglass-backend](https://github.com/melendezzz26/newglass-backend);
> este frontend nunca se conecta directamente a PostgreSQL.
> Procedencia y trazabilidad: [docs/MIGRATION.md](docs/MIGRATION.md).


## Optimización comparativa FF/BF/WF

La vista principal de Optimización usa la API `comparison-v1`: tres pestañas de
motor y una de comparación, fases reales, solicitud original, elección manual y
confirmación del elegido. Las unidades de esta entrega siguen siendo mm/mm².
Consultar la [guía del contrato](https://github.com/melendezzz26/optimizador-vidrio/blob/137f2ccd7a542c73e99fd40a792287595cdcd9c8/docs/contracts/optimization/comparison-v1.md)
y la [evidencia de integración](https://github.com/melendezzz26/optimizador-vidrio/blob/137f2ccd7a542c73e99fd40a792287595cdcd9c8/docs/evidence/sprint-02/OPT-MULTIMOTOR-VISUAL/README.md).

Las máscaras y eventos son temporales; los resultados y medidas guardadas se
recuperan desde la API. Pausar la vista o cambiar pestaña no detiene el cálculo.
`first-fit-compatibility.html` es una entrada de pruebas para el recorrido FF
histórico, excluida del build productivo. Los E2E comparativos usan la entrada
principal y servicios reales, con PostgreSQL temporal.

## Experimentación: seis motores sobre 100 pedidos

Experimento reproducible que compara los seis motores de optimización (FF, BF, WF, HF, M5 y M6-BS) sobre **100 pedidos (3665 piezas)** generados con semilla fija, usando el código real del backend en el commit `106d6f4`. Cada pedido se resolvió con los seis motores (600 ejecuciones, todas completas, 7,0 min en Colab) con resolución 5 mm, margen 5 mm, separación 3 mm, retazo mínimo 100 mm, plancha 2440 × 1830 mm y paso angular de 5°. La comprobación de determinismo repitió 30 ejecuciones con resultados idénticos (30/30).

[![Abrir en Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/melendezzz26/newglass-backend/blob/main/docs/evidence/experimentacion-pedidos/Experimentacion_Seis_Motores_Pedidos.ipynb)

| Motor | Error medio vs. mejor (%) | Mejor solución (% de pedidos) | Exceso de merma (pp) | Merma media (m²) | Retazo recuperable (m²) | Planchas totales | Trazos por pedido | Aprovechamiento (%) | Tiempo medio (s) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| FF | 7,09 | 6 | 6,03 | 2,15 | 4,06 | 473 | 96,8 | 67,27 | 0,45 |
| BF | **2,29** | **32** | **1,52** | **1,54** | 4,00 | **458** | **94,9** | **69,91** | 0,71 |
| WF | 2,75 | 26 | 1,67 | 1,57 | 4,28 | 465 | 96,3 | 69,32 | 0,54 |
| HF | 3,25 | 16 | 2,41 | 1,65 | 4,07 | 462 | 96,8 | 69,32 | 0,92 |
| M5 | 5,64 | 3 | 3,61 | 1,84 | **4,50** | 476 | 103,2 | 67,63 | 0,56 |
| M6-BS | 5,56 | 29 | **1,52** | 1,54 | 4,35 | 466 | 97,5 | 68,18 | 1,04 |

La prueba de Friedman rechaza la igualdad entre motores en exceso de merma (χ² = 151,4; W = 0,303), planchas (χ² = 29,8; p = 1,6·10⁻⁵), trazos (χ² = 88,3) y tiempo (χ² = 410,4; W = 0,821), todas con p < 0,001. El par más parecido (BF–WF) difiere en el 87 % de los pedidos.

![Comparación de los seis motores](https://raw.githubusercontent.com/melendezzz26/newglass-backend/main/docs/evidence/experimentacion-pedidos/resultados_experimento/01_resumen_motores.png)

**Cómo reproducirlo.** Abrir el notebook en Colab y ejecutar todo (Entorno de ejecución → Ejecutar todo). El notebook clona el backend en el commit `106d6f4`, genera los 100 pedidos con la semilla `2026`, corre los seis motores y guarda las tablas y figuras en `resultados_experimento/`. Notebook, datos y resultados: [`docs/evidence/experimentacion-pedidos`](https://github.com/melendezzz26/newglass-backend/tree/main/docs/evidence/experimentacion-pedidos) del backend.

## Build Staging (TA-DEPLOY-001 T05)

`npm run build` conserva el build local. Para el artefacto Pages, suministrar
`VITE_API_URL` externamente y ejecutar `npm run build:staging`, seguido de
`npm run check:staging`. El modo staging fija `/newglass-frontend/` y rechaza
API ausente, HTTP, localhost/loopback o URL con credenciales/query/fragmento.
No existe una URL productiva predeterminada. El build normal no debe publicarse
en Pages; el workflow de publicación debe usar exclusivamente el modo staging.

`VITE_*` es configuración pública incluida en JS, nunca un lugar para secretos.
`check:staging` comprueba base/archivos de assets y patrones prohibidos en el
bundle; es un control estático, no certifica conectividad ni detecta todo secreto
posible. Desarrollo mantiene el fallback local autorizado.

El editor se abre desde Nuevo pedido → Agregar pieza → Forma: Polígono convexo.
Permanece dentro de la SPA; no se publica `/editor-pieza` como ruta física.
Una recarga de la URL base reinicia la vista/formulario; no persiste borradores.
La carga/recarga en Pages real y su API/CORS se validan durante T07.

Interfaz web con React y Vite, organizada progresivamente por funcionalidades.
El entorno de pruebas HU-007 utiliza Node.js **24.21.0** y npm **11.19.0**.
Para las nuevas dependencias de pruebas, usar Node 22.22.2+, 24.15.0+ o 26+,
según los rangos de sus `engines`; Node 22.16.0 del entorno anterior ya no basta.
Los comandos se ejecutan desde la raíz del repositorio.

## Instalación

```bash
npm ci
```

`npm ci` instala las versiones registradas en `package-lock.json`. Conservar ese
archivo en Git; los cambios de dependencias corresponden a tareas específicas.
Si PowerShell bloquea `npm.ps1`, usar `npm.cmd` con los mismos argumentos.

## Desarrollo y validación

```bash
npm run dev
npm run lint
npm run build
```

- `dev`: inicia Vite; consultar la URL indicada por la terminal.
- `lint`: ejecuta ESLint sobre el proyecto.
- `build`: genera el sitio en `dist/`, directorio ya ignorado por Git.

Para revisar localmente el build:

```bash
npm run preview
```

## Pruebas y compatibilidad entre repositorios

El CI de este repositorio ejecuta `npm ci`, `npm run test:unit`,
`npm run test:component`, `npm run lint` y `npm run build`.
También ejecuta Playwright E2E contra **dos checkouts Git independientes**
(frontend y backend), con PostgreSQL temporal y Chromium administrado. El CI
usa `main` del backend por defecto y conserva el SHA exacto en
`backend-sha.txt`, junto con la evidencia de Playwright. Para reproducir la
pareja archivada en [.github/backend-e2e.sha](.github/backend-e2e.sha),
seleccionar `pinned` al lanzar el workflow manualmente.

El [laboratorio multiusuario](docs/specs/EN-CONC-001-frontend-multiusuario.md#pruebas)
cubre la cola distribuida con una y dos plazas, cuatro solicitantes y stock sintético.
El [informe TA-QA-008](docs/evidence/sprint-02/TA-QA-008/README.md)
recoge la matriz de interfaz y sus condiciones de reproducción.

Para reproducir E2E localmente, clonar los repositorios como carpetas hermanas:

```text
newglass-workspace/
    frontend/    # git clone .../newglass-frontend.git frontend
    backend/     # git clone .../newglass-backend.git backend
```

Preparar las dependencias Python 3.11 de `backend/requirements.txt`, Node 22
compatible y PostgreSQL temporal según la configuración de pruebas del backend.
Playwright inicia `python -m tests.e2e_server` desde `../backend` y Vite en
`http://127.0.0.1:5173`. Requiere tener libres esos puertos. El backend de
pruebas utiliza PostgreSQL aislado y **no** debe apuntar a Supabase Staging.

```bash
npm ci
npm run test:unit
npm run test:component
npm run lint
npm run build
# En Linux/WSL con Chromium de Playwright disponible y backend hermano:
npx playwright install --with-deps chromium
PLAYWRIGHT_CHANNEL=chromium node scripts/run-e2e-phases.js
```

El orquestador E2E ejecuta las fases `b02` y `remaining` en procesos de prueba
separados para proteger el smoke de migración PostgreSQL y los escenarios
comerciales. El gate de E2E falla ante omisiones críticas y conserva reportes
en `test-results/e2e-phases/` y `playwright-report/e2e-phases/`.
No se deshabilitan esos controles para conseguir un resultado verde.

### Reportes de pruebas

`npm run test:report -- <tipo>` (`unitarias`, `componentes`, `lint` o `e2e`)
ejecuta la suite y guarda en `tests/reportes/<tipo>/` un reporte Markdown, JSON y
PDF con los números reales del ejecutor. La guía completa está en
[tests/README.md](tests/README.md), junto con las
[fichas E2E](tests/e2e/docs/README.md) y la
[matriz de casos de prueba](tests/casos-de-prueba/README.md). Las pruebas del
backend, incluidas carga y estrés, están en `newglass-backend/tests/`.

La [evidencia histórica HU-007](https://github.com/melendezzz26/optimizador-vidrio/blob/137f2ccd7a542c73e99fd40a792287595cdcd9c8/docs/evidence/sprint-01/HU-007/t01-t02-pruebas-frontend.md)
sigue disponible; el flujo actual de E2E es más amplio que esa entrega inicial.

## Organización por features

```text
src/
    features/
        authentication/
        users/
        inventory/
        orders/
        optimization/
        results/
        configuration/
    shared/
    pages/            Código actual conservado temporalmente
    assets/
```

La funcionalidad nueva se desarrolla en `src/features/<feature>/`.
El frontend no replica las capas Clean Architecture del backend: componentes,
hooks, estado y acceso a API se organizan dentro de cada feature según necesidad.
`src/shared/` se reserva para código reutilizable por varias features.

El inicio de sesión ya se migró a `src/features/authentication/` (HU-001).
`src/pages/NuevoPedido.jsx`, sus estilos y sus imports permanecen en la ruta
actual hasta que su responsable los migre con validación.

## Atributos de calidad (ISO/IEC 25010 y 25023)

La norma **ISO/IEC 25010** define *qué* características de calidad tiene un producto de software
(nueve en su versión 2023) y la **ISO/IEC 25023** define *cómo medirlas* con métricas
cuantitativas. Para NewGlass elegimos las cinco más importantes para un taller que usa la web
desde varias computadoras y celulares: **desempeño, usabilidad, seguridad, fiabilidad y
mantenibilidad**.

Todas las pruebas se ejecutaron el **15/12/2026** contra el sistema publicado
(web <https://melendezzz26.github.io/newglass-frontend/> y API en Heroku). Cada resultado tiene
su captura y su archivo original en [`docs/calidad/`](docs/calidad/), para que cualquiera
pueda abrirlo o repetir la prueba.

| # | Atributo (ISO/IEC 25010) | Métrica (ISO/IEC 25023) | Herramienta | Meta | Resultado | Estado |
|---|---|---|---|---|---|---|
| 1 | Eficiencia de desempeño | Tiempo de respuesta (p95) con 100 usuarios simultáneos | Locust 2.48 | ≤ 1000 ms | **140 ms** (mediana 46 ms) | ✅ |
| 1 | Eficiencia de desempeño | Capacidad: usuarios simultáneos atendidos | Locust | 100 | **100 usuarios, 87,8 peticiones/s** | ✅ |
| 2 | Usabilidad (capacidad de interacción) | Accesibilidad (WCAG) en escritorio y móvil | Lighthouse 13 | ≥ 90 | **100 / 100** | ✅ |
| 2 | Usabilidad | Satisfacción del usuario (SUS) | Cuestionario SUS | ≥ 68 | Plantilla lista, se aplica con usuarios reales | ⏳ |
| 3 | Seguridad | Vulnerabilidades conocidas en dependencias | npm audit, pip-audit | 0 en producción | **0** (frontend y backend) | ✅ |
| 3 | Seguridad | Cabeceras de protección en la API | curl | 5 / 5 | **5 / 5** | ✅ |
| 3 | Seguridad | Hallazgos de análisis estático | bandit | 0 altos | **0 altos** (2 falsos positivos) | ✅ |
| 4 | Fiabilidad | Tasa de fallas bajo carga | Locust | ≤ 1 % | **0,03 %** (2 de 7283) | ✅ |
| 4 | Fiabilidad | Disponibilidad (consulta cada 5 s, ~10 min) | Sonda propia | ≥ 99 % | **100 %** web y API (116/116) | ✅ |
| 5 | Mantenibilidad | Complejidad ciclomática promedio | radon | ≤ 10 | **4,1** (91 % de funciones ≤ 10) | ✅ |
| 5 | Mantenibilidad | Índice de mantenibilidad promedio | radon | ≥ 20 (A) | **69 / 100** | ✅ |
| 5 | Mantenibilidad | Cobertura de pruebas del backend | pytest-cov | ≥ 60 % | **62 %** (solo unitarias) | ✅ |
| 5 | Mantenibilidad | Errores de estilo en el frontend | ESLint | 0 | **0 errores, 0 avisos** | ✅ |

### 1. Eficiencia de desempeño — prueba de carga con Locust

**Qué se midió:** cuántos usuarios a la vez soporta el sistema y qué tan rápido responde.
**Cómo:** el script [`locustfile.py`](docs/calidad/desempeno/locustfile.py) simula dos tipos de
usuario: un *visitante web* que abre la página y descarga sus archivos JS/CSS, y un *usuario de la
API* que consulta el estado del backend y una ruta protegida (debe responder 401 sin sesión).
La carga sube por escalones: 10 → 25 → 50 → 100 usuarios, 45 s cada uno (3 minutos en total).

```bash
pip install locust
cd docs/calidad/desempeno
locust -f locustfile.py --headless --html informe-locust.html --csv locust
# o sin --headless para ver el panel en http://localhost:8089
```

Panel de Locust durante la prueba, con 100 usuarios conectados:

![Estadísticas de Locust con 100 usuarios](docs/calidad/desempeno/locust-estadisticas.png)

Gráficos de la prueba: peticiones por segundo, tiempos de respuesta (percentil 50 y 95) y
número de usuarios en cada escalón:

![Gráficos de Locust](docs/calidad/desempeno/locust-graficos.png)

Informe final generado por Locust:

![Informe de Locust](docs/calidad/desempeno/informe-locust.png)

**Resultado:** 7283 peticiones en 3 minutos; mediana de 46 ms, percentil 95 de 140 ms y
máximo de 679 ms. El tiempo de respuesta no creció al pasar de 10 a 100 usuarios (los picos de
~400 ms coinciden con el momento en que entran los nuevos usuarios de cada escalón).

**Archivos:** [informe HTML de Locust](docs/calidad/desempeno/informe-locust.html) ·
[estadísticas CSV](docs/calidad/desempeno/locust_stats.csv) ·
[historial segundo a segundo](docs/calidad/desempeno/locust_stats_history.csv) ·
[fallas](docs/calidad/desempeno/locust_failures.csv)

> La optimización de cortes no se incluyó en la carga: por diseño el servidor gratuito atiende
> **una comparación a la vez** y las demás esperan en cola (ver restricciones del Project Charter).
> Por eso la carga mide las rutas que sí usan muchos usuarios al mismo tiempo.

### 2. Usabilidad — Lighthouse y cuestionario SUS

**Qué se midió:** si la web es fácil de usar y accesible (contraste, etiquetas, tamaño de los
botones, uso desde el celular). **Cómo:** Google Lighthouse sobre la página publicada, en modo
escritorio y en modo móvil.

```bash
npx lighthouse https://melendezzz26.github.io/newglass-frontend/ --preset=desktop --output html
npx lighthouse https://melendezzz26.github.io/newglass-frontend/ --output html   # móvil
```

| Modo | Rendimiento | Accesibilidad | Buenas prácticas | SEO | Primer contenido | Mayor contenido |
|---|---|---|---|---|---|---|
| Escritorio | 100 | 100 | 100 | 90 | 0,4 s | 0,6 s |
| Móvil | 100 | 100 | 100 | 90 | 0,9 s | 0,9 s |

Lighthouse en escritorio:

![Lighthouse escritorio](docs/calidad/usabilidad/lighthouse-escritorio.png)

Lighthouse en móvil:

![Lighthouse móvil](docs/calidad/usabilidad/lighthouse-movil.png)

La página evaluada, tal como la ve el usuario en computadora y en celular:

| Escritorio | Celular |
|---|---|
| ![Login en escritorio](docs/calidad/usabilidad/pantalla-login-escritorio.png) | ![Login en celular](docs/calidad/usabilidad/pantalla-login-movil.png) |

El SEO queda en 90 porque la página no tiene `meta description`; no afecta a los usuarios del
taller. La satisfacción de los usuarios se mide con el
[cuestionario SUS](docs/calidad/usabilidad/cuestionario-sus.md) (10 preguntas, meta ≥ 68), que se
aplica a los operarios y supervisores reales después de usar el sistema.

**Archivos:** [informe Lighthouse escritorio](docs/calidad/usabilidad/lighthouse-escritorio.report.html) ·
[informe Lighthouse móvil](docs/calidad/usabilidad/lighthouse-movil.report.html) ·
[JSON escritorio](docs/calidad/usabilidad/lighthouse-escritorio.report.json) ·
[JSON móvil](docs/calidad/usabilidad/lighthouse-movil.report.json)

### 3. Seguridad — dependencias, análisis estático y cabeceras

**Qué se midió:** si las librerías tienen vulnerabilidades conocidas, si el código tiene
patrones inseguros y si la API envía las cabeceras que protegen al navegador.

```bash
npm audit --omit=dev                        # frontend
pip-audit -r requirements.txt               # backend
bandit -r app                               # backend, análisis estático
curl -sS -D - -o /dev/null <url>            # cabeceras HTTP
```

![Informe de seguridad](docs/calidad/seguridad/informe-seguridad.png)

**Resultado:** 0 vulnerabilidades en las dependencias de producción (la única alerta de npm es
de nivel bajo y está en una herramienta de desarrollo que no llega al navegador); 0 en los 39
paquetes del backend; bandit no encontró problemas altos y sus dos avisos son falsos positivos
explicados en el informe. La API envía las 5 cabeceras de protección. GitHub Pages no permite
configurar cabeceras propias, por eso la web no las tiene; los datos sensibles siempre pasan por
la API. La auditoría OWASP ZAP previa está en el repositorio del backend
(`docs/seguridad/INFORME_SEGURIDAD_OWASP_ZAP.md`).

**Archivos:** [informe HTML](docs/calidad/seguridad/informe-seguridad.html) ·
[npm audit](docs/calidad/seguridad/npm-audit.json) ·
[pip-audit](docs/calidad/seguridad/pip-audit-backend.json) ·
[bandit](docs/calidad/seguridad/bandit-backend.json) ·
[cabeceras](docs/calidad/seguridad/cabeceras-http.txt)

### 4. Fiabilidad — tasa de fallas y disponibilidad

**Qué se midió:** si el sistema sigue respondiendo bien bajo carga y si está disponible durante
un periodo continuo. **Cómo:** la tasa de fallas sale de la prueba de Locust; la disponibilidad,
de la sonda [`sonda_disponibilidad.py`](docs/calidad/fiabilidad/sonda_disponibilidad.py), que
consulta la web y la API cada 10 segundos durante 30 minutos y guarda cada respuesta.

```bash
python docs/calidad/fiabilidad/sonda_disponibilidad.py 1800 10   # 30 minutos, cada 10 s
```

![Disponibilidad de la web y la API](docs/calidad/fiabilidad/disponibilidad.png)

**Resultado (16/12/2026, 00:44 a 01:14, ejecutada por Andro Quispe Cecías):** 178 de 178
consultas correctas en la web y 178 de 178 en la API (100 %), con una mediana de 16 ms y 109 ms.
La primera consulta tarda más (~600 a 800 ms) porque abre la conexión segura. Bajo carga, solo 2 de 7283 peticiones fallaron (0,03 %): fueron cortes de conexión de
la página de inicio, sin errores del servidor. Además, en cada cambio GitHub Actions ejecuta
4120 pruebas del backend y 995 del frontend antes de publicar.

**Archivos:** [muestras de disponibilidad (CSV)](docs/calidad/fiabilidad/disponibilidad.csv) ·
[captura de la terminal](docs/calidad/fiabilidad/disponibilidad-terminal.png) ·
[fallas bajo carga](docs/calidad/desempeno/locust_failures.csv)

### 5. Mantenibilidad — complejidad, cobertura y estilo

**Qué se midió:** qué tan fácil es entender, probar y cambiar el código.

```bash
radon cc app -s -a        # complejidad ciclomática (backend)
radon mi app -s           # índice de mantenibilidad (backend)
pytest tests/unit --cov=app --cov-report=html   # cobertura (backend)
npx eslint .              # estilo y errores (frontend)
```

![Resumen de mantenibilidad](docs/calidad/mantenibilidad/informe-mantenibilidad.png)

Distribución de la complejidad: el 79 % de las 1766 funciones del backend son simples (rango A):

![Complejidad ciclomática](docs/calidad/mantenibilidad/complejidad-backend.png)

Informe de cobertura de pytest-cov (62 % solo con pruebas unitarias):

![Cobertura del backend](docs/calidad/mantenibilidad/cobertura-backend.png)

**Archivos:** [informe HTML](docs/calidad/mantenibilidad/informe-mantenibilidad.html) ·
[radon complejidad](docs/calidad/mantenibilidad/radon-complejidad-backend.txt) ·
[radon índice](docs/calidad/mantenibilidad/radon-mantenibilidad-backend.txt) ·
[ESLint](docs/calidad/mantenibilidad/eslint-frontend.json)

## Conexión con el backend

El frontend llama a la API en `http://127.0.0.1:8000`. Para usar otra dirección,
copiar `.env.example` como `.env.local` y ajustar `VITE_API_URL`. El backend
solo acepta peticiones desde `http://localhost:5173` y `http://127.0.0.1:5173`.

Consultar la [guía de desarrollo](../CONTRIBUTING.md), las
[convenciones de features](src/features/README.md) y los
[límites de shared](src/shared/README.md).

## Versión evaluada y licencia

La versión entregada para evaluación queda fijada con la release etiquetada
[`v1.0.0`](https://github.com/melendezzz26/newglass-frontend/releases/tag/v1.0.0), que apunta a un
commit concreto de `main`. El backend tiene su propia release
[`v1.0.0`](https://github.com/melendezzz26/newglass-backend/releases/tag/v1.0.0).

- **Código:** licencia [MIT](LICENSE).
- **Datos y evidencia** (`docs/calidad/`, `docs/evidence/`, `tests/casos-de-prueba/`, `tests/reportes/`):
  [CC BY 4.0](LICENSE-DATA.md).

Autores: Fabricio Meléndez, Andro Quispe Cecías, Luis Ibáñez y Fabricio Aguilar.
