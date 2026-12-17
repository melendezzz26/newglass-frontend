// Autor: Fabricio Melendez Quezada. Revisor asignado: Andro Quispe.
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { canExecuteOptimization, hasPermission } from '../authentication';
import { PageCard } from '../../shared/components/PageLayout';
import { ConfirmDialog, FeedbackMessage, LoadingState } from '../../shared/components/feedback';
import { createPendingOrdersSource } from './pendingOrdersSource';
import { createServerEventsChannel } from '../../shared/serverEvents';
import { createComparisonApi, METHODS, METHOD_NAMES } from './comparisonApi';
import { createComparisonV2Api } from './comparisonApiV2';
import { CATALOG_V2 } from './comparisonV2Contract';
import { beamFallbackSummary } from './beamFallbackModel';
import { createComparisonController } from './comparisonController';
import { ownerStorageKey, progressLabel } from './distributedProgress.js';
import { resultSnapshot, visualPlacement } from './runContract';
import { GeometryPreview } from './GeometryPreview';
import { OriginalMeasuresTable } from './OriginalMeasuresTable';
import { getGeometryBounds, getRasterComparisonFrame } from './visualizationGeometry';
import { PlacementCanvas } from './PlacementCanvas';
import { RunMaskInspection } from './RunMaskInspection';
import { RunVisualization } from './RunVisualization';
import { MaterialTrace, InventoryReceipt } from './MaterialTrace';
import { CutSeparation } from './CutSeparation';
import { UnplacedSummary } from './UnplacedSummary';
import { CompactComparisonTable } from './CompactComparisonTable';
import { CalculationPreview } from './CalculationPreview';
import { areaForOperator, percentageForOperator } from './comparisonResultModel';
import './ComparisonWorkspace.css';

const PHASES = ['Máscaras', 'Orden de piezas', 'Giros y colocación', 'Resultado'];
const metricRows = [['aprovechamiento_pct', 'Aprovechamiento', '%'], ['merma_mm2', 'Merma', 'mm²'],
  ['retazo_recuperable_mm2', 'Recuperable potencial', 'mm²'], ['planchas_nuevas_usadas', 'Planchas comerciales', ''], ['tiempo_computacional_ms', 'Tiempo de cálculo', 'ms']];
const methodName = method => METHOD_NAMES[method] ?? CATALOG_V2.find(item => item.code === method)?.name ?? method;
const methodLabel = (method, profile) => {
  if (profile !== 'comparison-v2') return METHOD_NAMES[method] ?? method;
  const item = CATALOG_V2.find(entry => entry.code === method);
  return item && item.label !== item.code ? `${item.label} (${item.code})` : item?.label ?? method;
};
const executionStatus = execution => {
  const reason = execution.diagnostic?.termination_reason;
  if (reason === 'CANCELLED') return 'Cancelado';
  if (execution.diagnostic?.statistics?.runtime_not_started_global === 1) return 'No ejecutado por interrupción global';
  if (reason === 'GLOBAL_TIME_LIMIT' && execution.diagnostic?.statistics?.runtime_engine_started === 0) return 'No comenzó';
  if (execution.status === 'FALLIDA' || execution.outcome === 'FAILED') return ['GLOBAL_TIME_LIMIT', 'TIME_BUDGET_EXCEEDED', 'MEMORY_BUDGET_EXCEEDED'].includes(reason) ? 'Interrumpido por recursos' : 'Error técnico';
  if (execution.dispatch_state === 'QUEUED') return 'En espera';
  if (execution.dispatch_state === 'STARTING') return 'Iniciando';
  if (execution.dispatch_state === 'RUNNING') return 'Calculando';
  if (execution.outcome === 'PARTIAL' || execution.status === 'SIN_SOLUCION'
    || execution.complete === false && execution.dispatch_state === 'TERMINATED') return 'Parcial';
  if (execution.status === 'EN_EJECUCION') return 'En ejecución';
  return execution.complete ? 'Completo' : 'Con piezas sin colocar';
};
const terminationLabel = code => ({ COMPLETED: 'Distribución completa.', NO_FIT: 'El método no pudo ubicar todas las piezas.', MEMORY_BUDGET_EXCEEDED: 'Se alcanzó el presupuesto de memoria.',
  TIME_BUDGET_EXCEEDED: 'Se alcanzó el presupuesto de cálculo.', TIME_LIMIT: 'Este método alcanzó su tiempo máximo; se muestra lo que alcanzó a colocar.',
  EXPANSION_LIMIT: 'Beam Search alcanzó su límite de expansiones.', GEOMETRY_PROBE_LIMIT: 'Beam Search alcanzó su límite de sondeos geométricos.',
  STATE_MEMORY_LIMIT: 'Este método alcanzó su límite de memoria.', GLOBAL_TIME_LIMIT: 'Se agotó el tiempo disponible para comparar.',
  RESULT_SAVE_FAILED: 'No se pudo guardar el resultado de este motor.', WORKER_STOPPED: 'El proceso se interrumpió.',
  PROCESS_START_FAILED: 'No se pudo iniciar el proceso.', CANCELLED: 'La ejecución fue cancelada.',
  EXECUTION_FAILED: 'La ejecución falló.' })[code] ?? 'Este método no pudo completar el cálculo.';

function readOnlySource() {
  let listener;
  return { subscribe(fn) { listener = fn; return () => { listener = null; }; },
    load() { listener?.({ type: 'orders', orders: [] }); }, dispose() {}, refresh() {} };
}


