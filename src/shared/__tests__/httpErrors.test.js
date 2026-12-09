import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_STATUS_MESSAGES,
  NETWORK_ERROR_MESSAGE,
  TIMEOUT_ERROR_MESSAGE,
  describeValidationDetail,
  fetchWithTimeout,
  isTransientError,
  messageForResponse,
} from '../httpErrors';

describe('messageForResponse', () => {
  it('muestra el texto del backend en un 4xx', () => {
    expect(messageForResponse(409, { detail: 'El código R-1 ya existe.' })).toBe('El código R-1 ya existe.');
  });

  it('nunca muestra el detalle técnico de un 5xx', () => {
    const message = messageForResponse(500, { detail: 'psycopg.errors.NumericValueOutOfRange' });
    expect(message).toBe(DEFAULT_STATUS_MESSAGES[500]);
    expect(message).not.toContain('psycopg');
  });

  it.each([502, 503, 504])('explica que el servidor no está disponible (%i)', (status) => {
    expect(messageForResponse(status, null)).toBe(DEFAULT_STATUS_MESSAGES[status]);
  });

  it('usa el texto de la feature antes que el genérico', () => {
    expect(messageForResponse(403, null, { statusMessages: { 403: 'Sin permiso de clientes.' } })).toBe('Sin permiso de clientes.');
  });

  it('con preferDetail false ignora el detail de un 4xx', () => {
    expect(messageForResponse(404, { detail: 'Order not found' }, { preferDetail: false }))
      .toBe(DEFAULT_STATUS_MESSAGES[404]);
  });

  it('un estado desconocido de servidor usa el mensaje de error interno', () => {
    expect(messageForResponse(507, null)).toBe(DEFAULT_STATUS_MESSAGES[500]);
  });
});

describe('describeValidationDetail', () => {
  it('traduce errores de Pydantic conocidos a frases en español sin el texto en inglés', () => {
    const message = describeValidationDetail([
      { loc: ['body', 'piezas', 0, 'RECTANGULO', 'width_mm'], msg: 'Input should be greater than 0', type: 'greater_than' },
      { loc: ['body', 'codigo'], msg: 'String should have at most 40 characters', type: 'string_too_long' },
    ]);
    expect(message).toBe('Revisa los datos: Ancho: debe ser mayor que cero. Código: es demasiado largo.');
    expect(message).not.toMatch(/Input should|String should/);
  });

  it('usa el texto de respaldo si el error no se reconoce', () => {
    expect(describeValidationDetail([{ loc: ['body', 'x'], msg: 'raro' }], 'Revisa el pedido.')).toBe('Revisa el pedido.');
  });

  it('respeta un detail en texto', () => {
    expect(describeValidationDetail('El DNI debe tener 8 dígitos.')).toBe('El DNI debe tener 8 dígitos.');
  });

  it('no repite frases y muestra como máximo tres', () => {
    const item = { loc: ['body', 'cantidad'], type: 'missing' };
    const many = ['a', 'b', 'c', 'd'].map((name) => ({ loc: ['body', name === 'a' ? 'cantidad' : name === 'b' ? 'dni' : name === 'c' ? 'motivo' : 'codigo'], type: 'missing' }));
    expect(describeValidationDetail([item, item])).toBe('Revisa los datos: Cantidad: es obligatorio.');
    expect(describeValidationDetail(many).match(/es obligatorio/g)).toHaveLength(3);
  });
});

describe('isTransientError', () => {
  it.each([[0, true], [408, true], [429, true], [503, true], [401, false], [422, false]])('estado %i → %s', (status, expected) => {
    expect(isTransientError({ status })).toBe(expected);
  });
});

describe('fetchWithTimeout', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it('devuelve la respuesta y el JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ a: 1 }) }));
    const { response, data } = await fetchWithTimeout('/x');
    expect(response.status).toBe(200);
    expect(data).toEqual({ a: 1 });
  });

  it('un cuerpo no JSON (por ejemplo, una página HTML de error) queda en null', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 502, json: async () => { throw new SyntaxError('x'); } }));
    const { data } = await fetchWithTimeout('/x');
    expect(data).toBeNull();
  });

  it('informa sin conexión cuando fetch falla', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(fetchWithTimeout('/x')).rejects.toMatchObject({ kind: 'network', message: NETWORK_ERROR_MESSAGE });
  });

  it('corta la petición al agotar el tiempo', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((url, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    })));
    const pending = fetchWithTimeout('/x', { timeoutMs: 1000 });
    const assertion = expect(pending).rejects.toMatchObject({ kind: 'timeout', message: TIMEOUT_ERROR_MESSAGE });
    await vi.advanceTimersByTimeAsync(1000);
    await assertion;
  });

  it('una cancelación externa se propaga como AbortError, no como timeout', async () => {
    const controller = new AbortController();
    vi.stubGlobal('fetch', vi.fn((url, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    })));
    const pending = fetchWithTimeout('/x', { signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });
});
