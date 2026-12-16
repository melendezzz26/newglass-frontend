import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import comparisonV2 from '../../../../docs/contracts/optimization/comparison-v2.json';
import comparisonV1 from '../../../../docs/contracts/optimization/comparison-v1.json';
import { OptimizationPage } from '../OptimizationPage';
import { createFixturePendingOrdersSource } from '../pendingOrdersSource';
import { withPermissions } from '../../authentication/__tests__/permissionFixtures';

const user = withPermissions({ id_usuario: 1, usuario: 'Operario', rol: 'Operario' });
beforeEach(() => localStorage.clear());

function setupV2({ partial = false, lostResponse = false, conflict = false, actingUser = user, beamStatistics = null, notStarted = false, separation, active = false, distributed = false, v2Only = false, wrapSource = value => value } = {}) {
  const current = structuredClone(partial ? comparisonV2.mixed : comparisonV2.completed);
  if (active) {
    current.status = 'EN_EJECUCION';
    current.terminal = false;
    current.supervisor_stopped = false;
    current.incomplete = false;
    current.selection_allowed = false;
    current.confirmable = false;
    current.selected_execution_id = null;
    current.cancellation_status = 'NONE';
    current.executions.forEach(execution => Object.assign(execution, {
      status: 'EN_EJECUCION', dispatch_state: 'QUEUED', outcome: null,
      result_available: false, complete: false, eligible: false, placed_units: 0,
      metrics: null, computation_time_ms: null, diagnostic: null,
    }));
  }
  if (separation !== undefined) current.configuration.separacion_mm = separation;
  if (beamStatistics) Object.assign(current.executions.find(e => e.method === 'M6-BS').diagnostic.statistics, beamStatistics);
  if (notStarted) {
    const execution = current.executions.find(e => e.method === 'HF');
    execution.diagnostic.termination_reason = 'MEMORY_BUDGET_EXCEEDED';
    Object.assign(execution.diagnostic.statistics, { runtime_engine_started: 0, runtime_dispatched: 0, runtime_not_started_global: 1 });
  }
  current.requested_pieces = structuredClone(comparisonV1.completed.requested_pieces).map(piece => ({ ...piece, cantidad: 2 }));
  const source = wrapSource(createFixturePendingOrdersSource([{ id_pedido: 1, cliente: 'Cliente de prueba',
    piezas: current.requested_pieces }]));
  const apiV2 = {
    methods: comparisonV2.catalog.map(method => method.code),
    catalog: comparisonV2.catalog,
    start: vi.fn(async () => structuredClone(current)),
    lookup: vi.fn(async () => structuredClone(current)),
    choose: vi.fn(async (_, executionId) => {
      current.selected_execution_id = executionId; current.version++; current.confirmable = true;
      return structuredClone(current);
    }),
    confirm: vi.fn(async (_, operation) => {
      if (conflict) throw Object.assign(new Error('El stock cambió.'), { status: 409 });
      current.confirmed = true; current.confirmable = false; current.selection_allowed = false; current.version++;
      current.confirmation = { execution_id: current.selected_execution_id, key: operation.key, expected_version: operation.version,
        method: current.executions.find(e => e.execution_id === current.selected_execution_id).method };
      current.executions.forEach(e => { e.eligible = false; });
      if (lostResponse) throw Object.assign(new Error('Respuesta perdida.'), { status: 0 });
      return {};
    }),
    load: vi.fn(async () => structuredClone(current)),
    result: vi.fn(async (_, execution) => {
      if (execution.result_available === false) return structuredClone(comparisonV2.failed_result);
      if (execution.outcome === 'PARTIAL') return structuredClone(comparisonV2.partial_result);
      return structuredClone(comparisonV2.results[execution.execution_id]);
    }),
    manifest: vi.fn(async (_, execution) => ({ profile: 'comparison-v2', schema_version: 2,
      comparison_id: current.comparison_id, execution_id: execution.execution_id, method: execution.method,
      revision: 0, execution_sequence: 0, preparation_completed: false, processed_units: 0, evaluations: 0,
      phase: 'TERMINAL', current: null, last_orientation: null, ordered_units: [], total: 0, next_offset: null, items: [] })),
    observe: vi.fn(async () => {}),
    progress: vi.fn(async () => ({ state: 'WAITING', cancellation: 'NONE', current_engine: null, events: [],
      version: current.version, poll_after_ms: 1000, next_sequence: 1, has_more: false })),
    forExecution: vi.fn(() => ({ loadVisualMask: vi.fn() })),
    release: vi.fn(async value => ({ ...structuredClone(value), version: value.version + 1, released: true })),
    cancel: vi.fn(async (_current, key) => {
      current.cancellation_status = 'REQUESTED'; current.version++;
      return { profile: 'comparison-v2', comparison_id: current.comparison_id,
        version: current.version, cancel_state: 'REQUESTED', terminal: false, supervisor_stopped: false, key };
    }),
    cancellation: vi.fn(async () => ({
      profile: 'comparison-v2', comparison_id: current.comparison_id, version: current.version,
      cancel_state: current.cancellation_status ?? 'NONE',
      terminal: current.terminal, supervisor_stopped: current.supervisor_stopped })),
  };
  const v1 = { start: vi.fn(), load: vi.fn(), lookup: vi.fn(), observe: vi.fn(), result: vi.fn(), manifest: vi.fn(),
    forExecution: vi.fn(), choose: vi.fn(), confirm: vi.fn(), release: vi.fn() };
  const view = render(<OptimizationPage user={actingUser} source={source} comparisonAdapter={v1} comparisonV2Adapter={apiV2} distributed={distributed || v2Only} v2Only={v2Only} />);
  const completeCancellation = () => {
    current.cancellation_status = 'CANCELLED'; current.terminal = true;
    current.supervisor_stopped = true; current.status = 'FALLIDA';
    current.version++;
    current.executions.forEach(execution => Object.assign(execution, {
      status: 'FALLIDA', dispatch_state: 'TERMINATED', outcome: 'FAILED',
      diagnostic: { origin: 'SUPERVISOR', termination_reason: 'CANCELLED', statistics: {} },
    }));
  };
  return { apiV2, v1, view, completeCancellation };
}

