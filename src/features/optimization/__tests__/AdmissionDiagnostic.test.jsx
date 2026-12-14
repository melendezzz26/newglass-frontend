import { expect, test, vi } from 'vitest';
import { createComparisonApi } from '../comparisonApi';
import { createComparisonV2Api } from '../comparisonApiV2';
import { ADMISSIONS_CLOSED, admissionsClosedMessage } from '../admissionDiagnostic';

test.each([createComparisonApi, createComparisonV2Api])('solo conserva campos permitidos del 503', async create => {
  const response = { ok: false, status: 503, body: null, json: async () => ({ detail: {
    code: 'OPTIMIZER_BUSY', message: 'Ocupado', limit: { name: 'active_runs', actual: 1, maximum: 2, secret: 'do-not-show' },
    stack: 'do-not-show',
  } }) };
  const api = create({ fetchImpl: vi.fn().mockResolvedValue(response) });
  await expect(api.start([1], 'test-key-0001')).rejects.toMatchObject({
    admissionDiagnostic: { code: 'OPTIMIZER_BUSY', name: 'active_runs', actual: 1, maximum: 2 },
  });
  try { await api.start([1], 'test-key-0001'); } catch (error) {
    expect(JSON.stringify(error.admissionDiagnostic)).not.toContain('do-not-show');
  }
});

test.each([createComparisonApi, createComparisonV2Api])('preflight resource rejection preserves the not-accepted flag', async create => {
  const response = { ok: false, status: 503, body: null, json: async () => ({ detail: {
    code: 'RESOURCE_UNAVAILABLE', message: 'Reintenta.', request_accepted: false,
  } }) };
  const api = create({ fetchImpl: vi.fn().mockResolvedValue(response) });
  await expect(api.start([1], 'test-key-0001')).rejects.toMatchObject({
    status: 503, code: 'RESOURCE_UNAVAILABLE', requestAccepted: false,
  });
});

test.each([createComparisonApi, createComparisonV2Api])('uses the maintenance notice and retains the admission contract', async create => {
  const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: {
    code: ADMISSIONS_CLOSED, message: 'untranslated maintenance response', request_accepted: false,
  } }), { status: 503 }));
  await expect(create({ fetchImpl }).start([1], 'test-key-0001')).rejects.toMatchObject({
    message: admissionsClosedMessage, code: ADMISSIONS_CLOSED, status: 503, requestAccepted: false,
    admissionDiagnostic: null,
  });
});

test.each([createComparisonApi, createComparisonV2Api])('explica que no hay worker sin renderizar datos arbitrarios', async create => {
  const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: {
    code: 'WORKER_UNAVAILABLE', message: 'No hay un servidor de cálculo activo; inténtalo en unos minutos',
    request_accepted: false, debug: 'do-not-show',
  } }), { status: 503 }));
  await expect(create({ fetchImpl }).start([1], 'test-key-0001')).rejects.toMatchObject({
    status: 503, code: 'WORKER_UNAVAILABLE', requestAccepted: false,
    admissionDiagnostic: { code: 'WORKER_UNAVAILABLE',
      message: 'No hay un servidor de cálculo activo; inténtalo en unos minutos' },
  });
  try { await create({ fetchImpl }).start([1], 'test-key-0001'); } catch (error) {
    expect(JSON.stringify(error.admissionDiagnostic)).not.toContain('do-not-show');
  }
});
