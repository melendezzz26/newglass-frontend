import { API_URL } from '../../shared/apiUrl';
import { getAccessToken } from '../authentication';
import { UNEXPECTED_RESPONSE_MESSAGE, fetchWithTimeout, messageForResponse } from '../../shared/httpErrors';

const STATUS_MESSAGES = {
  401: 'Tu sesión ha expirado. Vuelve a iniciar sesión.',
  403: 'No tienes permiso para gestionar clientes.',
  409: 'Ya existe un cliente con ese tipo y número de documento. Búscalo para seleccionarlo.',
  422: 'Revisa los datos del cliente e inténtalo de nuevo.',
};

async function request({ method = 'GET', body, params, signal, token, path = '', statusMessages = STATUS_MESSAGES, isValid } = {}) {
  let result;
  try {
    result = await fetchWithTimeout(`${API_URL}/api/clients${path}${params ? `?${params}` : ''}`, {
      method, signal,
      headers: { Authorization: `Bearer ${token ?? getAccessToken()}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw Object.assign(new Error(error.message, { cause: error }), { status: 0 });
  }
  const { response, data } = result;
  if (!response.ok) {
    // Solo el 422 muestra el texto del backend; el resto usa los textos de esta feature.
    const error = new Error(messageForResponse(response.status, data, {
      statusMessages, preferDetail: false,
    }));
    error.status = response.status;
    throw error;
  }
  if (isValid ? !isValid(data, response) : method === 'GET' ? !Array.isArray(data) : response.status !== 201 || !Number.isInteger(data?.id_cliente)) {
    throw new Error(UNEXPECTED_RESPONSE_MESSAGE);
  }
  return data;
}

export const searchClients = (value, mode, options) => request({
  ...options, params: new URLSearchParams({ [mode === 'document' ? 'document' : 'query']: value.trim() }),
});
export const createClient = (body, options) => request({ ...options, method: 'POST', body });
export const listClients = ({ signal, token } = {}) => request({ signal, token });

// Corrige el nombre o el teléfono. El tipo y el número de documento no se cambian nunca.
export const updateClient = (id, body, options) => request({
  ...options, method: 'PATCH', body, path: `/${id}`,
  statusMessages: { ...STATUS_MESSAGES, 404: 'Ese cliente ya no existe. Búscalo otra vez.' },
  isValid: (data) => Number.isInteger(data?.id_cliente),
});

// Consulta el nombre en RENIEC (DNI) o SUNAT (RUC) a través del backend.
// Cada número ya consultado se reutiliza en esta pestaña: el plan gratuito trae pocas consultas al mes.
const lookupCache = new Map();
export const clearLookupCache = () => lookupCache.clear();
export const lookupDocument = async (documentType, documentNumber, options) => {
  const key = `${documentType}:${documentNumber}`;
  if (lookupCache.has(key)) return { ...lookupCache.get(key) };
  const found = await queryDocument(documentType, documentNumber, options);
  if (lookupCache.size >= 200) lookupCache.delete(lookupCache.keys().next().value);
  lookupCache.set(key, { ...found });
  return found;
};

const queryDocument = (documentType, documentNumber, options) => request({
  ...options, path: '/lookup',
  params: new URLSearchParams({ tipo_documento: documentType, numero_documento: documentNumber }),
  statusMessages: {
    ...STATUS_MESSAGES,
    404: `No se encontró ese ${documentType} en ${documentType === 'RUC' ? 'SUNAT' : 'RENIEC'}. Revisa el número o escribe el nombre a mano.`,
    502: 'RENIEC/SUNAT no respondió. Escribe el nombre a mano o inténtalo luego.',
    503: 'La consulta a RENIEC/SUNAT todavía no está activada. Escribe el nombre a mano.',
  },
  isValid: (data) => typeof data?.nombre_razon_social === 'string',
});
