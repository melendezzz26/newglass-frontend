# Validaciones y mensajes de error del frontend

Fecha: 2026-12-09. Rama: `claude/project-thread-1qo1xu`, sobre `main` en `2b5ca4d`.

Este documento lista cada cambio de esta entrega, por qué se hizo y cómo se prueba.
Se mantiene la arquitectura actual: organización por features, sin router ni gestor de
estado global. No se cambió ningún contrato con el backend.

Decisión del usuario aplicada: **solo límites técnicos de la base de datos**. No se añaden
reglas de taller (por ejemplo, un rango de 10 a 6000 mm). Si una pieza no cabe en ninguna
plancha se muestra un aviso, pero el pedido se puede guardar igual.

## 1. Mensajes de error HTTP unificados

**Archivos:** `src/shared/httpErrors.js` (nuevo), `src/shared/apiRequest.js`,
`authApi.js`, `usersApi.js`, `inventoryApi.js`, `clientsApi.js`.

**Qué cambia**

- Un solo módulo define los mensajes en español para cada estado: sin conexión, tiempo
  agotado, 400, 401, 403, 404, 408, 409, 413, 422, 429, 500, 502, 503 y 504.
- Un 5xx **nunca** muestra el `detail` del servidor. Antes, inventario, usuarios y
  autenticación mostraban cualquier `detail`, también el de un error 500, que puede traer
  texto técnico (por ejemplo, un error de PostgreSQL).
- Los 502, 503 y 504 explican que el servidor no está disponible o está ocupado. Antes caían
  en «No se pudo completar la solicitud».
- Un 422 de FastAPI (lista de `{loc, msg, type}`) se traduce a frases cortas, por ejemplo
  «Revisa los datos: Ancho: debe ser mayor que cero.». Solo se traducen tipos conocidos; si no
  se reconoce, se usa el texto de la feature. El mensaje en inglés del backend nunca llega a
  la pantalla.
- Inventario, usuarios, clientes y autenticación ahora tienen **tiempo máximo de 30 s**.
  Antes, un backend colgado dejaba la pantalla cargando para siempre. `createApiRequest`
  aplica el mismo valor por defecto, y quien pasa `timeoutMs` conserva su valor.

**Por qué:** la auditoría (F09) encontró ocho transportes HTTP con mensajes, timeouts y manejo
del 401 distintos. Este cambio no fusiona los ocho clientes, porque eso sería un refactor más
grande y arriesgado. Sí hace que todos usen las mismas reglas de mensajes y de tiempo de espera.

**Pruebas:** `src/shared/__tests__/httpErrors.test.js`. Se ajustaron tres pruebas existentes
que esperaban ver el `detail` de un 500.

## 2. Pantalla en blanco ante un error de interfaz (F13)

**Archivos:** `src/shared/components/feedback/ErrorBoundary.jsx` (nuevo), `App.jsx`, `main.jsx`.

**Qué cambia:** cada vista va envuelta en un `ErrorBoundary`, y la aplicación completa en otro.
Si un componente falla, por ejemplo por un `RunContractError` al recibir un campo nuevo del
backend, aparece este mensaje: «Esta sección no se pudo mostrar. Tus datos guardados no se
perdieron». Debajo hay tres botones: **Reintentar**, **Volver al inicio** y **Recargar
página**. Al cambiar de vista, el aviso se reinicia solo. El detalle técnico se registra en
la consola, pero no se muestra en pantalla.

**Por qué:** antes cualquier excepción de render dejaba la pantalla en blanco, y la única
salida era recargar.

**Pruebas:** `src/shared/components/__tests__/ErrorBoundary.test.jsx`.

## 3. Aviso de «sin conexión»

**Archivo:** `src/shared/components/feedback/ConnectionNotice.jsx` (nuevo).

**Qué cambia:** cuando el navegador pierde la red aparece una franja fija: «Sin conexión a
internet. Los cambios no se pueden guardar hasta que vuelva la conexión». Desaparece sola al
volver la conexión.

**Por qué:** la persona usuaria se enteraba del corte solo cuando fallaba una operación.

## 4. Sesión cuando el backend está caído

