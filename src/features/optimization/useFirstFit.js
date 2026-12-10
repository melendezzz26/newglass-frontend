import { useEffect, useReducer, useRef } from 'react';
import { ADMISSIONS_CLOSED } from './admissionDiagnostic.js';
import { buildRunRequest } from './runContract.js';
import { useDurableRun } from './useDurableRun.js';
import { initialOptimization, optimizationReducer } from './optimizationModel';

let runSequence = 0;
// TA-037: a 4xx or a 503 OPTIMIZER_BUSY never created a run; keep the reviewed work.
const rejection = error => ({ message: error.message, code: error.code ?? null, retryAfter: error.retryAfter ?? null,
  rejected: (error.status >= 400 && error.status < 500) || [ADMISSIONS_CLOSED, 'OPTIMIZER_BUSY'].includes(error.code) });
export function useFirstFit({ source, adapter, onSessionExpired, result, durableKey }) {
  const [state, dispatch] = useReducer(optimizationReducer, initialOptimization);
  const lifecycle = useRef(0);
  const stream = useRef(null);
  const activeRun = useRef(null);
  const busy = useRef(false);
  const durable = useDurableRun({ storageKey: durableKey, adapter, dispatch, onSessionExpired });
  useEffect(() => {
    const invalidate = () => { lifecycle.current++; };
    const unsubscribe = source.subscribe(event => {
      // La fuente también publica avisos del canal en vivo ('realtime', 'comparison') que esta
      // vista no usa: solo 'orders' y 'error' cambian su estado.
      if (event.type === 'orders') dispatch({ type: 'orders_received', orders: event.orders });
      else if (event.type === 'error') {
        if (event.error?.status === 401) onSessionExpired?.();
        dispatch({ type: 'orders_failed', message: event.error?.message });
      }
    });
    source.load();
    return () => { invalidate(); unsubscribe(); source.dispose(); stream.current?.dispose(); activeRun.current = null; };
  }, [source, onSessionExpired]);
  useEffect(() => { if (result) dispatch({ type: 'result', result }); }, [result]);
  async function prepare() {
    if (busy.current || !state.selected.length || state.connection !== 'connected') return;
    busy.current = true;
    const version = lifecycle.current;
    dispatch({ type: 'preparing' });
    try {
      const snapshot = await adapter.prepare(buildRunRequest(state.selected));
      if (version === lifecycle.current) dispatch({ type: 'prepared', snapshot });
    } catch (error) {
      if (error.status === 401) onSessionExpired?.();
      if (version === lifecycle.current) dispatch({ type: 'prepare_failed', message: error.message });
    } finally { busy.current = false; }
  }
  function run() {
    if (!state.snapshot || state.status === 'running') return;
    if (durableKey) return durable.start(state.snapshot.orders.map(order => order.id_pedido));
    stream.current?.dispose();
    const runId = `first-fit-${++runSequence}`;
    activeRun.current = runId;
    dispatch({ type: 'run', runId });
    try {
      stream.current = adapter.createEventSource(buildRunRequest(state.snapshot.orders.map(o => o.id_pedido)), { snapshot: state.snapshot });
      const accept = event => {
        if (runId !== activeRun.current) return;
        dispatch({ type: event.schema_version === 2 ? 'visual_event' : 'event', event, runId });
        if (['optimization_completed', 'optimization_failed'].includes(event.event) && adapter.loadResult) {
          Promise.resolve().then(() => adapter.loadResult(event.id_optimizacion, { resultUrl: event.data.result_url }))
            .then(result => { if (runId === activeRun.current) dispatch({ type: 'result', result, runId }); })
            .catch(error => {
              if (error.status === 401) onSessionExpired?.();
              if (runId === activeRun.current) dispatch({ type: 'result_error', message: 'No se pudo recuperar el resultado. La confirmación sigue deshabilitada.' });
            });
        }
      };
      stream.current.subscribe(accept, error => {
        if (error.status === 401) onSessionExpired?.();
        if (runId === activeRun.current) dispatch({ type: 'connection_failed', ...rejection(error) });
      }, optimizationId => {
        if (runId === activeRun.current) dispatch({ type: 'accepted', optimizationId, runId });
      });
    } catch (error) { dispatch({ type: 'connection_failed', ...rejection(error) }); }
  }
  function discard() {
    if (durableKey && !durable.discard()) return;
    activeRun.current = null; stream.current?.dispose(); lifecycle.current++; busy.current = false; dispatch({ type: 'discard' });
  }
  async function recover() {
    const version = lifecycle.current, run = activeRun.current;
    try {
      const result = await adapter.loadResult(state.optimizationId, { resultUrl: state.resultUrl });
      if (version === lifecycle.current && run === activeRun.current) dispatch({ type: 'result', result });
    } catch (error) {
      if (error.status === 401) onSessionExpired?.();
      if (version === lifecycle.current && run === activeRun.current) dispatch({ type: 'result_error', message: 'No se pudo recuperar el resultado.' });
    }
  }
  async function load(id) {
    if (busy.current || state.status === 'running') return;
    busy.current = true;
    stream.current?.dispose(); activeRun.current = null;
    const version = ++lifecycle.current;
    dispatch({ type: 'loading_result' });
    try {
      const result = await adapter.loadResult(id);
      if (version === lifecycle.current) dispatch({ type: 'result', result });
    } catch (error) {
      if (error.status === 401) onSessionExpired?.();
      if (version === lifecycle.current) dispatch({ type: 'result_error', message: error.message });
    } finally { busy.current = false; }
  }
  useEffect(() => {
    const id = state.optimizationId;
    if (durableKey || !id || !adapter.loadVisualManifest || state.status === 'running' && state.runId) return undefined;
    const controller = new AbortController();
    (async () => {
      try {
        let offset = 0, items = [], revision = 0, metadata = {};
        do {
          const page = await adapter.loadVisualManifest(id, { offset, signal: controller.signal });
          if (items.length && revision !== page.revision) throw new Error('El detalle visual cambió. Vuelve a consultar el resultado.');
          revision = page.revision; items = [...items, ...page.items];
          metadata = { preparation_completed: page.preparation_completed, evaluations: page.evaluations, processed_units: page.processed_units };
          if (items.length > 1024 || page.next_offset !== null && page.next_offset <= offset) throw new Error('Manifiesto visual inválido.');
          offset = page.next_offset;
        } while (offset !== null);
        if (!controller.signal.aborted) dispatch({ type: 'visual_manifest', id, manifest: { items, revision, ...metadata } });
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error.status === 401) onSessionExpired?.();
        dispatch({ type: 'visual_manifest', id, error: error.status === 410
          ? 'Las máscaras de esta corrida ya no están disponibles; el resultado guardado se conserva.' : error.message });
      }
    })();
    return () => controller.abort();
  }, [adapter, durableKey, state.optimizationId, state.status, state.runId, onSessionExpired]);
  return { state, prepare, run, discard, recover, load, durable: durableKey ? durable : null, confirmed: () => dispatch({ type: 'confirmed' }), select: ids => dispatch({ type: 'select', ids }) };
}
