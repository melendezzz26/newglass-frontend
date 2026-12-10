import { expect, test, vi } from 'vitest';
import { createPendingOrdersSource } from '../pendingOrdersSource';

function fakeChannel() {
  let listener = null;
  return {
    start: vi.fn(), stop: vi.fn(),
    subscribe(fn) { listener = fn; return () => { listener = null; }; },
    emit(message) { listener?.(message); },
  };
}

const page = (items) => ({ items, total_pages: 1 });

test('con el canal en vivo no consulta periódicamente y refresca solo ante un evento de pedido', async () => {
  const request = vi.fn().mockResolvedValue(page([{ id_pedido: 1 }]));
  const schedule = vi.fn(() => 'timer');
  const cancel = vi.fn();
  const events = fakeChannel();
  const source = createPendingOrdersSource({ request, schedule, cancel, events });
  const listener = vi.fn(); source.subscribe(listener);

  await source.load();
  expect(events.start).toHaveBeenCalled();
  // Sin canal en vivo todavía: sondeo de respaldo lento (60 s), no 15 s.
  expect(schedule).toHaveBeenLastCalledWith(expect.any(Function), 60000);

  schedule.mockClear();
  events.emit({ kind: 'status', status: 'live' });
  expect(listener).toHaveBeenCalledWith({ type: 'realtime', live: true });
  expect(request).toHaveBeenCalledTimes(1);
  // "conectado" recarga lo que cambió mientras no había conexión.
  events.emit({ kind: 'event', type: 'conectado', data: {} });
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  expect(schedule).not.toHaveBeenCalled();

  request.mockResolvedValueOnce(page([{ id_pedido: 1 }, { id_pedido: 2 }]));
  events.emit({ kind: 'event', type: 'pedido', data: { id_pedido: 2, estado: 'PENDIENTE', accion: 'creado' } });
  await vi.waitFor(() => expect(listener).toHaveBeenCalledWith({ type: 'orders', orders: [{ id_pedido: 1 }, { id_pedido: 2 }] }));
  expect(schedule).not.toHaveBeenCalled();

  events.emit({ kind: 'event', type: 'comparacion', data: { id: 9, estado: 'COMPLETADA' } });
  expect(listener).toHaveBeenCalledWith({ type: 'comparison', id: 9, estado: 'COMPLETADA' });

  events.emit({ kind: 'status', status: 'reconnecting' });
  expect(listener).toHaveBeenCalledWith({ type: 'realtime', live: false });
  expect(schedule).toHaveBeenLastCalledWith(expect.any(Function), 60000);

  source.dispose();
  expect(events.stop).toHaveBeenCalled();
});

test('sin canal se conserva el sondeo original', async () => {
  const request = vi.fn().mockResolvedValue(page([]));
  const schedule = vi.fn();
  const source = createPendingOrdersSource({ request, schedule, cancel: vi.fn() });
  await source.load();
  expect(schedule).toHaveBeenLastCalledWith(expect.any(Function), 15000);
  source.dispose();
});

test('la vista First Fit ignora los avisos del canal en vivo sin romperse', async () => {
  const { renderHook, act } = await import('@testing-library/react');
  const { useFirstFit } = await import('../useFirstFit');
  let emit = null;
  const source = {
    subscribe(fn) { emit = fn; return () => { emit = null; }; },
    load: vi.fn(), dispose: vi.fn(), refresh: vi.fn(),
  };
  const onSessionExpired = vi.fn();
  const { result } = renderHook(() => useFirstFit({ source, adapter: {}, onSessionExpired }));
  act(() => {
    emit({ type: 'realtime', live: true });
    emit({ type: 'comparison', id: 3, estado: 'COMPLETADA' });
    emit({ type: 'orders', orders: [{ id_pedido: 5, estado: 'PENDIENTE', piezas: [] }] });
  });
  expect(result.current.state.orders.map(o => o.id_pedido)).toEqual([5]);
  expect(onSessionExpired).not.toHaveBeenCalled();
});