test('Staging abre en V2 y solo inicia comparaciones de seis motores', async () => {
  const { apiV2, v1 } = setupV2({ v2Only: true });
  expect(screen.getByLabelText('Métodos')).toHaveValue('comparison-v2');
  expect(screen.queryByRole('option', { name: /Tres métodos/ })).not.toBeInTheDocument();
  fireEvent.click(await screen.findByRole('checkbox', { name: /Pedido #1/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Comparar con los seis motores' }));
  await waitFor(() => expect(apiV2.start).toHaveBeenCalledOnce());
  expect(v1.start).not.toHaveBeenCalled();
});

test('Staging conserva la consulta del historial V1', async () => {
  const { apiV2, v1 } = setupV2({ v2Only: true });
  const old = { ...comparisonV1.completed, released: true };
  v1.load.mockResolvedValue(old);
  apiV2.history = vi.fn(async () => ({ next_before_id: null, items: [{
    profile: 'comparison-v1', comparison_id: old.comparison_id, started_at: '2026-11-11T10:00:00Z',
    order_ids: old.order_ids, status: old.status, released: true, confirmed: false,
  }] }));
  fireEvent.click(screen.getByRole('button', { name: 'Ver comparaciones anteriores' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Ver comparación #' + old.comparison_id }));
  await waitFor(() => expect(v1.load).toHaveBeenCalledWith(old.comparison_id, expect.any(AbortSignal)));
  expect(screen.queryByRole('button', { name: 'Comparar con los tres motores' })).not.toBeInTheDocument();
});

test('distributed V2 displays a queued work, polls once per cycle and retains ownership on remount', async () => {
  const { apiV2, v1, view } = setupV2({ active: true, distributed: true });
  await startV2();
  expect(await screen.findByText('El trabajo está guardado. Comenzará cuando haya una plaza de cálculo disponible.')).toBeVisible();
  expect(apiV2.progress).toHaveBeenCalledTimes(1);
  expect(apiV2.observe).not.toHaveBeenCalled();
  expect(apiV2.manifest).not.toHaveBeenCalled();
  expect(localStorage.getItem('newglass:comparison:1:v2:progress:43')).toBe('1');
  const previousSignal = apiV2.progress.mock.calls[0][2];
  view.unmount();
  expect(previousSignal.aborted).toBe(true);
  const another = withPermissions({ id_usuario: 8, usuario: 'Otro', rol: 'Administrador' });
  render(<OptimizationPage user={another} source={createFixturePendingOrdersSource([])} comparisonAdapter={v1}
    comparisonV2Adapter={apiV2} distributed />);
  await screen.findByText('No hay pedidos pendientes.');
  expect(apiV2.load.mock.calls.filter(([id]) => id === 43)).toHaveLength(1);
  expect(screen.queryByText('#43')).not.toBeInTheDocument();
});

test('distributed V2 shows the illustrative calculation only on the engine in progress', async () => {
  const { apiV2 } = setupV2({ active: true, distributed: true });
  apiV2.progress.mockImplementation(async (id) => ({ state: 'RUNNING', cancellation: 'NONE', job_id: id,
    current_engine: { execution_id: comparisonV2.completed.executions[0].execution_id, method: comparisonV2.completed.executions[0].method },
    events: [], version: 1, poll_after_ms: 1000, next_sequence: 0, has_more: false }));
  await startV2();
  expect(await screen.findByRole('region', { name: /Cálculo en curso de/ })).toBeInTheDocument();
  expect(screen.getByText(/Vista ilustrativa mientras el servidor calcula/)).toBeInTheDocument();
  expect(screen.getAllByText('En cola: este motor calcula cuando termine el que está en curso.').length)
    .toBe(comparisonV2.completed.executions.length - 1);
  expect(apiV2.manifest).not.toHaveBeenCalled();
});

test('a 410 visual stream switches to persisted snapshots without retrying the visual stream', async () => {
  const { apiV2 } = setupV2({ active: true });
  apiV2.observe.mockRejectedValue(Object.assign(new Error('Visual no disponible'), { status: 410 }));
  await startV2();
  expect(await screen.findByText('El detalle visual temporal no está disponible. Los resultados guardados se conservan.')).toBeVisible();
  await waitFor(() => expect(apiV2.load.mock.calls.length).toBeGreaterThanOrEqual(2), { timeout: 2500 });
  expect(apiV2.observe).toHaveBeenCalledTimes(1);
});

async function startV2() {
  fireEvent.click(await screen.findByRole('checkbox', { name: /Pedido #1/ }));
  fireEvent.change(screen.getByLabelText('Métodos'), { target: { value: 'comparison-v2' } });
  fireEvent.click(screen.getByRole('button', { name: 'Comparar con los seis motores' }));
  await screen.findByRole('tab', { name: 'Comparación' });
}

test.each(['0', '0.01'])('shows the applied separation %s mm across all six methods and comparison', async separation => {
  setupV2({ separation }); await startV2();
  for (const label of ['FF', 'BF', 'WF', 'HF', 'BRF', 'BS-2', 'Comparación']) {
    fireEvent.click(screen.getByRole('tab', { name: new RegExp(label) }));
    expect(screen.getByText(`Separación de corte: ${separation} mm`)).toBeVisible();
  }
});

test('comparison-v2 reuses seven dynamic tabs and requires a manual choice before confirmation', async () => {
  const { apiV2, v1 } = setupV2(); await startV2();
  const expectedTabs = ['Comparación', 'FF', 'BF', 'WF', 'HF', 'BRF', 'BS-2'];
  expect(screen.getAllByRole('tab')).toHaveLength(7);
  for (const label of expectedTabs) expect(screen.getByRole('tab', { name: new RegExp(label) })).toBeVisible();
  expect(apiV2.start).toHaveBeenCalledOnce();
  expect(v1.start).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('tab', { name: 'Comparación' }));
  expect(screen.getByRole('table', { name: 'Métricas de 6 motores' })).toHaveTextContent('Métricas de 6 motores');
  expect(screen.getByRole('table', { name: 'Métricas de 6 motores' })).toHaveTextContent('Cobertura');
  expect(screen.getByRole('table', { name: 'Métricas de 6 motores' })).toHaveTextContent('Retazos reutilizados');
  expect(screen.getAllByRole('radio')).toHaveLength(6);
  expect(screen.queryAllByRole('radio', { checked: true })).toHaveLength(0);
  expect(screen.getByRole('button', { name: 'Confirmar distribución elegida' })).toBeDisabled();
  const lastTab = screen.getByRole('tab', { name: /BS-2/ });
  screen.getByRole('tab', { name: 'Comparación' }).focus();
  fireEvent.keyDown(screen.getByRole('tab', { name: 'Comparación' }), { key: 'End' });
  expect(lastTab).toHaveFocus();
});

test.each([false, true])('manual v2 confirmation keeps history after reload, lost response=%s', async lostResponse => {
  const { apiV2, v1, view } = setupV2({ lostResponse }); await startV2();
  fireEvent.click(screen.getByRole('tab', { name: 'Comparación' }));
  fireEvent.click(screen.getByRole('radio', { name: /Best Residual Fit/ }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Confirmar distribución elegida' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar distribución elegida' }));
  expect(screen.getByRole('alertdialog')).toHaveTextContent('Best Residual Fit');
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Confirmar corte' }));
  await screen.findByText(/Trabajo #43 confirmado/);
  expect(apiV2.confirm).toHaveBeenCalledOnce(); expect(v1.confirm).not.toHaveBeenCalled();
  expect(screen.getAllByRole('tab')).toHaveLength(7);
  view.unmount();
  render(<OptimizationPage user={user} source={createFixturePendingOrdersSource([])} comparisonAdapter={v1} comparisonV2Adapter={apiV2} />);
  await screen.findByText('Corte confirmado');
  expect(apiV2.start).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole('tab', { name: 'Comparación' }));
  expect(screen.getByRole('radio', { name: /Best Residual Fit/ })).toBeChecked();
  expect(screen.getAllByRole('radio').every(r => r.disabled)).toBe(true);
});

test.each(comparisonV2.catalog)('a pending $code selection keeps its native radio checked and focused until the durable response arrives', async ({ name }) => {
  const { apiV2 } = setupV2(); await startV2();
  fireEvent.click(screen.getByRole('tab', { name: 'Comparación' }));
  const choose = apiV2.choose.getMockImplementation();
  let releaseSelection;
  const response = new Promise(resolve => { releaseSelection = resolve; });
  apiV2.choose.mockImplementation(async (...args) => { await response; return choose(...args); });
  const radio = screen.getByRole('radio', { name: `Elegir ${name}`, exact: true });
  try {
    radio.focus();
    fireEvent.click(radio);
    expect(screen.getByRole('radio', { name: `Elegir ${name}`, exact: true })).toBe(radio);
    expect(radio).toBeChecked();
    expect(radio).toBeEnabled();
    expect(radio).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Procesando…' })).toBeDisabled();
  } finally { releaseSelection(); }
  await waitFor(() => expect(screen.getByRole('button', { name: 'Confirmar distribución elegida' })).toBeEnabled());
  expect(radio).toBeChecked();
  expect(radio).toHaveFocus();
  expect(apiV2.choose).toHaveBeenCalledOnce();
});

test.each([0, 409])('failed selection status %s restores the last durable choice and never confirms', async status => {
  const { apiV2 } = setupV2(); await startV2();
  fireEvent.click(screen.getByRole('tab', { name: 'Comparación' }));
  const previous = screen.getByRole('radio', { name: 'Elegir First Fit', exact: true });
  fireEvent.click(previous);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Confirmar distribución elegida' })).toBeEnabled());
  let rejectSelection;
  apiV2.choose.mockReturnValueOnce(new Promise((_, reject) => { rejectSelection = reject; }));
  const next = screen.getByRole('radio', { name: 'Elegir Best Residual Fit', exact: true });
  fireEvent.click(next);
  expect(next).toBeChecked();
  expect(screen.getByRole('button', { name: 'Procesando…' })).toBeDisabled();
  rejectSelection(Object.assign(new Error('No se pudo guardar la elección.'), { status }));
  await screen.findByText('No se pudo guardar la elección.');
  await waitFor(() => expect(previous).toBeChecked());
  expect(next).not.toBeChecked();
  expect(apiV2.confirm).not.toHaveBeenCalled();
});

test('v2 conflict refreshes durable state and preserves the manual selection', async () => {
  const { apiV2 } = setupV2({ conflict: true }); await startV2();
  fireEvent.click(screen.getByRole('tab', { name: 'Comparación' }));
  fireEvent.click(screen.getByRole('radio', { name: /Best Residual Fit/ }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Confirmar distribución elegida' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar distribución elegida' }));
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Confirmar corte' }));
  await screen.findByText('El stock cambió.');
  await waitFor(() => expect(screen.getByRole('radio', { name: /Best Residual Fit/ })).toBeEnabled());
  expect(screen.getByRole('radio', { name: /Best Residual Fit/ })).toBeChecked();
  expect(apiV2.confirm).toHaveBeenCalledOnce();
});

test('a network failure before commit retains the same idempotent operation on retry', async () => {
  const { apiV2 } = setupV2(); await startV2();
  apiV2.confirm.mockRejectedValueOnce(Object.assign(new Error('Sin conexión.'), { status: 0 }));
  fireEvent.click(screen.getByRole('tab', { name: 'Comparación' }));
  fireEvent.click(screen.getByRole('radio', { name: /Best Residual Fit/ }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Confirmar distribución elegida' })).toBeEnabled());
  const submit = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar distribución elegida' }));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Confirmar corte' }));
  };
  submit(); await screen.findByText('Sin conexión.');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Confirmar distribución elegida' })).toBeEnabled());
  submit(); await screen.findByText(/Trabajo #43 confirmado/);
  expect(apiV2.confirm).toHaveBeenCalledTimes(2);
  expect(apiV2.confirm.mock.calls[0][1]).toEqual(apiV2.confirm.mock.calls[1][1]);
});

test('v2 confirmation requires the confirmation permission', async () => {
  setupV2({ actingUser: { ...user, permisos: user.permisos.filter(p => p !== 'optimization.confirm') } });
  await startV2(); fireEvent.click(screen.getByRole('tab', { name: 'Comparación' }));
  expect(screen.queryByRole('button', { name: 'Confirmar distribución elegida' })).not.toBeInTheDocument();
});

test('partial M6 and failed HF remain independent and retain their actual diagnostics', async () => {
  setupV2({ partial: true }); await startV2();
  fireEvent.click(screen.getByRole('tab', { name: 'Comparación' }));
  const table = screen.getByRole('table', { name: 'Métricas de 6 motores' });
  expect(within(table).getByRole('row', { name: /Hole Filling/ })).toHaveTextContent('Error técnico');
  expect(within(table).getByRole('row', { name: /Hole Filling/ })).toHaveTextContent('El proceso se interrumpió.');
  expect(within(table).getByRole('row', { name: /M6-BS/ })).toHaveTextContent('Parcial');
  expect(within(table).getByRole('row', { name: /M6-BS/ })).toHaveTextContent('límite de expansiones');
  fireEvent.click(screen.getByRole('tab', { name: /BS-2/ }));
  const beamPanel = screen.getByRole('tabpanel', { name: /BS-2/ });
  fireEvent.click(within(beamPanel).getByRole('button', { name: /Resultado/ }));
  const pending = await within(beamPanel).findByRole('region', { name: 'Piezas sin colocar' });
  expect(pending).toHaveTextContent('2 unidades');
  fireEvent.click(within(pending).getAllByText(/Pendientes por límite de recursos/)[0]);
  expect(pending).toHaveTextContent('Unidades exactas:');
  fireEvent.click(screen.getByRole('tab', { name: 'Comparación' }));
  expect(screen.getByRole('radio', { name: /Hole Filling/ })).toBeDisabled();
  expect(screen.getByRole('radio', { name: /Beam Search/ })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Confirmar distribución elegida' })).toBeDisabled();
});

test('a method cancelled before dispatch does not appear to have exhausted its own memory', async () => {
  setupV2({ partial: true, notStarted: true }); await startV2();
  fireEvent.click(screen.getByRole('tab', { name: 'Comparación' }));
  const row = within(await screen.findByRole('table', { name: 'Métricas de 6 motores' })).getByRole('row', { name: /Hole Filling/ });
  expect(row).toHaveTextContent('No ejecutado por interrupción global');
  expect(row).not.toHaveTextContent('Interrumpido por recursos');
});

test('M6 completed by the First Fit fallback says so in the method details', async () => {
  setupV2({ beamStatistics: { fallback_used: 1, fallback_from_time_limit: 1, fallback_beam_units: 0, fallback_units: 2 } });
  await startV2();
  fireEvent.click(screen.getByRole('tab', { name: /BS-2/ }));
  const beamPanel = screen.getByRole('tabpanel', { name: /BS-2/ });
  const details = within(beamPanel).getByText('Detalles del método').closest('details');
  expect(details).toHaveTextContent('Búsqueda continuada con respaldo First Fit: M6 decidió 0 unidades y el respaldo 2 unidades.');
  expect(within(beamPanel).getAllByText('Completo').length).toBeGreaterThan(0);
});

test('M6 without fallback counters shows no fallback label', async () => {
  setupV2(); await startV2();
  fireEvent.click(screen.getByRole('tab', { name: /BS-2/ }));
  const beamPanel = screen.getByRole('tabpanel', { name: /BS-2/ });
  expect(within(beamPanel).getByText('Detalles del método')).toBeInTheDocument();
  expect(within(beamPanel).queryByText(/respaldo First Fit/)).not.toBeInTheDocument();
});

test('reloading a v2 comparison consults its durable ID without starting another comparison', async () => {
  const { apiV2 } = setupV2(); await startV2();
  await waitFor(() => expect(apiV2.result).toHaveBeenCalled());
  expect(apiV2.start).toHaveBeenCalledOnce();
  expect(apiV2.load).toHaveBeenCalledWith(43, expect.anything());
});

test('explicit idempotency-key recovery uses the v2 profile without starting a second comparison', async () => {
  const { apiV2, v1 } = setupV2(); await startV2();
  fireEvent.click(screen.getByText('Consulta avanzada'));
  fireEvent.change(screen.getByLabelText('Recuperar por clave idempotente'), { target: { value: 'b07-recovery-key' } });
  fireEvent.click(screen.getByRole('button', { name: 'Recuperar', exact: true }));
  await screen.findByRole('tab', { name: 'Comparación' });
  await waitFor(() => expect(apiV2.lookup).toHaveBeenCalledWith('b07-recovery-key', expect.anything()));
  expect(apiV2.start).toHaveBeenCalledOnce();
  expect(v1.load).not.toHaveBeenCalled();
  expect(screen.getAllByRole('tab')).toHaveLength(7);
});

test('history opens a saved comparison without IDs entered or another calculation', async () => {
  const { apiV2 } = setupV2();
  apiV2.history = vi.fn(async () => ({ items: [{ comparison_id: 43, profile: 'comparison-v2',
    started_at: '2026-11-06T12:00:00Z', order_ids: [1], status: 'COMPLETADA', confirmed: false, released: false }], next_before_id: null }));
  fireEvent.click(screen.getByRole('button', { name: 'Ver comparaciones anteriores' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Ver comparación #43' }));
  await screen.findByRole('tab', { name: 'Comparación' });
  expect(apiV2.load).toHaveBeenCalledWith(43, expect.anything());
  expect(apiV2.start).not.toHaveBeenCalled();
  expect(screen.getByText(/6 de 6 métodos completaron/)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Actualizar resultado' })).toBeVisible();
  expect(screen.getByLabelText('Recuperar por clave idempotente')).not.toBeVisible();
});

test('confirmation waits for the selected material proposal to load', async () => {
  const { apiV2 } = setupV2();
  const original = apiV2.result.getMockImplementation();
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  apiV2.result.mockImplementation(async (...args) => { await pending; return original(...args); });
  try {
    await startV2();
    fireEvent.click(screen.getByRole('tab', { name: 'Comparación' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Elegir First Fit', exact: true }));
    await waitFor(() => expect(apiV2.choose).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Confirmar distribución elegida' })).toBeDisabled();
    expect(apiV2.confirm).not.toHaveBeenCalled();
  } finally { release(); }
  await waitFor(() => expect(screen.getByRole('button', { name: 'Confirmar distribución elegida' })).toBeEnabled());
});


test('EN-UX-004 requires explicit confirmation and never claims worker closure on HTTP 202', async () => {
  const { apiV2, completeCancellation } = setupV2({ active: true });
  await startV2();
  const cancel = await screen.findByRole('button', { name: 'Cancelar optimización' });
  expect(apiV2.cancel).not.toHaveBeenCalled();
  fireEvent.click(cancel);
  expect(screen.getByRole('alertdialog')).toHaveTextContent(/trabajo #43/i);
  expect(screen.getByRole('alertdialog')).toHaveTextContent('ningún proceso sigue ejecutándose');
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Solicitar cancelación' }));
  await waitFor(() => expect(apiV2.cancel).toHaveBeenCalledOnce());
  await screen.findByText(/El backend está deteniendo los motores/);
  expect(screen.queryByText(/Cancelación confirmada. Se verificó/)).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Cancelar optimización' })).not.toBeInTheDocument();
  completeCancellation();
  fireEvent.click(screen.getByRole('button', { name: 'Actualizar resultado' }));
  await screen.findByText(/Cancelación confirmada. Se verificó/);
  expect(screen.getByRole('button', { name: 'Preparar otro trabajo' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Liberar pedidos sin confirmar' })).not.toBeInTheDocument();
  expect(apiV2.confirm).not.toHaveBeenCalled();
  expect(apiV2.release).not.toHaveBeenCalled();
});

test('EN-UX-004 preserves a cancellation after reload without new optimization or fake cancel', async () => {
  const { apiV2, v1, view } = setupV2({ active: true });
  await startV2();
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar optimización' }));
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Solicitar cancelación' }));
  await screen.findByText(/El backend está deteniendo los motores/);
  view.unmount();
  render(<OptimizationPage user={user} source={createFixturePendingOrdersSource([])}
    comparisonAdapter={v1} comparisonV2Adapter={apiV2} />);
  await screen.findByText(/El backend está deteniendo los motores/);
  expect(apiV2.start).toHaveBeenCalledOnce();
  expect(apiV2.cancel).toHaveBeenCalledOnce();
  expect(screen.queryByRole('button', { name: 'Cancelar optimización' })).not.toBeInTheDocument();
});


test('EN-UX-004 retries a stale supervisor version with one stable cancellation key', async () => {
  const { apiV2 } = setupV2({ active: true });
  await startV2();
  const actual = apiV2.cancel.getMockImplementation();
  const load = apiV2.load.getMockImplementation();
  let durableVersion = 0;
  apiV2.load.mockImplementation(async () => {
    const snapshot = await load();
    return { ...snapshot, version: Math.max(snapshot.version, durableVersion) };
  });
  const versions = [], keys = [];
  apiV2.cancel.mockImplementation(async (current, key) => {
    versions.push(current.version); keys.push(key);
    if (versions.length === 1) {
      // A committed worker lifecycle transition outran the rendered summary.
      durableVersion = current.version + 1;
      throw Object.assign(new Error('La versión del trabajo cambió.'), {
        status: 409, code: 'STATE_CONFLICT',
      });
    }
    return actual(current, key);
  });
  fireEvent.click(await screen.findByRole('button', { name: 'Cancelar optimización' }));
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Solicitar cancelación' }));
  await waitFor(() => expect(apiV2.cancel).toHaveBeenCalledTimes(2));
  expect(versions[1]).toBeGreaterThan(versions[0]);
  expect(keys[0]).toBe(keys[1]);
  expect(keys[0]).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
  await screen.findByText(/El backend está deteniendo los motores/);
  expect(screen.queryByText(/Cancelación confirmada. Se verificó/)).not.toBeInTheDocument();
});

test('EN-UX-004 shows a cancelled engine as an intentional stop, not a technical error or live replay', async () => {
  const { completeCancellation } = setupV2({ active: true });
  await startV2();
  completeCancellation();
  fireEvent.click(screen.getByRole('button', { name: 'Actualizar resultado' }));
  await screen.findByText(/Cancelación confirmada. Se verificó/);
  expect(screen.getByText('Cancelación confirmada', { selector: '.ng-feedback__title' })).toBeVisible();
  expect(screen.queryByText('Operación completada', { selector: '.ng-feedback__title' })).not.toBeInTheDocument();
  expect(screen.getByText(/6 cancelados por solicitud/)).toBeVisible();
  expect(screen.queryByText('Comparación parcialmente completada.')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab', { name: /^FF/ }));
  const panel = screen.getByRole('region', { name: 'Ejecución First Fit' });
  expect(within(panel).getByText('Cancelado', { selector: '.comparison-status' })).toHaveClass('is-cancelled');
  expect(within(panel).getByText('La ejecución fue cancelada.')).toBeVisible();
  expect(within(panel).queryByText('Error', { exact: true })).not.toBeInTheDocument();
  expect(within(panel).getByText('Ejecución cancelada · consulta de pasos registrados')).toBeVisible();
  expect(within(panel).queryByText('Cálculo terminado · mostrando pasos observados')).not.toBeInTheDocument();
  expect(within(panel).queryByRole('button', { name: 'Pausar vista' })).not.toBeInTheDocument();
  expect(within(panel).getByText('No se registraron máscaras de piezas antes de cancelar este motor.')).toBeVisible();
  expect(screen.getByText(/Cancelación confirmada. Se verificó el cierre de procesos/)).toBeVisible();
});

test('EN-UX-004 double confirmation click sends only one cancellation request', async () => {
  const { apiV2 } = setupV2({ active: true });
  await startV2();
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar optimización' }));
  const submit = within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Solicitar cancelación' });
  // fireEvent.doubleClick alone emits dblclick (not the two click events).
  // Reproduce the actual submission clicks while the mutation is guarded.
  fireEvent.click(submit);
  fireEvent.click(submit);
  await waitFor(() => expect(apiV2.cancel).toHaveBeenCalledTimes(1));
  await screen.findByText(/El backend está deteniendo los motores/);
  expect(screen.queryByText(/Cancelación confirmada. Se verificó/)).not.toBeInTheDocument();
});

test('EN-UX-004 network failure keeps one operation key and never invents a cancelled terminal', async () => {
  const { apiV2 } = setupV2({ active: true });
  const actual = apiV2.cancel.getMockImplementation();
  const keys = [];
  apiV2.cancel.mockImplementationOnce(async (_current, key) => {
    keys.push(key);
    throw Object.assign(new Error('No se pudo conectar.'), { status: 0, code: 'NETWORK_ERROR' });
  }).mockImplementationOnce(async (current, key) => {
    keys.push(key);
    return actual(current, key);
  });
  await startV2();
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar optimización' }));
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Solicitar cancelación' }));
  await screen.findByText('No se pudo conectar.');
  expect(screen.queryByText(/Cancelación confirmada. Se verificó/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar optimización' }));
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Solicitar cancelación' }));
  await waitFor(() => expect(apiV2.cancel).toHaveBeenCalledTimes(2));
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBe(keys[1]);
  await screen.findByText(/El backend está deteniendo los motores/);
});

test('con notificaciones del servidor en vivo desaparece "Actualizar resultado" (observación docente)', async () => {
  const listeners = new Set();
  const wrapSource = source => ({ ...source,
    subscribe(listener) { listeners.add(listener); const off = source.subscribe(listener); return () => { listeners.delete(listener); off(); }; } });
  setupV2({ v2Only: true, wrapSource });
  await screen.findByRole('checkbox', { name: /Pedido #1/ });
  expect(screen.getByRole('button', { name: 'Actualizar resultado' })).toBeVisible();
  act(() => listeners.forEach(listener => listener({ type: 'realtime', live: true })));
  expect(screen.queryByRole('button', { name: 'Actualizar resultado' })).not.toBeInTheDocument();
  expect(screen.getByText('Actualización en tiempo real')).toBeVisible();
  act(() => listeners.forEach(listener => listener({ type: 'realtime', live: false })));
  expect(screen.getByRole('button', { name: 'Actualizar resultado' })).toBeVisible();
});
