// Acceso a la API de autenticación y manejo de la sesión en el navegador.
import { API_URL } from '../../shared/apiUrl';
import { UNEXPECTED_RESPONSE_MESSAGE, fetchWithTimeout, messageForResponse } from '../../shared/httpErrors';

const SESSION_KEY = 'optimizador.auth';

// Error de la API con el código HTTP, para que quien lo reciba pueda decidir qué hacer.
export class AuthError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
  }
}

export function readSession() {
  try {
    const session = JSON.parse(sessionStorage.getItem(SESSION_KEY));
    return session?.access_token && session?.usuario ? session : null;
  } catch {
    return null;
  }
}

export function clearSession() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Sin almacenamiento disponible no hay sesión que borrar.
  }
}

// Punto único para que otras features obtengan el token de las peticiones protegidas.
export function getAccessToken() {
  return readSession()?.access_token ?? null;
}

function saveSession(session) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    throw new AuthError('No se pudo guardar la sesión. Habilita el almacenamiento del navegador.');
  }
  return session;
}

// El backend envía mensajes ya redactados para el usuario en "detail" (4xx); un 5xx usa un
// texto genérico para no mostrar detalles internos.
function messageFor(status, data) {
  return messageForResponse(status, data, {
    validationFallback: 'Revisa el usuario y la contraseña ingresados.',
    statusMessages: { 401: 'Tu sesión venció. Inicia sesión otra vez.' },
  });
}

async function request(path, options) {
  let result;
  try {
    result = await fetchWithTimeout(`${API_URL}/api/auth${path}`, options);
  } catch (error) {
    // 0: sin conexión o tiempo agotado; la pantalla puede ofrecer reintentar.
    throw new AuthError(error.message);
  }
  const { response, data } = result;
  if (!response.ok) throw new AuthError(messageFor(response.status, data), response.status);
  if (!data) throw new AuthError(UNEXPECTED_RESPONSE_MESSAGE, response.status);
  return data;
}

export async function signIn(username, password) {
  const data = await request('/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const user = data.usuario;
  if (!data.access_token || data.token_type !== 'bearer'
    || !user?.id_usuario || !user.username || !user.nombre || !user.rol) {
    throw new AuthError('El servidor devolvió una sesión incompleta.');
  }
  return saveSession({ access_token: data.access_token, token_type: data.token_type, usuario: user });
}

// Confirma con el backend que la sesión guardada sigue vigente y actualiza el rol.
export async function refreshSession() {
  const session = readSession();
  if (!session) throw new AuthError('Debes iniciar sesión.', 401);
  try {
    const current = await request('/me', {
      method: 'GET',
      headers: { Authorization: `Bearer ${session.access_token}` },
    });
    return saveSession({ ...session, usuario: { ...session.usuario, ...current } });
  } catch (error) {
    // 401: el token expiró o la cuenta fue desactivada; la sesión ya no sirve.
    if (error.status === 401) clearSession();
    throw error;
  }
}
