# Casos de prueba

`casos_de_prueba_newglass.xlsx` es la plantilla. Tiene:

- **Matriz de Pruebas**: 56 casos con módulo, área, rol, estado
  (PENDIENTE, PASE u OBSERVADO), severidad, responsable, fecha y comentarios.
- **Resumen**: conteos por estado y módulo con fórmulas `COUNTIFS`.
- **Caja Negra**: particiones y valores límite del charter (medidas 10–4000 mm,
  500 unidades por pedido, 50 unidades de stock, 128 lados, CSV de 500 filas y 1 MB).
- **Una hoja por módulo** con los pasos y la columna "Resultado obtenido" vacía.

## Cómo llenarlo

1. Copiar el archivo como `casos_de_prueba_newglass_resultados.xlsx`; la
   plantilla no se modifica.
2. Cada integrante ejecuta en la aplicación los casos de sus módulos y escribe
   lo que realmente vio en "Resultado obtenido".
3. Marcar el estado en la Matriz (PASE u OBSERVADO), su nombre y la fecha.
   Si es OBSERVADO, describir el problema en Comentarios y adjuntar captura.
4. La hoja Resumen se actualiza sola.

Los resultados los escribe la persona que ejecutó el caso. Una IA puede ayudar a
redactar pasos o revisar el formato, pero no marca PASE ni inventa resultados.
