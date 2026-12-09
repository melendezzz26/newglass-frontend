import { API_URL } from './apiUrl';
import { getAccessToken } from '../features/authentication/authApi';
import {
  DEFAULT_TIMEOUT_MS,
  NETWORK_ERROR_MESSAGE,
  TIMEOUT_ERROR_MESSAGE,
  UNEXPECTED_RESPONSE_MESSAGE,
  messageForResponse,
} from './httpErrors';

// Transporte compartido por Orders, Roles y Optimization; cada feature conserva sus mensajes.
// Sin timeoutMs explícito se aplica DEFAULT_TIMEOUT_MS; timeoutMs: 0 lo desactiva.
export function createApiRequest(ApiError, statusMessages) {
  return async function request(path, {
    method = 'GET', body, signal, token, validationFallback, timeoutMs = DEFAULT_TIMEOUT_MS,
  } = {}) {
    const accessToken = token ?? getAccessToken();
    const controller = timeoutMs ? new AbortController() : null;
    let timedOut = false;
    const abort = () => controller?.abort();
    if (signal?.aborted) abort();
    signal?.addEventListener('abort', abort, { once: true });
    const timer = timeoutMs ? setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs) : null;
    // Un FormData (archivo) se envía tal cual: el navegador pone su Content-Type multipart.
    const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
    try {
      const response = await fetch(`${API_URL}${path}`, {
        method, signal: controller?.signal ?? signal,
        headers: {
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}),
        },
        body: isForm ? body : body ? JSON.stringify(body) : undefined,
      });
      const data = await response.json().catch(error => {
        if (error.name === 'AbortError') throw error;
        return null;
      });
      if (!response.ok) {
        // Los 4xx usan el texto de la feature; un 422 describe el campo que falló; un 5xx nunca
        // muestra el detalle técnico del servidor.
        const message = messageForResponse(response.status, data, {
          statusMessages,
          validationFallback: validationFallback ?? 'Revisa los datos del pedido e inténtalo otra vez.',
          preferDetail: false,
        });
        throw new ApiError(message, response.status);
      }
      if (!data) throw new ApiError(UNEXPECTED_RESPONSE_MESSAGE, response.status);
      return data;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (error.name === 'AbortError' && !timedOut) throw error;
      throw new ApiError(timedOut ? TIMEOUT_ERROR_MESSAGE : NETWORK_ERROR_MESSAGE, 0, { cause: error });
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  };
}
