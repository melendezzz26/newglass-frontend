// Acceso a la API de inventario.
import { API_URL } from '../../shared/apiUrl';
import { getAccessToken } from '../authentication';
import { fetchWithTimeout, messageForResponse } from '../../shared/httpErrors';

// Error de la API con el código HTTP, para que la pantalla pueda decidir qué mostrar.
export class InventoryApiError extends Error {
  constructor(message, status = 0, data = null) {
    super(message);
    this.name = 'InventoryApiError';
    this.status = status;
    this.data = data;
  }
}

const STATUS_MESSAGES = {
  401: 'Tu sesión no es válida o ha expirado.',
  403: 'No tienes permisos para realizar esta operación.',
  409: 'La operación entra en conflicto con los datos existentes.',
};

function messageFor(status, data) {
  return messageForResponse(status, data, { statusMessages: STATUS_MESSAGES });
}

async function request(path, { method = 'GET', body, signal, token } = {}) {
  const headers = { Authorization: `Bearer ${token ?? getAccessToken()}` };
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let result;
  try {
    result = await fetchWithTimeout(`${API_URL}/api/inventory${path}`, {
      method,
      signal,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new InventoryApiError(error.message);
  }

  const { response, data } = result;
  if (!response.ok) {
    throw new InventoryApiError(messageFor(response.status, data), response.status, data);
  }
  return data;
}

export const getTiposVidrio = () => request('/tipos-vidrio');
export const getPlanchas = ({ signal, token } = {}) => request('/planchas', { signal, token });
export const createPlancha = (payload) => request('/planchas', { method: 'POST', body: payload });
export const updatePlancha = (idPlancha, payload) => request(`/planchas/${idPlancha}`, {
  method: 'PATCH',
  body: payload,
});
export const writeoffPlancha = (idPlancha, payload) => request(`/planchas/${idPlancha}/baja`, {
  method: 'POST',
  body: payload,
});
export const getPlanchaMovements = (idPlancha) => request(`/planchas/${idPlancha}/movimientos`);
export const getRetazos = ({ signal, token } = {}) => request('/retazos', { signal, token });
export const createRetazo = (payload) => request('/retazos', { method: 'POST', body: payload });
export const updateRetazo = (idRetazo, payload) => request(`/retazos/${idRetazo}`, {
  method: 'PATCH',
  body: payload,
});
export const writeoffRetazo = (idRetazo, payload) => request(`/retazos/${idRetazo}/baja`, {
  method: 'POST',
  body: payload,
});
export const getRetazoMovements = (idRetazo) => request(`/retazos/${idRetazo}/movimientos`);
export const getRetazoOrigin = (idRetazo, options) => request(`/retazos/${encodeURIComponent(idRetazo)}/origen`, options);
