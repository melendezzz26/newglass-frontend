import { listOrders } from '../orders/ordersApi';

// Complete snapshots only: a partial pagination response must never remove selection.
//
// Observación docente: con `events` (canal SSE de shared/serverEvents) la lista se actualiza
// solo cuando el servidor avisa de un cambio de pedido; mientras el canal está en vivo no se
// consulta periódicamente. Si el canal no está disponible, se vuelve a un sondeo de respaldo
// lento (fallbackIntervalMs) para no repetir el consumo de cuota de la base de datos.
// Publica { type: 'realtime', live } para que la vista oculte el botón de actualizar, y
// { type: 'comparison', id, estado } cuando el servidor avisa de un cambio de comparación.
// "conectado" (al abrir o reabrir el stream) recarga la lista para cubrir lo que cambió sin
// conexión; "resync" lo maneja el canal reconectando, y el nuevo "conectado" recarga.
export function createPendingOrdersSource({ token, intervalMs = 15000, fallbackIntervalMs = 60000, request = listOrders,
  schedule = setTimeout, cancel = clearTimeout, events = null } = {}) {
  const listeners = new Set();
  let controller, timer, busy = false, disposed = false, generation = 0, live = false, unsubscribeEvents = null;
  const publish = event => listeners.forEach(listener => listener(event));
  const pollEvery = () => (events ? fallbackIntervalMs : intervalMs);
  function onChannel(message) {
    if (disposed) return;
    if (message.kind === 'status') {
      const nextLive = message.status === 'live';
      if (nextLive !== live) {
        live = nextLive;
        publish({ type: 'realtime', live });
        if (live) cancel(timer); // La recarga la dispara el evento "conectado" del servidor.
        else if (!busy) { cancel(timer); timer = schedule(refresh, pollEvery()); }
      }
    } else if (message.type === 'pedido' || message.type === 'conectado') refresh();
    else if (message.type === 'comparacion') publish({ type: 'comparison', id: message.data?.id, estado: message.data?.estado });
  }
  async function refresh({ force = false } = {}) {
    if (force && !disposed) {
      generation++;
      controller?.abort();
      busy = false;
    }
    if (disposed || busy) return;
    busy = true;
    const current = generation;
    cancel(timer);
    controller = new AbortController();
    const requestController = controller;
    try {
      let page = 1, totalPages = 1;
      const orders = [];
      do {
        const result = await request({ estado: 'PENDIENTE', page, limit: 100 }, { token, signal: requestController.signal });
        if (!Array.isArray(result.items) || !Number.isInteger(result.total_pages) || result.total_pages < 0) throw new Error('Respuesta de pedidos no válida.');
        orders.push(...result.items);
        totalPages = result.total_pages;
        page++;
      } while (page <= totalPages && !disposed && current === generation);
      if (!disposed && current === generation) publish({ type: 'orders', orders: [...new Map(orders.map(o => [o.id_pedido, o])).values()] });
    } catch (error) {
      if (!disposed && current === generation && error.name !== 'AbortError') publish({ type: 'error', error });
    } finally {
      if (current === generation) {
        busy = false;
        if (!disposed && !live) timer = schedule(refresh, pollEvery());
      }
    }
  }
  return {
    load() {
      disposed = false;
      if (events && !unsubscribeEvents) { unsubscribeEvents = events.subscribe(onChannel); events.start(); }
      return refresh();
    },
    refresh,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    dispose() {
      disposed = true; generation++; busy = false; cancel(timer); controller?.abort(); listeners.clear();
      unsubscribeEvents?.(); unsubscribeEvents = null; events?.stop(); live = false;
    },
  };
}

export function createFixturePendingOrdersSource(initial, { schedule = setTimeout, cancel = clearTimeout, changes = [] } = {}) {
  let orders = structuredClone(initial), timers = [];
  const listeners = new Set();
  const publish = event => listeners.forEach(listener => listener(event));
  const refresh = () => publish({ type: 'orders', orders: structuredClone(orders) });
  function emit(change) {
    if (change.type === 'error') { publish({ type: 'error', error: new Error('Conexión interrumpida. Se intentará reconectar automáticamente.') }); return; }
    if (change.type === 'upsert') orders = [...orders.filter(o => o.id_pedido !== change.order.id_pedido), change.order];
    if (change.type === 'remove') orders = orders.filter(o => o.id_pedido !== change.id);
    refresh();
  }
  return { refresh, emit,
    load() { refresh(); timers = changes.map(change => schedule(() => emit(change), change.afterMs)); },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    dispose() { timers.forEach(cancel); timers = []; listeners.clear(); },
  };
}
