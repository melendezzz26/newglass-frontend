import { describe, expect, it, vi } from 'vitest';
import { createServerEventsChannel, parseSse } from '../serverEvents';

describe('parseSse', () => {
  it('separa eventos completos, ignora pings y conserva el resto incompleto', () => {
    const { events, rest, retry } = parseSse('retry: 5000\n\n: ping\n\nevent: pedido\ndata: {"id_pedido": 7, "estado": "PENDIENTE"}\n\nevent: comparacion\ndata: {"id"');
    expect(retry).toBe(5000);
    expect(events).toEqual([{ type: 'pedido', data: { id_pedido: 7, estado: 'PENDIENTE' } }]);
    expect(rest).toBe('event: comparacion\ndata: {"id"');
  });

  it('acepta saltos CRLF y datos en varias líneas', () => {
    expect(parseSse('data: a\r\ndata: b\r\n\r\n').events).toEqual([{ type: 'message', data: 'a\nb' }]);
  });
});

function streamResponse(chunks, status = 200) {
  const encoder = new TextEncoder();
  let index = 0;
  return {
    ok: status >= 200 && status < 300,
    status,
    body: { getReader: () => ({ read: async () => (index < chunks.length ? { value: encoder.encode(chunks[index++]), done: false } : { done: true }) }) },
  };
}

describe('createServerEventsChannel', () => {
  it('envía el token en la cabecera, pasa a vivo y entrega eventos', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(streamResponse(['event: pedido\ndata: {"id_pedido": 3}\n\n']));
    const schedule = vi.fn();
    const channel = createServerEventsChannel({ token: 'abc', url: '/api/events', fetchImpl, schedule });
    const listener = vi.fn();
    channel.subscribe(listener);
    channel.start();
    await vi.waitFor(() => expect(listener).toHaveBeenCalledWith({ kind: 'event', type: 'pedido', data: { id_pedido: 3 } }));
    expect(fetchImpl.mock.calls[0][0]).toBe('/api/events');
    expect(fetchImpl.mock.calls[0][1].headers.Authorization).toBe('Bearer abc');
    expect(listener).toHaveBeenCalledWith({ kind: 'status', status: 'live' });
    // Al cerrarse el stream programa la reconexión.
    await vi.waitFor(() => expect(schedule).toHaveBeenCalled());
    expect(channel.status).toBe('reconnecting');
    channel.stop();
  });

  it('un 404 deja el canal no disponible y no reintenta', async () => {
    const schedule = vi.fn();
    const channel = createServerEventsChannel({ fetchImpl: vi.fn().mockResolvedValue({ ok: false, status: 404 }), schedule });
    channel.start();
    await vi.waitFor(() => expect(channel.status).toBe('unavailable'));
    expect(schedule).not.toHaveBeenCalled();
  });

  it('un 401 deja el canal sin autorización', async () => {
    const channel = createServerEventsChannel({ fetchImpl: vi.fn().mockResolvedValue({ ok: false, status: 401 }), schedule: vi.fn() });
    channel.start();
    await vi.waitFor(() => expect(channel.status).toBe('unauthorized'));
  });

  it('un fallo de red reintenta con espera creciente hasta el máximo', async () => {
    const schedule = vi.fn();
    const channel = createServerEventsChannel({ fetchImpl: vi.fn().mockRejectedValue(new TypeError('offline')), schedule, minRetryMs: 5000, maxRetryMs: 8000 });
    channel.start();
    await vi.waitFor(() => expect(schedule).toHaveBeenCalledTimes(1));
    expect(schedule.mock.calls[0][1]).toBe(5000);
    schedule.mock.calls[0][0]();
    await vi.waitFor(() => expect(schedule).toHaveBeenCalledTimes(2));
    expect(schedule.mock.calls[1][1]).toBe(8000);
    channel.stop();
  });

  it('resync reconecta de inmediato', async () => {
    const schedule = vi.fn();
    const fetchImpl = vi.fn().mockResolvedValue(streamResponse(['event: conectado\ndata: {}\n\nevent: resync\ndata: {}\n\n', 'event: pedido\ndata: {"id_pedido": 1}\n\n']));
    const channel = createServerEventsChannel({ fetchImpl, schedule });
    const listener = vi.fn(); channel.subscribe(listener);
    channel.start();
    await vi.waitFor(() => expect(schedule).toHaveBeenCalledWith(expect.any(Function), 0));
    expect(listener).toHaveBeenCalledWith({ kind: 'event', type: 'resync', data: {} });
    // Lo que llega después del resync en el stream viejo se descarta.
    expect(listener).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'pedido' }));
    channel.stop();
  });

  it('429 espera el Retry-After antes de reintentar', async () => {
    const schedule = vi.fn();
    const fetchImpl = vi.fn().mockResolvedValue({ ok: false, status: 429, headers: { get: () => '30' } });
    const channel = createServerEventsChannel({ fetchImpl, schedule });
    channel.start();
    await vi.waitFor(() => expect(schedule).toHaveBeenCalledWith(expect.any(Function), 30000));
    expect(channel.status).toBe('reconnecting');
    channel.stop();
  });
});
