// Mensajes de error HTTP para la persona usuaria, compartidos por todos los clientes de la API.
// Regla: un 4xx con "detail" en texto viene redactado por el backend y se muestra tal cual;
// un 5xx nunca muestra "detail", porque puede contener detalles técnicos internos.

export const NETWORK_ERROR_MESSAGE = 'No se pudo conectar con el servidor. Revisa tu conexión a internet; si el problema continúa, el servidor puede estar caído.';
export const TIMEOUT_ERROR_MESSAGE = 'El servidor tardó demasiado en responder. Espera unos segundos e inténtalo otra vez.';
export const UNEXPECTED_RESPONSE_MESSAGE = 'El servidor devolvió una respuesta inesperada. Inténtalo otra vez.';
export const SESSION_EXPIRED_MESSAGE = 'Tu sesión venció. Inicia sesión otra vez.';

// Tiempo máximo de espera por defecto para peticiones JSON cortas (no streaming).
export const DEFAULT_TIMEOUT_MS = 30000;

export const DEFAULT_STATUS_MESSAGES = Object.freeze({
  400: 'La solicitud no es válida. Revisa los datos e inténtalo otra vez.',
  401: SESSION_EXPIRED_MESSAGE,
  403: 'No tienes permiso para realizar esta operación.',
  404: 'El recurso solicitado ya no existe. Actualiza la vista.',
  408: TIMEOUT_ERROR_MESSAGE,
  409: 'Los datos cambiaron mientras trabajabas. Actualiza la vista e inténtalo otra vez.',
  413: 'Los datos enviados superan el tamaño permitido.',
  422: 'Revisa los datos ingresados.',
  429: 'Hiciste demasiadas solicitudes seguidas. Espera un momento e inténtalo otra vez.',
  500: 'El servidor tuvo un error interno y no completó la operación. Inténtalo otra vez en unos minutos.',
  502: 'El servidor no está disponible en este momento. Inténtalo otra vez en unos minutos.',
  503: 'El servidor está ocupado o en mantenimiento. Inténtalo otra vez en unos minutos.',
  504: 'El servidor tardó demasiado en responder. Inténtalo otra vez en unos minutos.',
});

// Nombres legibles de los campos que devuelve la validación del backend (loc).
const FIELD_LABELS = {
  ancho_mm: 'Ancho', alto_mm: 'Alto', width_mm: 'Ancho', height_mm: 'Alto',
  radius_mm: 'Radio', espesor_mm: 'Espesor', cantidad: 'Cantidad',
  cantidad_afectada: 'Cantidad', id_tipo_vidrio: 'Tipo de vidrio', id_cliente: 'Cliente',
  vertices_mm: 'Vértices', piezas: 'Piezas', codigo: 'Código', motivo: 'Motivo',
  observacion: 'Observación', tipo_evento: 'Tipo de baja', nombres: 'Nombres',
  apellidos: 'Apellidos', dni: 'DNI', password: 'Contraseña', id_rol: 'Rol',
  username: 'Usuario', nombre_razon_social: 'Nombre o razón social',
  tipo_documento: 'Tipo de documento', numero_documento: 'Número de documento',
  telefono: 'Teléfono', geometria: 'Geometría', tipo_forma: 'Forma', estado: 'Estado',
  permisos: 'Permisos', archivo: 'Archivo', filas: 'Filas', texto: 'Texto',
};

function fieldLabel(loc) {
  if (!Array.isArray(loc)) return null;
  // Se toma el último segmento con nombre (se ignoran "body", índices y variantes de unión).
  const names = loc.filter((part) => typeof part === 'string' && part !== 'body'
    && part !== 'query' && part !== 'path' && !/^[A-Z_]+$/.test(part));
  const name = names.at(-1);
  if (!name) return null;
  return FIELD_LABELS[name] ?? null;
}

