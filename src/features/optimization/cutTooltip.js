import { getGeometryBounds } from './visualizationGeometry';

// Texto al pasar el mouse por una pieza en 2D y 3D: medidas y separación de corte configurada.
export function pieceDimensions(placement, snapshot) {
  const unit = snapshot.groups.flatMap(group => group.units ?? []).find(unit => unit.id_pedido === placement.id_pedido && unit.id_pieza === placement.id_pieza && unit.unit_index === placement.unit_index);
  const orderPiece = snapshot.orders?.find(order => order.id_pedido === placement.id_pedido)?.piezas?.find(piece => piece.id_pieza === placement.id_pieza);
  const geometry = unit?.geometria || orderPiece?.geometria || placement.geometria;
  const bounds = getGeometryBounds(geometry);
  if (!bounds) return '';
  const format = value => new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 }).format(value);
  return geometry.type === 'CIRCUNFERENCIA' ? `Diámetro ${format(bounds.width)} mm`
    : `${geometry.type === 'POLIGONO_CONVEXO' ? 'Ancho × alto: ' : ''}${format(bounds.width)} × ${format(bounds.height)} mm`;
}

export function cutTooltip(placement, snapshot, separationMm) {
  const dims = pieceDimensions(placement, snapshot);
  const separation = separationMm === undefined || separationMm === null ? '' : ` · Separación de corte: ${separationMm} mm`;
  return `Pedido #${placement.id_pedido} · Pieza #${placement.id_pieza} · unidad ${placement.unit_index}${dims ? ` · ${dims}` : ''}${separation}`;
}