**Archivos:** `useSession.js`, `App.jsx`.

**Qué cambia:** al abrir la aplicación con una sesión guardada, se pregunta al backend si sigue
vigente (`/me`). Si esa consulta falla por un problema temporal (sin conexión, tiempo agotado,
429 o 5xx), **se conserva la sesión** y se muestra «No se pudo comprobar tu sesión» con dos
opciones: **Reintentar** e **Iniciar sesión de nuevo**. Un 401 sigue borrando la sesión y
lleva al inicio de sesión.

**Por qué:** antes, si el backend estaba caído o reiniciándose, la persona caía al formulario
de inicio de sesión como si su sesión hubiera vencido. Esto corresponde al escenario de
prueba «el backend cae».

**Pruebas:** `src/features/authentication/__tests__/sessionCheck.test.jsx` (conexión rechazada,
503, 401 y descarte manual).

## 5. Reintentar donde faltaba

**Archivos:** `InventoryPage.jsx`, `GestionPedidos.jsx`, `UsersPage.jsx`.

**Qué cambia:** cuando falla la carga del inventario, del listado de pedidos o del listado de
usuarios, aparece un botón **Reintentar** que vuelve a consultar sin recargar la página.

**Por qué:** antes el error quedaba fijo y había que recargar el navegador o cambiar de vista.
El tablero, el historial de movimientos, el catálogo de pedidos y el origen de retazos ya
tenían reintento.

## 6. Límites técnicos de la base en los formularios

**Archivos:** `src/shared/numericLimits.js` (nuevo), `RegistrarPlanchaForm.jsx`,
`RegistrarRetazoForm.jsx`, `FormularioPedido.jsx`.

| Campo | Columna en la base | Regla en el frontend |
|---|---|---|
| Ancho y alto de plancha | `NUMERIC(10, 2)` | > 0, ≤ 99.999.999,99 mm, máximo 2 decimales |
| Medidas de retazo y de pieza (ancho, alto, radio) | área `NUMERIC(18, 2)` | Igual que las planchas |
| Cantidad de planchas | `INTEGER` | Entero, ≥ 1 al registrar y ≥ 0 al editar, ≤ 2.147.483.647 |
| Cantidad por pieza de pedido | regla de dominio | Sin cambios: de 1 a 500 (`MAX_ORDER_UNITS`) |
| Ancho, alto, diámetro o caja del polígono de una pieza de pedido | límite del optimizador (backend, rama `claude/project-thread-o2c86w`) | ≤ 4000 mm, con el mismo mensaje del backend: «Cada medida de la pieza debe ser como máximo 4000 mm (ancho, alto o diámetro).» Lo añadió el backend porque el optimizador no puede cortar piezas más grandes; queda pendiente que el usuario lo confirme. |

**Por qué:** el backend acepta cualquier `Decimal > 0` y cualquier entero positivo, pero la
base no puede guardar valores mayores ni más decimales que su columna. Antes, un valor como
`1e12` o una cantidad de 11 cifras pasaba la validación del navegador y terminaba en un
error 500. También aviso al hilo del backend para que añada los mismos topes y responda 422.

**Pruebas:** `src/shared/__tests__/numericLimits.test.js` y
`src/features/inventory/__tests__/PlanchaLimits.test.jsx`.

## 7. Aviso de pieza que no cabe en ninguna plancha

**Archivos:** `src/features/orders/sheetFit.js` (nuevo), `FormularioPedido.jsx`,
`GestionPedidos.jsx` (pasa `user` al formulario), `NuevoPedido.css`.

**Qué cambia:** si la persona usuaria tiene permiso para ver el inventario, el formulario de
pedido consulta las planchas con stock y muestra dos avisos que no bloquean:

- En el grupo de vidrio: «No hay planchas con stock para este vidrio y espesor».
- En la pieza: «Esta pieza es más grande que todas las planchas con stock… (la mayor mide
  2440 × 1830 mm)». Se considera la pieza girada 90°. En un polígono el aviso dice «podría no
  caber», porque se compara su caja envolvente.

Si no hay permiso o la consulta falla, no se muestra ningún aviso y el formulario funciona igual.