function OriginalRequest({ comparison }) {
  const [query, setQuery] = useState('');
  const pieces = comparison.requested_pieces;
  const units = pieces.reduce((total, piece) => total + piece.cantidad, 0);
  const normalized = query.trim().toLocaleLowerCase('es-PE');
  const filtered = pieces.filter(piece => !normalized || [piece.id_pedido, piece.id_pieza, piece.material_nombre,
    piece.tipo_forma, piece.id_tipo_vidrio].some(value => String(value ?? '').toLocaleLowerCase('es-PE').includes(normalized)));
  return <details className="comparison-request"><summary>Piezas y medidas solicitadas <span>{pieces.length} tipos · {units} unidades</span></summary>
    <div className="comparison-request-content">
      <label>Buscar una pieza del pedido<input className="ng-control" type="search" value={query} onChange={event => setQuery(event.target.value)}
        placeholder="Pedido, pieza, forma o vidrio" /></label>
      <p>{filtered.length} de {pieces.length} tipos visibles. Todas las dimensiones originales siguen disponibles en mm.</p>
      <div className="comparison-request-scroll" role="region" aria-label="Consulta de medidas originales" tabIndex={0}>
        <OriginalMeasuresTable pieces={filtered} />
        <h3>Geometría original de cada tipo</h3>
        <div className="comparison-request-grid">{filtered.map(piece => <article key={`${piece.id_pedido}:${piece.id_pieza}`}>
          <h4>Pedido #{piece.id_pedido} · Pieza #{piece.id_pieza}</h4>
          <p>{piece.cantidad} unidades · {piece.material_nombre ?? `Vidrio #${piece.id_tipo_vidrio}`} · espesor {piece.espesor_mm} mm</p>
          <GeometryPreview geometry={piece.geometria} pieceId={piece.id_pieza} frame={getRasterComparisonFrame(piece.geometria)} />
          <p>{piece.dimensiones ? 'Medidas guardadas del pedido' : 'Medidas derivadas de la geometría guardada'}</p>
          {piece.dimensiones && <dl>{Object.entries(piece.dimensiones).map(([key, value]) => <div key={key}>
            <dt>{({ width_mm: 'Ancho', height_mm: 'Alto', radius_mm: 'Radio', vertices_mm: 'Vértices', lengths_mm: 'Longitudes', angles_deg: 'Ángulos' })[key] ?? key.replaceAll('_', ' ')}</dt>
            <dd>{Array.isArray(value) ? value.map(v => Array.isArray(v) ? `(${v.join(', ')})` : String(v)).join(' · ') : String(value)}{key.endsWith('_mm') ? ' mm' : key.endsWith('_deg') ? '°' : ''}</dd>
          </div>)}</dl>}
          <small>Solicitud original; el motor puede girar la pieza al colocarla.</small>
        </article>)}</div>
      </div>
    </div>
  </details>;
}

function TurningPiece({ piece, angle }) {
  const [shown, setShown] = useState(0);
  useEffect(() => { const frame = requestAnimationFrame(() => setShown(Number(angle))); return () => cancelAnimationFrame(frame); }, [angle]);
  const bounds = getGeometryBounds(piece.geometria);
  const size = Math.hypot(bounds.width, bounds.height) * 1.3;
  const geometry = piece.geometria;
  return <div className="comparison-turn"><svg viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`} role="img" aria-label={`Giro real de la pieza #${piece.id_pieza}: ${Number(angle)} grados`}>
    <g className="comparison-turning-shape" style={{ transform: `rotate(${shown}deg)` }}>
      <g transform={`translate(${-bounds.minX - bounds.width / 2} ${-bounds.minY - bounds.height / 2})`}>
        {geometry.type === 'RECTANGULO' ? <rect width={geometry.width_mm} height={geometry.height_mm} />
          : geometry.type === 'CIRCUNFERENCIA' ? <circle r={geometry.radius_mm} /> : <polygon points={geometry.vertices_mm.map(p => p.join(',')).join(' ')} />}
      </g>
    </g></svg><p>Pieza #{piece.id_pieza} · giro recibido <strong>{Number(angle)}°</strong></p>
    <small>Se muestran muestras de giros reales. La animación acompaña los ángulos recibidos.</small></div>;
}

function liveSnapshot(comparison, live) {
  const groups = new Map();
  comparison.requested_pieces.forEach(p => {
    const key = `${p.id_tipo_vidrio}:${Number(p.espesor_mm)}`;
    if (!groups.has(key)) groups.set(key, { id_tipo_vidrio: p.id_tipo_vidrio, espesor_mm: p.espesor_mm, units: [] });
    for (let i = 1; i <= p.cantidad; i++) groups.get(key).units.push({ ...p, unit_index: i });
  });
  return resultSnapshot({ order_ids: comparison.order_ids, total_units: comparison.executions[0].total_units,
    groups: [...groups.values()], materials_used: live?.materials ?? [], residual_regions: [] });
}