function reasonFor(type) {
  switch (type) {
    case 'missing': return 'es obligatorio';
    case 'greater_than': return 'debe ser mayor que cero';
    case 'greater_than_equal': return 'no puede ser negativo';
    case 'less_than':
    case 'less_than_equal': return 'supera el máximo permitido';
    case 'string_too_long': return 'es demasiado largo';
    case 'string_too_short':
    case 'too_short': return 'está incompleto o vacío';
    case 'too_long': return 'tiene demasiados elementos';
    case 'int_type':
    case 'int_parsing':
    case 'int_from_float': return 'debe ser un número entero';
    case 'float_type':
    case 'float_parsing':
    case 'decimal_type':
    case 'decimal_parsing':
    case 'finite_number': return 'debe ser un número válido';
    case 'decimal_max_places': return 'tiene demasiados decimales';
    case 'decimal_max_digits':
    case 'decimal_whole_digits': return 'tiene demasiadas cifras';
    case 'string_type': return 'debe ser texto';
    case 'bool_type':
    case 'bool_parsing': return 'debe ser sí o no';
    case 'literal_error':
    case 'enum':
    case 'union_tag_invalid': return 'tiene un valor no permitido';
    case 'extra_forbidden': return 'no se admite en esta operación';
    case 'string_pattern_mismatch': return 'no tiene el formato esperado';
    default: return null;
  }
}

// Convierte la lista de errores de validación de FastAPI ({loc, msg, type}) en una frase en español.
export function describeValidationDetail(detail, fallback = DEFAULT_STATUS_MESSAGES[422]) {
  if (typeof detail === 'string' && detail.trim()) return detail;
  if (!Array.isArray(detail) || detail.length === 0) return fallback;
  const sentences = [];
  for (const item of detail) {
    // Solo se traducen errores conocidos; lo demás usa el texto de la feature, nunca el
    // mensaje técnico en inglés del backend.
    const label = fieldLabel(item?.loc);
    const reason = reasonFor(item?.type);
    if (!label || !reason) continue;
    const sentence = `${label}: ${reason}.`;
    if (!sentences.includes(sentence)) sentences.push(sentence);
    if (sentences.length === 3) break;
  }
  return sentences.length ? `Revisa los datos: ${sentences.join(' ')}` : fallback;
}

/**
 * Mensaje para una respuesta HTTP fallida.
 * statusMessages: textos propios de la feature, que tienen prioridad sobre los genéricos.
 * validationFallback: texto para un 422 sin detalle legible.
 * preferDetail: si es false, un 4xx usa el texto de la feature aunque el backend envíe detail.
 */
export function messageForResponse(status, data, {
  statusMessages = {}, validationFallback, preferDetail = true,
} = {}) {
  const detail = data?.detail;
  if (status === 422) {
    return describeValidationDetail(detail, validationFallback ?? statusMessages[422] ?? DEFAULT_STATUS_MESSAGES[422]);
  }
  if (preferDetail && status >= 400 && status < 500 && typeof detail === 'string' && detail.trim()) {
    return detail;
  }
  return statusMessages[status]
    ?? DEFAULT_STATUS_MESSAGES[status]
    ?? (status >= 500
      ? DEFAULT_STATUS_MESSAGES[500]
      : 'No se pudo completar la solicitud. Inténtalo otra vez.');
}

// Un fallo que vale la pena reintentar: sin conexión, tiempo agotado o servidor caído.
export function isTransientError(error) {
  const status = error?.status;
  return status === 0 || status === 408 || status === 429 || (status >= 500 && status <= 599);
}

/**
 * fetch con tiempo máximo. Respeta la señal externa (cancelar no se informa como timeout).
 * Devuelve { response } o lanza { kind: 'timeout' | 'network' | 'abort', cause }.
 */
export async function fetchWithTimeout(url, { signal, timeoutMs = DEFAULT_TIMEOUT_MS, ...init } = {}) {
  const controller = new AbortController();
  let timedOut = false;
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timer = timeoutMs ? setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs) : null;
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    let data = null;
    try {
      data = await response.json();
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      data = null;
    }
    return { response, data };
  } catch (error) {
    if (timedOut) throw Object.assign(new Error(TIMEOUT_ERROR_MESSAGE), { kind: 'timeout', cause: error });
    if (error?.name === 'AbortError') throw error;
    throw Object.assign(new Error(NETWORK_ERROR_MESSAGE), { kind: 'network', cause: error });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
