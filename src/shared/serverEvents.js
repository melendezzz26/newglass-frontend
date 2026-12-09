import { API_URL } from './apiUrl';

// Canal de notificaciones del servidor (Server-Sent Events), pedido por el docente para dejar de
// consultar pedidos cada 15 s. Se lee con fetch en streaming (no con EventSource) para enviar el
// token en la cabecera Authorization y no en la URL, que quedaría en los registros.
//
// Contrato acordado con el backend: GET /api/events, text/event-stream.
//   event: pedido       data: {"id_pedido": n, "estado": "...", "accion": "..."}
//   event: comparacion  data: {"id": n, "estado": "..."}
//   event: conectado    data: {}   al abrir el stream: hay que recargar lo que cambió sin conexión.
//   event: resync       el cliente se quedó atrás; el servidor cierra y hay que reconectar y recargar.
//   ": ping" cada 20 s para mantener viva la conexión.
// El servidor cierra al vencer el token o a los 15 min; al reconectar, 401 = sesión vencida y
// 429 = demasiadas pestañas del mismo usuario (se espera Retry-After, 30 s por defecto).
// Si la ruta no existe (404/405/501), el canal queda "unavailable" y quien lo usa vuelve al
// sondeo lento de respaldo.

export const EVENTS_PATH = '/api/events';
const UNAVAILABLE_STATUSES = new Set([404, 405, 501]);

/**
 * Analiza texto SSE acumulado. Devuelve { events, rest, retry }: los eventos completos y el
 * texto pendiente de un evento aún incompleto.
 */
export function parseSse(buffer) {
  const normalized = buffer.replace(/\r\n?/g, '\n');
  const blocks = normalized.split('\n\n');
  const rest = blocks.pop();
  const events = [];
  let retry = null;
  for (const block of blocks) {
    let type = 'message';
    const data = [];
    for (const line of block.split('\n')) {
      if (!line || line.startsWith(':')) continue;
      const colon = line.indexOf(':');
      const field = colon === -1 ? line : line.slice(0, colon);
      const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '');
      if (field === 'event') type = value;
      else if (field === 'data') data.push(value);
      else if (field === 'retry' && /^[0-9]+$/.test(value)) retry = Number(value);
    }
    if (!data.length) continue;
    const text = data.join('\n');
    let payload = text;
    try { payload = JSON.parse(text); } catch { /* datos no JSON: se entregan como texto */ }
    events.push({ type, data: payload });
  }
  return { events, rest, retry };
}

/**
 * Crea el canal. status: 'idle' | 'connecting' | 'live' | 'reconnecting' | 'unavailable' | 'unauthorized'.
 * subscribe(listener) recibe { kind: 'status', status } y { kind: 'event', type, data }.
 */
export function createServerEventsChannel({
  token, url = `${API_URL}${EVENTS_PATH}`, fetchImpl = (...args) => fetch(...args),
  schedule = setTimeout, cancel = clearTimeout, minRetryMs = 5000, maxRetryMs = 60000,
} = {}) {
  const listeners = new Set();
  let status = 'idle';
  let controller = null;
  let timer = null;
  let retryMs = minRetryMs;
  let running = false;

  const emit = (message) => listeners.forEach((listener) => listener(message));
  const setStatus = (next) => {
    if (next === status) return;
    status = next;
    emit({ kind: 'status', status });
  };

  function scheduleReconnect(delayMs = null) {
    if (!running) return;
    setStatus('reconnecting');
    cancel(timer);
    if (delayMs !== null) { timer = schedule(connect, delayMs); return; }
    timer = schedule(connect, retryMs);
    retryMs = Math.min(retryMs * 2, maxRetryMs);
  }

  async function connect() {
    if (!running) return;
    controller?.abort();
    controller = new AbortController();
    const current = controller;
    setStatus(status === 'idle' ? 'connecting' : status);
    let response;
    try {
      response = await fetchImpl(url, {
        method: 'GET',
        headers: { Accept: 'text/event-stream', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        signal: current.signal,
        cache: 'no-store',
      });
    } catch {
      if (!current.signal.aborted) scheduleReconnect();
      return;
    }
    if (current.signal.aborted) return;
    if (UNAVAILABLE_STATUSES.has(response.status)) { running = false; setStatus('unavailable'); return; }
    if (response.status === 401 || response.status === 403) { running = false; setStatus('unauthorized'); return; }
    if (response.status === 429) {
      const seconds = Number(response.headers?.get?.('Retry-After'));
      scheduleReconnect(Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 30000);
      return;
    }
    if (!response.ok || !response.body?.getReader) { scheduleReconnect(); return; }

    retryMs = minRetryMs;
    setStatus('live');
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let resync = false;
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parsed = parseSse(buffer);
        buffer = parsed.rest;
        if (parsed.retry !== null) retryMs = Math.max(1000, Math.min(parsed.retry, maxRetryMs));
        parsed.events.forEach((event) => emit({ kind: 'event', ...event }));
        if (parsed.events.some((event) => event.type === 'resync')) { resync = true; break; }
      }
    } catch {
      // Corte de red o cancelación: se decide abajo.
    }
    if (current.signal.aborted) return;
    // resync: reconexión inmediata; el evento "conectado" del nuevo stream dispara la recarga.
    if (resync) { current.abort(); scheduleReconnect(0); return; }
    scheduleReconnect();
  }

  return {
    get status() { return status; },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    start() {
      if (running) return;
      running = true;
      connect();
    },
    stop() {
      running = false;
      cancel(timer);
      controller?.abort();
      setStatus('idle');
    },
  };
}
