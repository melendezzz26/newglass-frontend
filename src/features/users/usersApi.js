// Acceso a la API de gestión de usuarios.
import { API_URL } from '../../shared/apiUrl';
import { getAccessToken } from '../authentication';
import { fetchWithTimeout, messageForResponse } from '../../shared/httpErrors';

// Error de la API con el código HTTP, para que la pantalla decida qué hacer.
export class UsersApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'UsersApiError';
    this.status = status;
  }
}

// El backend envía mensajes ya redactados para el usuario en "detail" (4xx).
function messageFor(status, data) {
  return messageForResponse(status, data);
}

async function request(path, { method = 'GET', body } = {}) {
  const headers = { Authorization: `Bearer ${getAccessToken()}` };
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let result;
  try {
    result = await fetchWithTimeout(`${API_URL}/api/users${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    throw new UsersApiError(error.message);
  }
  const { response, data } = result;
  if (!response.ok) throw new UsersApiError(messageFor(response.status, data), response.status);
  return data;
}

export const listRoles = () => request('/roles');
export const listUsers = () => request('');
export const createUser = (data) => request('', { method: 'POST', body: data });
export const updateUser = (userId, changes) => request(`/${userId}`, { method: 'PATCH', body: changes });