**Por qué:** hasta ahora la persona usuaria descubría en la optimización que una pieza quedaba
sin colocar. El usuario pidió un aviso y no una regla que bloquee.

**Pruebas:** `src/features/orders/__tests__/sheetFit.test.js`.

## 8. Formularios de usuario y de cliente

**Archivos:** `userFormRules.js`, `OrderClientSelector.jsx`.

- **Usuario:** los nombres deben empezar con una letra, porque el backend genera el usuario de
  acceso con esa inicial (`generate_access_username`). Nombres y apellidos admiten como máximo
  100 caracteres después de normalizar los espacios. La contraseña admite como máximo 72
  bytes, que es el límite de bcrypt: una contraseña con tildes puede pasar el límite de 72
  caracteres del campo y aun así superar los 72 bytes. Antes, estos tres casos solo los
  detectaba el backend.
- **Cliente:** antes, si faltaba el nombre, el botón «Registrar y seleccionar» quedaba
  deshabilitado sin explicar por qué. Ahora está activo y, al pulsarlo, muestra «Ingresa el
  nombre o la razón social» junto al campo. Además, el formulario usa `noValidate`, para que
  aparezcan los mensajes propios en español y no los avisos nativos del navegador.

**Pruebas:** `src/features/users/__tests__/userFormRules.test.js` y una prueba ajustada en
`OrderClientSelector.test.jsx`.

## Observaciones del profesor (revisión de caja negra)

Fuente: documento «DNI o RUC no debe admitir letras», sus cinco capturas y la transcripción de
la sesión. Cada punto indica qué cambio lo resuelve.

| Punto del profesor | Cambio | Archivos | Pruebas |
|---|---|---|---|
| El DNI o RUC no debe admitir letras (captura de búsqueda con «fdfdffrefffef») | En modo «DNI o RUC», el campo descarta letras y símbolos mientras se escribe, admite como máximo 11 dígitos y muestra «El DNI o RUC solo admite números». Al pasar de «Nombre» a «DNI o RUC», se borran las letras ya escritas. | `OrderClientSelector.jsx` | `OrderClientSelector.test.jsx` |
| En registrar cliente tampoco debe haber letras donde solo van números (captura con documento y teléfono en letras) | Número de documento y teléfono solo admiten dígitos, con aviso junto al campo. El tipo de documento ya era una lista DNI/RUC en `main`. El nombre y la búsqueda admiten como máximo 150 caracteres, igual que el backend. | `OrderClientSelector.jsx` | `OrderClientSelector.test.jsx` |
| Poner un límite a la cantidad (captura con «2.5e+23 piezas») | La cantidad de cada pieza admite como máximo 4 cifras, así que ya no se pueden escribir millones. Si se escribe más de 500, aparece al instante «La cantidad máxima por pieza es 500. Ingresa un número entero de 1 a 500». El total del grupo se muestra con separador de miles, nunca en notación científica, y el pie indica «N de 500 piezas». | `FormularioPedido.jsx` | `TeacherFeedback.test.jsx` |
| El botón Cancelar debería estar mejor ubicado: cancela todo el formulario (captura del pie) | Cancelar pasa a un pie propio, «Acciones del pedido», separado del contenido por una línea. Queda a la izquierda, con estilo de acción de descarte y lejos de Guardar. El pie resume el pedido completo (cliente y piezas sobre 500). Si no hay nada que cancelar (sin cliente ni piezas), el botón se deshabilita. | `FormularioPedido.jsx`, `NuevoPedido.css` | `TeacherFeedback.test.jsx` |
| Usar notificaciones del servidor para actualizar pedidos y quitar el botón «Actualizar» (captura de «Actualizar resultado») | Nuevo canal SSE (`src/shared/serverEvents.js`) que lee `GET /api/events` con `fetch` y el token en la cabecera. Cuando el canal está en vivo no hay sondeo: la lista de pedidos pendientes se vuelve a consultar solo al llegar un evento `pedido`, y la comparación abierta se recarga con un evento `comparacion`. El botón «Actualizar resultado» desaparece y en su lugar se ve «● Actualización en tiempo real». Si el backend todavía no tiene la ruta (404), o la conexión se cae y está reconectando, se vuelve a un sondeo de respaldo cada 60 s (antes era cada 15 s) y el botón vuelve a aparecer. | `serverEvents.js`, `pendingOrdersSource.js`, `comparisonController.js`, `ComparisonWorkspace.jsx`, `OptimizationPage.jsx` | `serverEvents.test.js`, `PendingOrdersRealtime.test.jsx`, `ComparisonWorkspaceV2.test.jsx` |
| Aparecen tipos de vidrio que no deberían (captura con «QA corte 1126060626-adaptive») | Son datos de prueba guardados en la base desplegada, no un fallo del frontend. Los lleva el hilo «Limpiar tipos de vidrio indebidos». El frontend ya oculta los tipos con `estado = false`. | — | — |
| Faltan pruebas del error promedio de los motores | Fuera del alcance del frontend: lo lleva el hilo de motores. | — | — |

