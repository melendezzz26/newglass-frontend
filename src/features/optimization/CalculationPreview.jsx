// Vista ilustrativa del cálculo cuando el motor corre en un worker separado.
// El worker no envía los giros a la API, así que aquí no se muestran lecturas en
// vivo: se usan las piezas reales del pedido, su orden por área (la regla del
// motor) y el paso angular configurado. El giro elegido y la posición final se
// ven en el resultado guardado.
import { useEffect, useMemo, useState } from 'react';
import { getGeometryBounds } from './visualizationGeometry';
import { PREVIEW_STAGES, STAGE_MS, TURN_MS, previewAngles, previewOrder } from './calculationPreviewModel';

function Shape({ geometry }) {
  if (geometry.type === 'RECTANGULO') return <rect width={geometry.width_mm} height={geometry.height_mm} />;
  if (geometry.type === 'CIRCUNFERENCIA') return <circle r={geometry.radius_mm} />;
  return <polygon points={geometry.vertices_mm.map(point => point.join(',')).join(' ')} />;
}

function PieceFigure({ piece, angle = 0, size = 120, label }) {
  const bounds = getGeometryBounds(piece.geometria);
  const box = Math.hypot(bounds.width, bounds.height) * 1.15;
  return <svg className="calculation-preview-piece" viewBox={`${-box / 2} ${-box / 2} ${box} ${box}`}
    width={size} height={size} role="img" aria-label={label ?? `Pieza #${piece.id_pieza}`}>
    <g style={{ transform: `rotate(${angle}deg)` }}>
      <g transform={`translate(${-bounds.minX - bounds.width / 2} ${-bounds.minY - bounds.height / 2})`}>
        <Shape geometry={piece.geometria} />
      </g>
    </g>
  </svg>;
}

export function CalculationPreview({ pieces, step, method }) {
  const ordered = useMemo(() => previewOrder(pieces ?? []), [pieces]);
  const angles = useMemo(() => previewAngles(step), [step]);
  const [tick, setTick] = useState(0);
  const reduced = typeof globalThis.matchMedia === 'function'
    && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ticksPerStage = Math.ceil(STAGE_MS / TURN_MS);
  const stage = Math.min(2, Math.floor(tick / ticksPerStage));
  useEffect(() => {
    if (reduced || !ordered.length) return undefined;
    const timer = setInterval(() => setTick(value => value + 1), TURN_MS);
    return () => clearInterval(timer);
  }, [reduced, ordered.length]);
  if (!ordered.length) return null;
  const turnTick = Math.max(0, tick - 2 * ticksPerStage);
  const piece = ordered[Math.floor(turnTick / angles.length) % ordered.length];
  const angle = reduced ? 0 : angles[turnTick % angles.length];
  return <section className="calculation-preview" aria-label={`Cálculo en curso de ${method}`}>
    <ol className="calculation-preview-stages" aria-label="Etapas del cálculo">
      {PREVIEW_STAGES.map((label, index) => <li key={label} aria-current={index === stage ? 'step' : undefined}
        className={index < stage ? 'is-done' : undefined}><span>{index + 1}</span>{label}</li>)}
    </ol>
    {stage === 0 && <div className="calculation-preview-body">
      <p>Revisando {ordered.length} {ordered.length === 1 ? 'pieza' : 'piezas'} del pedido.</p>
      <div className="calculation-preview-grid">{ordered.slice(0, 12).map(p =>
        <figure key={`${p.id_pedido}:${p.id_pieza}`}><PieceFigure piece={p} size={72} /><figcaption>#{p.id_pieza}</figcaption></figure>)}</div>
    </div>}
    {stage === 1 && <div className="calculation-preview-body">
      <p>Ordenando por mayor área y lado mayor.</p>
      <ol className="calculation-preview-order">{ordered.slice(0, 12).map(p =>
        <li key={`${p.id_pedido}:${p.id_pieza}`}>Pedido #{p.id_pedido} · Pieza #{p.id_pieza}{p.cantidad > 1 ? ` · ${p.cantidad} unidades` : ''}</li>)}</ol>
    </div>}
    {stage === 2 && <div className="calculation-preview-body calculation-preview-turn">
      <PieceFigure piece={piece} angle={angle} size={180} label={`Pieza #${piece.id_pieza} girada ${angle} grados`} />
      <p>Pieza #{piece.id_pieza} · probando giro <strong>{angle}°</strong> (paso de {angles[1] ?? 360}°)</p>
    </div>}
    <small className="calculation-preview-note">Vista ilustrativa mientras el servidor calcula: usa tus piezas, su orden por
      área y el paso angular configurado. El giro elegido y la posición de cada pieza aparecen en el resultado.</small>
  </section>;
}
