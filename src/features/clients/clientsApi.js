import { API_URL } from '../../shared/apiUrl';
import { getAccessToken } from '../authentication';
import { UNEXPECTED_RESPONSE_MESSAGE, fetchWithTimeout, messageForResponse } from '../../shared/httpErrors';

const STATUS_MESSAGES = {
  401: 'Tu sesión ha expirado. Vuelve a iniciar sesión.',
  403: 'No tienes permiso para gestionar clientes.',
  409: 'Ya existe un cliente con ese tipo y número de documento. Búscalo para seleccionarlo.',
  422: 'Revisa los datos del cliente e inténtalo de nuevo.',
};

async function request({ method = 'GET', body, params, signal, token } = {}) {
  let result;
  try {
    result = await fetchWithTimeout(`${API_URL}/api/clients${params ? `?${params}` : ''}`, {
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
      statusMessages: STATUS_MESSAGES, preferDetail: false,
    }));
    error.status = response.status;
    throw error;
  }
  if (method === 'GET' ? !Array.isArray(data) : response.status !== 201 || !Number.isInteger(data?.id_cliente)) {
    throw new Error(UNEXPECTED_RESPONSE_MESSAGE);
  }
  return data;
}

export const searchClients = (value, mode, options) => request({
  ...options, params: new URLSearchParams({ [mode === 'document' ? 'document' : 'query']: value.trim() }),
});
export const createClient = (body, options) => request({ ...options, method: 'POST', body });
export const listClients = ({ signal, token } = {}) => request({ signal, token });