**Contrato SSE acordado con el hilo de backend:** `GET /api/events` con `Authorization: Bearer`
y respuesta `text/event-stream`. Al conectar se envía `retry: 5000`, y después `: ping` cada
20 s. Eventos: `pedido {id_pedido, estado, accion}`, `comparacion {id, estado}` e
`inventario {tipo, id, accion}`; este último lo ignora el frontend por ahora. El servidor
responde 401 antes de abrir el stream. La reconexión espera 5 s y duplica la espera en cada
intento, hasta 60 s.

**Consultas de pedidos pendientes por usuario y hora** (con la pantalla de optimización abierta):

| Situación | Antes | Después |
|---|---|---|
| Sin cambios en los pedidos | 240 (una cada 15 s) | 1 al conectar |
| Con N cambios de pedidos en la hora | 240 | 1 + N |
| Backend sin canal SSE (respaldo) | 240 | 60 (una cada 60 s) |

Cada consulta puede pedir varias páginas si hay más de 100 pedidos pendientes.

**Prueba de punta a punta con dos usuarios** (backend en la rama `claude/project-thread-o2c86w`
con PostgreSQL 16 local; frontend con `VITE_OPTIMIZATION_MODE=distributed-v2`, como en Pages):

1. Un administrador abre Optimización. Aparece «● Actualización en tiempo real» y no hay botón
   «Actualizar resultado».
2. Desde otra sesión, un operario registra un pedido por la API.
3. El pedido nuevo aparece en la pantalla del administrador **49 ms** después, sin recargar.
4. Durante 40 s sin cambios, la pantalla hizo **0** consultas a `/api/orders`.

El stream entregó `retry: 5000`, `event: conectado` y `event: pedido {"accion":"creado",...}`, con
`Cache-Control: no-cache` y `X-Accel-Buffering: no`. Las capturas están en
`/mnt/project-files/frontend-validaciones/evidencia/`: `sse-pedido-nuevo-sin-recargar.png`,
`pedido-cantidad-limite-y-pie.png` y `cliente-documento-solo-numeros.png`. En esta última, al
escribir «fdf20ab6» en el documento quedó «206».

## Resultado de las pruebas

| Suite | Antes | Después |
|---|---|---|
| Unitarias (`node --test`) | 222 / 222 | 222 / 222 |
| Componentes (Vitest) | 677 / 677 | 750 / 750 |
| `eslint .` | Sin errores | Sin errores |
| `vite build` | Correcto | Correcto |

Las pruebas E2E (Playwright) necesitan el backend con PostgreSQL y no se ejecutaron en este
entorno. Las ejecuta el CI del PR.

## Pendiente, fuera de este alcance

- Unificar los ocho clientes HTTP en uno solo (resto de F09). Ahora ya comparten mensajes y
  timeouts, lo que reduce el riesgo.
- Rutas hash para que una recarga conserve la vista (la otra mitad de F13).
- Lectura tolerante de contratos (F08): sigue siendo estricta. Con el `ErrorBoundary`, un campo
  nuevo del backend ya no deja la pantalla en blanco.
- Que el backend aplique los mismos topes numéricos y responda 422 en lugar de 500. Lo avisé
  al hilo de backend.