function EnginePanel({ comparison, execution, visual: supplied, live, result, api, onSessionExpired, patternAnchor, distributed, activeEngine }) {
  const visual = supplied ?? { descriptors: {}, current: null, order: [], processed: 0 };
  const [presented, setPresented] = useState(0), [inspection, setInspection] = useState(null), [paused, setPaused] = useState(null);
  const masks = Object.values(visual.descriptors).filter(m => m.kind === 'PIECE' && Number(m.rotation_deg) === 0);
  const hasMasks = masks.length > 0, hasOrder = visual.order.length > 0;
  const beamSearch = execution.method === 'M6-BS';
  const hasTurn = !!visual.lastOrientation?.mask || !beamSearch && !!live?.placements.length, hasResult = !!result;
  const available = useMemo(() => [hasMasks, hasOrder, hasTurn, hasResult], [hasMasks, hasOrder, hasTurn, hasResult]);
  const target = hasResult ? 3 : hasTurn ? 2 : hasOrder ? 1 : 0;
  useEffect(() => {
    if (presented >= target) return undefined;
    const next = [1, 2, 3].find(i => i > presented && i <= target && available[i]);
    if (next === undefined) return undefined;
    const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const timer = setTimeout(() => setPresented(next), reduced ? 0 : 550);
    return () => clearTimeout(timer);
  }, [presented, target, available]);
  // Derivar la fase visible del snapshot, sin setState dentro de un efecto.
  // Un resultado histórico persistido no depende de máscaras temporales.
  const phase = paused?.phase ?? inspection ?? (hasResult && !hasMasks && !hasOrder && !hasTurn ? 3 : presented);
  const shownVisual = paused?.visual ?? visual;
  const shownMasks = Object.values(shownVisual.descriptors).filter(m => m.kind === 'PIECE' && Number(m.rotation_deg) === 0);
  const base = shownMasks[0];
  const preparation = { ...shownVisual, descriptors: Object.fromEntries(shownMasks.map(m => [m.mask_ref, m])),
    current: base ? { ...base.piece, mask: base } : null };
  const executionId = execution.execution_id, method = execution.method;
  const adapter = useMemo(() => api.forExecution(comparison.comparison_id, { execution_id: executionId, method }), [api, comparison.comparison_id, executionId, method]);
  const current = shownVisual.lastOrientation ?? shownVisual.current;
  const piece = comparison.requested_pieces.find(p => p.id_pieza === current?.id_pieza);
  const snapshot = result ? resultSnapshot(result) : liveSnapshot(comparison, live);
  const placements = result ? result.placements.map(visualPlacement) : beamSearch ? [] : live?.placements ?? [];
  snapshot.groups = snapshot.groups.map(g => ({ ...g, name: comparison.requested_pieces.find(p => p.id_tipo_vidrio === g.materialId)?.material_nombre ?? g.name }));
  const viewSnapshot = paused?.snapshot ?? snapshot, viewPlacements = paused?.placements ?? placements;
  const currentPlacement = viewPlacements.find(p => p.id_pieza === current?.id_pieza && p.unit_index === current?.unit_index);
  const unavailableGroups = result?.groups?.filter(group => group.stock_compatible === false) ?? [];
  const placed = result?.placed_units ?? (execution.status === 'COMPLETADA' ? execution.placed_units
    : visual.current?.placed_units ?? visual.lastOrientation?.placed_units ?? live?.placements.length ?? 0);
  const processed = result ? result.placed_units + result.unplaced_units.length : visual.processed ?? 0;
  const search = visual.searchProgress;
  const fallback = beamFallbackSummary(execution.diagnostic);
  const cancelled = execution.diagnostic?.termination_reason === 'CANCELLED';
  // El worker separado no publica giros en vivo: mientras calcula se muestra la vista ilustrativa.
  const previewing = distributed && !result && !comparison.terminal && execution.status === 'EN_EJECUCION'
    && execution.outcome !== 'FAILED' && !cancelled;
  return <section className="comparison-engine" aria-label={`Ejecución ${methodName(execution.method)}`}>
    <header><div><span className="comparison-eyebrow">Motor {execution.method}</span><h2>{methodName(execution.method)}</h2></div>
      <span className={`comparison-status ${cancelled ? 'is-cancelled' : execution.status === 'FALLIDA' || execution.outcome === 'FAILED' ? 'is-failed' : ''}`}>{executionStatus(execution)}</span></header>
    {(execution.status === 'FALLIDA' || execution.outcome === 'FAILED') && <FeedbackMessage variant={cancelled ? 'info' : 'error'}>{terminationLabel(execution.diagnostic?.termination_reason ?? execution.failure_code)}</FeedbackMessage>}
    {execution.diagnostic && !cancelled && <p className="comparison-diagnostic" role="status">{terminationLabel(execution.diagnostic.termination_reason)}</p>}
    {beamSearch && search && !result && <><p role="status">Buscando una distribución. Las piezas se mostrarán cuando haya un resultado guardado.</p>
      <details><summary>Detalles de búsqueda</summary><div className="comparison-search-progress">Búsqueda provisional · nivel {search.completed_levels} · {search.expansions} expansiones · {search.geometry_probes} sondeos geométricos · frente {search.frontier_size}.<small>Estos estados no representan colocaciones finales.</small></div></details></>}
    {execution.diagnostic && <details><summary>Detalles del método</summary><code>{execution.diagnostic.origin} · {execution.diagnostic.termination_reason}</code>{fallback && <p>{fallback}</p>}</details>}
    {(!distributed || result) && execution.status !== 'FALLIDA' && execution.outcome !== 'FAILED' && <div className="comparison-progress"><p role="status">{placed} / {execution.total_units} piezas colocadas · {processed} procesadas</p>
      <progress aria-label={`Piezas colocadas por ${methodName(execution.method)}`} value={placed} max={execution.total_units} /></div>}
    {previewing ? activeEngine === execution.execution_id
      ? <CalculationPreview pieces={comparison.requested_pieces} step={comparison.configuration?.paso_angular_grados} method={methodName(execution.method)} />
      : <p role="status">{activeEngine ? 'En cola: este motor calcula cuando termine el que está en curso.' : 'Preparando el cálculo…'}</p>
    : <>
    <ol className="comparison-phases" aria-label="Fases del motor">{PHASES.map((label, index) => <li key={label}>
      <button type="button" aria-current={phase === index ? 'step' : undefined} disabled={!available[index] && index !== 0}
        onClick={() => { setInspection(index); setPaused(null); }}><span>{index + 1}</span>{label}</button>
    </li>)}</ol>
    <div className="comparison-phase-tools"><p role="status">{cancelled ? 'Ejecución cancelada · consulta de pasos registrados' : execution.status !== 'EN_EJECUCION' && phase < 3 ? 'Cálculo terminado · mostrando pasos observados' : PHASES[phase]}</p>
      {(!cancelled || paused) && <button type="button" className="ng-button" onClick={() => setPaused(value => value ? null : { phase, visual, snapshot, placements })}>{paused ? 'Reanudar vista' : 'Pausar vista'}</button>}
      {inspection !== null && <button type="button" className="ng-button" onClick={() => { setInspection(null); setPaused(null); }}>Seguir avance</button>}</div>
    {paused && <p role="status">Vista pausada; los motores y la recepción de resultados continúan.</p>}
    <div className="comparison-phase-body" data-phase={phase}>
      {phase === 0 && <><h3>Máscaras de las piezas</h3><p>Representación raster utilizada por este motor.</p>
        {cancelled && !hasMasks ? <p role="status">No se registraron máscaras de piezas antes de cancelar este motor.</p>
          : <RunMaskInspection runId={comparison.comparison_id} adapter={adapter} visual={preparation} onSessionExpired={onSessionExpired} />}</>}
      {phase === 1 && <><h3>Orden de procesamiento</h3><p>Primero mayor área y lado mayor; los empates siguen pedido, pieza y unidad. Este es el orden calculado por el motor.</p>
        <ol className="comparison-order">{shownVisual.order.map(u => <li key={`${u.id_pieza}:${u.unit_index}`}>Pedido #{u.id_pedido} · Pieza #{u.id_pieza} · unidad {u.unit_index}</li>)}</ol></>}
      {phase === 2 && <><h3>Giros y colocación</h3>{piece && current?.mask && <TurningPiece key={piece.id_pieza} piece={piece} angle={current.mask.rotation_deg} />}
        {current?.source && <p>{current.kind === 'source_selected' ? 'Material seleccionado' : 'Material evaluado'}: {current.source.material_source === 'PLANCHA' ? 'plancha' : 'retazo'} #{current.source.material_id}, unidad {current.source.stock_unit_index}.</p>}
        {currentPlacement && <p>Posición aplicada: x {currentPlacement.x_mm} mm · y {currentPlacement.y_mm} mm.</p>}
        <RunVisualization state={{ optimizationId: comparison.comparison_id, visual: { ...shownVisual, current },
          total_units: execution.total_units, placed_units: placed, placements: viewPlacements }} adapter={adapter} onSessionExpired={onSessionExpired} showControls={false} />
        {!!viewPlacements.length && <PlacementCanvas key={`${comparison.comparison_id}:${execution.execution_id}:progress`}
          snapshot={viewSnapshot} placements={viewPlacements} visualContext={{ runId: comparison.comparison_id, executionId: execution.execution_id }}
          separationMm={comparison.configuration?.separacion_mm} />}</>}
      {phase === 3 && result && <><h3>Resultado de {methodName(execution.method)}</h3><p>{result.placed_units} / {result.total_units} piezas colocadas</p>
        {!!unavailableGroups.length && <FeedbackMessage variant="warning">
          No hay planchas ni retazos compatibles para {unavailableGroups.map(group =>
            `material #${group.id_tipo_vidrio}, espesor ${group.espesor_mm} mm`).join('; ')}.
        </FeedbackMessage>}
        <Metrics execution={execution} result={result} />
        {!result.completo && <p role="status">Hay piezas sin colocar; este resultado es parcial y no puede confirmarse.</p>}
        <div id={patternAnchor} className="comparison-result-visual">
          <h4>Patrón de corte · {execution.method}</h4>
          <PlacementCanvas key={`${comparison.comparison_id}:${execution.execution_id}:result`}
            snapshot={viewSnapshot} placements={viewPlacements}
            visualContext={{ visual, runId: comparison.comparison_id, executionId: execution.execution_id, adapter }}
            separationMm={comparison.configuration?.separacion_mm} />
        </div>
        <UnplacedSummary units={result.unplaced_units} />
        <MaterialTrace result={result} requested={comparison.requested_pieces} confirmed={comparison.confirmed} /></>}
    </div></>}
  </section>;
}

const comparisonMetrics = [['coverage', 'Cobertura', ''], ['aprovechamiento_pct', 'Aprovechamiento', '%'],
  ['merma_mm2', 'Merma', 'mm²'], ['retazo_recuperable_mm2', 'Recuperable potencial', 'mm²'],
  ['planchas_nuevas_usadas', 'Planchas usadas', ''], ['remnants', 'Retazos reutilizados', ''],
  ['pieces', 'Piezas colocadas', ''], ['unplaced', 'Piezas no colocadas', ''],
  ['tiempo_computacional_ms', 'Tiempo de cálculo', 'ms'], ['completeness', 'Resultado', '']];

function metricValue(key, execution, result) {
  if (key === 'coverage') return execution.total_units ? `${(execution.placed_units / execution.total_units * 100).toFixed(1)} %` : null;
  if (key === 'pieces') return execution.outcome === 'FAILED' || execution.status === 'FALLIDA' ? null
    : `${execution.placed_units} / ${execution.total_units}`;
  if (key === 'unplaced') return result ? result.unplaced_units.length : execution.outcome === 'FAILED' ? null : '—';
  if (key === 'remnants') return result ? result.materials_used.filter(item => item.material_source === 'RETAZO').length : null;
  if (key === 'completeness') return execution.outcome === 'FAILED' ? executionStatus(execution) : execution.complete ? 'Completo'
    : execution.outcome === 'PARTIAL' ? 'Parcial' : executionStatus(execution);
  return execution.metrics?.[key] ?? null;
}


function Metrics({ execution, result }) {
  const metric = execution.metrics;
  const placed = result.placed_units;
  const requested = result.total_units;
  const sources = result.materials_used ?? [];
  const sheets = sources.filter(source => source.material_source === 'PLANCHA').length;
  const remnants = sources.filter(source => source.material_source === 'RETAZO').length;
  const values = [
    ['Piezas colocadas', `${placed} / ${requested}`],
    ['Piezas pendientes', result.unplaced_units.length],
    ['Cobertura', percentageForOperator(requested ? placed * 100 / requested : null)],
    ['Aprovechamiento', percentageForOperator(metric?.aprovechamiento_pct)],
    ['Planchas / retazos', `${sheets} / ${remnants}`],
    ['Merma', areaForOperator(metric?.merma_mm2)],
    ['Retazo recuperable', areaForOperator(metric?.retazo_recuperable_mm2)],
    ['Tiempo computacional', metric?.tiempo_computacional_ms === null || metric?.tiempo_computacional_ms === undefined
      ? '—' : `${new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 }).format(Number(metric.tiempo_computacional_ms) / 1000)} s`],
  ];
  return <section aria-label="Resumen operativo del resultado" className="comparison-result-summary">
    <h4>Resumen operativo</h4>
    <dl className="comparison-metrics">{values.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <details className="comparison-technical-results"><summary>Valores exactos del motor</summary>
      <dl>{metricRows.map(([key, label, unit]) => <div key={key}><dt>{label}</dt><dd>{metric?.[key] ?? '—'} {unit}</dd></div>)}</dl>
    </details>
  </section>;
}

export function ComparisonWorkspace({ token, user, initialRunId, initialProfile, onSessionExpired, onLegacy, comparisonAdapter, comparisonV2Adapter, source: suppliedSource, distributed = false, v2Only = false }) {
  const execute = canExecuteOptimization(user), canConfirm = hasPermission(user, 'optimization.confirm');
  const api = useMemo(() => comparisonAdapter ?? createComparisonApi({ token }), [comparisonAdapter, token]);
  const apiV2 = useMemo(() => comparisonV2Adapter ?? createComparisonV2Api({ token }), [comparisonV2Adapter, token]);
  const source = useMemo(() => suppliedSource ?? (execute ? createPendingOrdersSource({ token, events: createServerEventsChannel({ token }) }) : readOnlySource()), [suppliedSource, execute, token]);
  const storageKey = ownerStorageKey(user, 'comparison');
  const flow = useMemo(() => createComparisonController({ api, apiV2, source, storageKey, initialId: initialRunId,
    initialProfile, distributed, v2Only, onExpired: onSessionExpired, onLegacy }), [api, apiV2, source, storageKey, initialRunId, initialProfile, distributed, v2Only, onSessionExpired, onLegacy]);
  const state = useSyncExternalStore(flow.subscribe, flow.getSnapshot, flow.getSnapshot);
  useEffect(() => { flow.mount(); return () => flow.dispose(); }, [flow]);
  return <ComparisonView key={state.comparison?.comparison_id ?? 'pending'} state={state} flow={flow}
    api={api} apiV2={apiV2} execute={execute} canConfirm={canConfirm} onSessionExpired={onSessionExpired} distributed={distributed} v2Only={v2Only} />;
}

function ComparisonView({ state, flow, api, apiV2, execute, canConfirm, onSessionExpired, distributed, v2Only }) {
  const admissionProfile = v2Only ? 'comparison-v2' : state.profile;
  const [tab, setTab] = useState('FF'), [lookup, setLookup] = useState(''), [lookupKey, setLookupKey] = useState(''), [dialog, setDialog] = useState(false), [cancelDialog, setCancelDialog] = useState(false);
  const [pendingChoice, setPendingChoice] = useState(null);
  const pendingHeading = useRef(null);
  const id = useId(), current = state.comparison;
  useEffect(() => {
    if (!current && state.success) {
      pendingHeading.current?.focus({ preventScroll: true });
      pendingHeading.current?.closest('.comparison-workspace')?.scrollIntoView?.({ block: 'start' });
    }
  }, [current, state.success]);
  // React restores controlled inputs after onChange. Reflect the user's choice
  // while it is being saved; confirmation still uses the durable controller state.
  const selectedId = pendingChoice ?? current?.selected_execution_id;
  const selected = current?.executions.find(e => e.execution_id === selectedId);
  const selectedResult = state.results[selected?.execution_id]?.result;
  const choose = async executionId => {
    setPendingChoice(executionId);
    try { await flow.choose(executionId); }
    finally { setPendingChoice(null); }
  };
  const methods = current ? current.executions.map(e => e.method) : state.profile === 'comparison-v2' ? apiV2.methods : METHODS;
  const tabs = current?.profile === 'comparison-v2' ? ['comparison', ...methods] : [...methods, 'comparison'];
  const activeApi = current?.profile === 'comparison-v2' ? apiV2 : api;
  const methodCount = current?.executions.length ?? (state.profile === 'comparison-v2' ? apiV2.methods.length : METHODS.length);
  const activeTab = tabs.includes(tab) ? tab : tabs[0] ?? 'comparison';
  const locked = state.busy || current && !current.released && !current.confirmed;
  const completeCount = current?.executions.filter(e => e.complete).length ?? 0;
  const cancelledCount = current?.executions.filter(e => e.diagnostic?.termination_reason === 'CANCELLED').length ?? 0;
  const failedCount = current?.executions.filter(e => e.outcome === 'FAILED' && e.diagnostic?.termination_reason !== 'CANCELLED').length ?? 0;
  const cancellation = current?.cancellation_status ?? 'NONE';
  const distributedV2 = distributed && current?.profile === 'comparison-v2';
  const status = distributedV2 && (!current.terminal || state.progress?.state === 'TERMINAL')
    ? progressLabel(state.progress) : null;
  const currentMethod = state.progress?.state === 'RUNNING' ? state.progress.current_engine?.method : null;
  const canCancel = execute && current?.profile === 'comparison-v2' && !current.terminal && cancellation === 'NONE';
  const showRequestHint = state.pendingRequest && !!state.selected.length;
  return <PageCard className="comparison-workspace">
    <header className="comparison-heading"><div><span className="comparison-eyebrow">{methodCount} motores · una misma solicitud</span><h2>Comparar distribuciones de corte</h2>
      <p>{current?.profile === 'comparison-v2' ? 'Revisa y compara los resultados independientes de las seis heurísticas.' : 'Revisa el proceso de cada motor, compara sus métricas y elige una distribución.'}</p></div>
      {current && <div className="comparison-job">Trabajo <strong>#{current.comparison_id}</strong><small>{current.confirmed ? 'Corte confirmado' : current.released ? 'Pedidos liberados' : cancellation === 'CANCELLED' ? 'Optimización cancelada' : cancellation === 'REQUESTED' ? 'Cancelando' : status ?? (current.terminal ? distributedV2 && current.status === 'SIN_SOLUCION' ? 'Sin solución' : distributedV2 && current.status === 'FALLIDA' ? 'Error de optimización' : 'Comparación finalizada' : 'Comparación en curso')}</small>{selected && <small>Elegido: {methodName(selected.method)}</small>}</div>}</header>
    {current && <nav className="comparison-context" aria-label="Contexto y navegación de la comparación">
      <div className="comparison-context__info"><strong>Trabajo #{current.comparison_id}</strong>
        <span>Pedidos: {current.order_ids.map(orderId => `#${orderId}`).join(', ')}</span>
        <span>{current.confirmed ? 'Confirmado · solo consulta' : current.released ? 'Pedidos liberados' : cancellation === 'CANCELLED' ? 'Cancelación confirmada · solo consulta' : cancellation === 'REQUESTED' ? 'Cancelando optimización' : status ?? (current.terminal ? 'Resultados guardados' : 'Comparación en curso')}</span>
        <span>Vista: {activeTab === 'comparison' ? 'Comparación' : activeTab}</span>
        {/* Observación docente: con notificaciones del servidor no hace falta actualizar a mano.
            El botón solo aparece si el canal en tiempo real no está disponible. */}
        {!state.realtime && <button type="button" className="ng-button" disabled={state.busy} onClick={flow.refresh}>Actualizar resultado</button>}
        {canCancel && <button type="button" className="ng-button ng-button--danger"
          disabled={state.busy} onClick={() => setCancelDialog(true)}>Cancelar optimización</button>}
        {activeTab !== 'comparison' && state.results[current.executions.find(execution => execution.method === activeTab)?.execution_id]?.result &&
          <button type="button" className="ng-button" onClick={() => document.getElementById(`${id}-pattern-${activeTab}`)?.scrollIntoView?.({ block: 'start' })}>Ir al patrón</button>}
      </div>
      <div className={`comparison-tabs ${current.profile === 'comparison-v2' ? 'comparison-tabs--six' : ''}`} role="tablist" aria-label="Motores y comparación">{tabs.map((key, index) => <button key={key} type="button" role="tab"
        id={`${id}-tab-${key}`} aria-selected={activeTab === key} aria-controls={`${id}-panel-${key}`} tabIndex={activeTab === key ? 0 : -1}
        onClick={() => setTab(key)} onKeyDown={e => {
          const next = e.key === 'ArrowRight' ? (index + 1) % tabs.length : e.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
          if (next !== null) { e.preventDefault(); setTab(tabs[next]); document.getElementById(`${id}-tab-${tabs[next]}`)?.focus(); }
        }}>{key === 'comparison' ? 'Comparación' : methodLabel(key, current.profile)}{key !== 'comparison' && <small>{key === currentMethod ? 'Motor actual · Ejecutando' : executionStatus(current.executions.find(e => e.method === key))}</small>}</button>)}</div>
    </nav>}
    {state.error && <FeedbackMessage variant="error">{state.error}</FeedbackMessage>}
    {import.meta.env.MODE === 'staging' && state.error && state.admissionDiagnostic && <section aria-label="Diagnóstico técnico de admisión">
      <h3>Diagnóstico técnico</h3>
      <p>Código: {state.admissionDiagnostic.code}</p>
      {state.admissionDiagnostic.code === 'WORKER_UNAVAILABLE'
        ? <p>{state.admissionDiagnostic.message}</p>
        : <>
          <p>Límite: {state.admissionDiagnostic.name}</p>
          <p>Activos: {state.admissionDiagnostic.actual}</p>
          <p>Máximo: {state.admissionDiagnostic.maximum}</p>
        </>}
    </section>}
    {state.visualUnavailable && <p role="status">El detalle visual temporal no está disponible. Los resultados guardados se conservan.</p>}
    {state.success && <FeedbackMessage variant="success">{state.success}</FeedbackMessage>}
    {cancellation === 'REQUESTED' && <FeedbackMessage variant="info">Cancelando optimización. El backend está deteniendo los motores; los pedidos siguen reservados hasta acreditar el cierre.</FeedbackMessage>}
    {cancellation === 'CANCELLED' && <FeedbackMessage variant="success" title="Cancelación confirmada">Cancelación confirmada. Se verificó el cierre de procesos, los pedidos volvieron a pendientes y el inventario no fue descontado. Los resultados ya calculados siguen disponibles para consulta.</FeedbackMessage>}
    {cancellation === 'COMPLETED_BEFORE_CANCEL' && <FeedbackMessage variant="info">La optimización terminó antes de poder interrumpirse. Los resultados se conservan y no se registra como cancelada.</FeedbackMessage>}
    <div className="comparison-toolbar">
      <label>Métodos<select className="ng-control" value={admissionProfile} disabled={v2Only || state.pendingRequest || !!current && !current.released && !current.confirmed}
        onChange={e => flow.setProfile(e.target.value)}>{!v2Only && <option value="comparison-v1">Tres métodos (histórico)</option>}<option value="comparison-v2">Seis métodos</option></select></label>
      <button className="ng-button" disabled={state.busy} onClick={() => flow.history()}>Ver comparaciones anteriores</button>
      {!current && !state.realtime && <button className="ng-button" disabled={state.busy} onClick={flow.refresh}>Actualizar resultado</button>}
      {state.realtime && <span className="comparison-realtime" role="status"><span aria-hidden="true">●</span> Actualización en tiempo real</span>}
    </div>
    {showRequestHint && <p role="status">La solicitud se conserva para reintentar o actualizar sin crear otra comparación.</p>}
    {state.historyOpen && <section className="comparison-history" aria-label="Comparaciones anteriores">
      <h3>Comparaciones anteriores</h3>
      {!state.savedComparisons.length && <p>No hay comparaciones guardadas.</p>}
      <ul>{state.savedComparisons.map(item => <li key={item.comparison_id}>
        <span>{item.order_ids.length ? `Pedidos ${item.order_ids.map(id => `#${id}`).join(', ')}` : 'Sin pedidos vinculados'} · {new Intl.DateTimeFormat('es-PE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Lima' }).format(new Date(item.started_at))}
          {' '}· {item.confirmed ? 'Corte confirmado' : item.released ? 'Pedidos liberados' : item.status === 'EN_EJECUCION' ? 'En ejecución' : 'Finalizada: revisa la cobertura'}</span>
        <button className="ng-button" disabled={state.busy || state.pendingRequest} onClick={() => flow.load(item.comparison_id, { profile: item.profile })}>Ver comparación #{item.comparison_id}</button>
      </li>)}</ul>
      {state.historyNext && <button className="ng-button" disabled={state.busy} onClick={() => flow.history(state.historyNext)}>Ver más comparaciones</button>}
    </section>}
    <details className="comparison-technical"><summary>Consulta avanzada</summary>
      <form onSubmit={e => { e.preventDefault(); if (!state.pendingRequest && Number(lookup) > 0) flow.load(Number(lookup), { profile: state.profile }); }}>
      <label>Consultar trabajo guardado<input className="ng-control" type="number" min="1" value={lookup} onChange={e => setLookup(e.target.value)} /></label>
      <button className="ng-button" disabled={state.busy || state.pendingRequest || !Number.isSafeInteger(Number(lookup)) || Number(lookup) <= 0}>Consultar</button></form>
      <form onSubmit={e => { e.preventDefault(); if (!state.pendingRequest) flow.loadByKey(lookupKey, state.profile); }}><label>Recuperar por clave idempotente<input className="ng-control" value={lookupKey} onChange={e => setLookupKey(e.target.value)} /></label>
        <button className="ng-button" disabled={state.busy || state.pendingRequest || !lookupKey.trim()}>Recuperar</button></form>
    </details>
    {state.loading && <LoadingState>Consultando pedidos y trabajo guardado…</LoadingState>}
    {execute && (!current || current.released || current.confirmed) && <section className="comparison-pending" aria-label="Seleccionar pedidos">
      <h3 ref={pendingHeading} tabIndex={-1}>Pedidos pendientes</h3><p>Las existencias se descuentan al confirmar la distribución que elijas.</p>
      {!state.orders.length && <p>No hay pedidos pendientes.</p>}
      <div className="comparison-pending-list">{state.orders.map(order => <label key={order.id_pedido}>
        <input type="checkbox" disabled={!!locked || distributed && state.pendingRequest} checked={state.selected.includes(order.id_pedido)} onChange={e => flow.select(e.target.checked
          ? [...state.selected, order.id_pedido] : state.selected.filter(i => i !== order.id_pedido))} />
        <span><strong>Pedido #{order.id_pedido}</strong><small>{order.cliente}</small></span></label>)}</div>
      <button className="ng-button ng-button--primary" disabled={!!locked || !state.selected.length} onClick={() => flow.start(admissionProfile)}>
        Comparar con {admissionProfile === 'comparison-v2' ? 'los seis motores' : 'los tres motores'}</button>
    </section>}
    {current && <>
      <OriginalRequest comparison={current} />
      <p role="status">
        {status === 'En espera' && <span>El trabajo está guardado. Comenzará cuando haya una plaza de cálculo disponible. </span>}
        {status === 'Recuperación bloqueada' && <span>El servidor aún debe verificar el cierre. Los pedidos siguen reservados. </span>}
        {completeCount} de {current.executions.length} métodos completaron todas las piezas.
        {' '}{current.executions.filter(e => e.outcome === 'PARTIAL').length} parciales · {failedCount} interrumpidos o con error{cancelledCount ? ` · ${cancelledCount} cancelados por solicitud` : ''}.
        {current.terminal && cancellation !== 'CANCELLED' && completeCount !== current.executions.length ? ' Comparación parcialmente completada.' : ''}</p>
      {current.confirmed && <InventoryReceipt confirmation={current.confirmation} />}
      <CutSeparation configuration={current.configuration} />
      <details className="comparison-configuration"><summary>Configuración y unidades aplicadas</summary><p>Resolución {current.configuration.resolucion_raster_mm} mm/celda · margen {current.configuration.margen_mm} mm · separación {current.configuration.separacion_mm} mm · paso angular {current.configuration.paso_angular_grados}°.</p></details>
      {state.partial && <FeedbackMessage variant="info">Se recuperó el estado actual. Parte del avance anterior ya no estaba retenido; los resultados guardados se conservan.</FeedbackMessage>}
      {state.connection === 'reconnecting' && !current.terminal && <p role="status">{cancellation === 'REQUESTED' ? 'Recuperando la confirmación de parada segura.' : 'Recuperando el avance; los motores continúan ejecutándose.'}</p>}

      {current.executions.map(execution => <div className="comparison-panel" key={execution.execution_id} role="tabpanel" id={`${id}-panel-${execution.method}`}
        aria-label={methodName(execution.method)} aria-labelledby={`${id}-tab-${execution.method}`} hidden={activeTab !== execution.method}>
        <EnginePanel comparison={current} execution={execution} visual={state.visuals[execution.execution_id]} live={state.live[execution.execution_id]}
          result={state.results[execution.execution_id]?.result} api={activeApi} onSessionExpired={onSessionExpired}
          patternAnchor={`${id}-pattern-${execution.method}`} distributed={distributedV2}
          activeEngine={state.progress?.current_engine?.execution_id} />
      </div>)}
      <section className="comparison-panel comparison-results" role="tabpanel" id={`${id}-panel-comparison`} aria-labelledby={`${id}-tab-comparison`} hidden={activeTab !== 'comparison'}>
        <h2>Comparación de resultados</h2><p>Los {current.executions.length} motores usaron la misma solicitud, configuración e inventario inicial.{current.profile === 'comparison-v2' ? ' Las métricas no se ordenan ni recomiendan un motor.' : ' La elección es tuya.'}</p>
        {current.incomplete && <FeedbackMessage variant="warning">La comparación está incompleta; consulta el estado y diagnóstico de cada motor. Los resultados disponibles se conservan.</FeedbackMessage>}
        {current.profile === 'comparison-v2' ? <CompactComparisonTable comparison={current} results={state.results}
          execute={execute} busy={state.busy} pendingChoice={pendingChoice} selectedId={selectedId} id={id}
          onChoose={choose} onInspect={method => {
            setTab(method);
            requestAnimationFrame(() => document.getElementById(`${id}-pattern-${method}`)?.scrollIntoView?.({ block: 'start' }));
          }} /> : <>        <p className="comparison-table-hint">Desliza horizontalmente para consultar todas las métricas.</p>
        <div className="comparison-table-scroll" role="region" aria-label="Tabla comparativa con desplazamiento horizontal" tabIndex={0}><table><caption>{current.profile === 'comparison-v2' ? `Métricas de ${current.executions.length} motores` : 'Métricas de los tres motores'}</caption><thead><tr><th>Motor</th><th>Estado / diagnóstico</th>
          {(current.profile === 'comparison-v2' ? comparisonMetrics : [['pieces', 'Piezas', ''], ...metricRows]).map(([, label, unit]) => <th key={label}>{label}{unit && <small>{unit}</small>}</th>)}
          <th>Elegir</th></tr></thead>
          <tbody>{current.executions.map(execution => {
            const result = state.results[execution.execution_id]?.result;
            const rows = current.profile === 'comparison-v2' ? comparisonMetrics : [['pieces', 'Piezas', ''], ...metricRows];
            return <tr key={execution.execution_id} className={selectedId === execution.execution_id ? 'is-selected' : ''}>
              <th scope="row">{methodName(execution.method)}<small>{execution.method}</small></th>
              <td data-label="Estado">{executionStatus(execution)}{execution.diagnostic && <small>{terminationLabel(execution.diagnostic.termination_reason)}</small>}</td>
              {rows.map(([key, label]) => <td key={key} data-label={label}>{key === 'pieces' ? (execution.status === 'FALLIDA' || execution.outcome === 'FAILED' ? '—' : `${execution.placed_units} / ${execution.total_units}`)
                : current.profile === 'comparison-v2' ? metricValue(key, execution, result) ?? '—' : execution.metrics?.[key] ?? '—'}</td>)}
              <td data-label="Selección"><label><input type="radio" name={`${id}-engine`} aria-label={`Elegir ${methodName(execution.method)}`}
                checked={selectedId === execution.execution_id} disabled={!execute || state.busy && pendingChoice !== execution.execution_id || !current.selection_allowed || !execution.eligible}
                onChange={() => choose(execution.execution_id)} />{selectedId === execution.execution_id ? 'Elegido' : 'Elegir'}</label></td>
            </tr>;
          })}</tbody></table></div></>}
        <>
          {!current.terminal && <p role="status">La elección se habilita tras el cierre seguro de los {current.executions.length} motores y la persistencia de sus resultados.</p>}
          <div className="comparison-choice"><div><strong>{selected ? `${methodName(selected.method)} seleccionado` : current.released ? 'Trabajo liberado: solo consulta' : current.confirmed ? 'Corte confirmado' : !current.terminal ? 'Comparación en curso' : !current.executions.some(e => e.eligible) ? 'Ninguna solución completa elegible' : 'Todavía no has elegido un motor'}</strong>
            <p>{current.confirmed ? 'El inventario y los pedidos reflejan únicamente la distribución elegida.' : 'Elegir un motor conserva el inventario. Confirma cuando hayas revisado su distribución.'}</p></div>
            {canConfirm && <button className="ng-button ng-button--primary" disabled={state.busy || !current.confirmable || !selectedResult} onClick={() => setDialog(true)}>{state.busy ? 'Procesando…' : 'Confirmar distribución elegida'}</button>}
          </div></>
      </section>
      <footer className="comparison-footer">
        {execute && current.terminal && !current.confirmed && !current.released && cancellation !== 'CANCELLED' && <button className="ng-button" disabled={state.busy} onClick={flow.release}>Liberar pedidos sin confirmar</button>}
        {(current.confirmed || current.released || cancellation === 'CANCELLED') && <button className="ng-button" onClick={flow.reset}>Preparar otro trabajo</button>}
        <p>{current.confirmed ? 'Confirmado' : current.released ? 'Liberado' : cancellation === 'CANCELLED' ? 'Cancelado con cierre seguro' : cancellation === 'REQUESTED' ? 'Solicitando cancelación' : status ?? (current.terminal ? 'Resultados guardados' : 'Cálculo en curso')} · Trabajo #{current.comparison_id}</p>
      </footer>
    </>}
    <ConfirmDialog open={cancelDialog && canCancel && !state.busy}
      title="Cancelar optimización" confirmLabel="Solicitar cancelación"
      onCancel={() => setCancelDialog(false)}
      onConfirm={() => { setCancelDialog(false); flow.cancel(); }}>
      <p>¿Cancelar el trabajo #{current?.comparison_id} con {current?.order_ids.length} pedido(s)?</p>
      <p>Se detendrán los motores pendientes y se conservarán las distribuciones ya guardadas. Los pedidos solo volverán a pendientes cuando el servidor confirme que ningún proceso sigue ejecutándose. No se descontará inventario.</p>
    </ConfirmDialog>
    <ConfirmDialog open={dialog && canConfirm && current?.confirmable && !!selectedResult && !state.busy} title={`Confirmar ${selected ? methodName(selected.method) : 'distribución'}`} confirmLabel="Confirmar corte"
      onCancel={() => setDialog(false)} onConfirm={() => { setDialog(false); flow.confirm(); }}>
      <p>Se descontarán únicamente las planchas y retazos de {selected ? methodName(selected.method) : 'la distribución elegida'} y se confirmarán sus pedidos.</p>
      <div className="comparison-confirmation-materials" role="region" aria-label="Revisar materiales de la distribución" tabIndex={0}>
        <MaterialTrace result={selectedResult} compact confirmed={current?.confirmed} />
      </div>
    </ConfirmDialog>
  </PageCard>;
}
