// Reglas de la vista ilustrativa del cálculo (sin React, para poder probarlas aparte).
import { getGeometryBounds } from './visualizationGeometry';

export const PREVIEW_STAGES = ['Revisión de piezas', 'Orden de piezas', 'Giros y colocación', 'Resultado'];
export const STAGE_MS = 2600, TURN_MS = 70, MAX_TURNS = 72;

function area(geometry) {
  const bounds = getGeometryBounds(geometry);
  if (!bounds) return 0;
  if (geometry.type === 'CIRCUNFERENCIA') return Math.PI * geometry.radius_mm ** 2;
  if (geometry.type === 'RECTANGULO') return bounds.width * bounds.height;
  const points = geometry.vertices_mm;
  return Math.abs(points.reduce((sum, [x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length];
    return sum + x * ny - nx * y;
  }, 0)) / 2;
}

// Mayor área primero y luego lado mayor; los empates siguen pedido y pieza.
export function previewOrder(pieces) {
  return pieces.filter(piece => getGeometryBounds(piece.geometria))
    .map(piece => {
      const bounds = getGeometryBounds(piece.geometria);
      return { piece, area: area(piece.geometria), side: Math.max(bounds.width, bounds.height) };
    })
    .sort((a, b) => b.area - a.area || b.side - a.side
      || (a.piece.id_pedido ?? 0) - (b.piece.id_pedido ?? 0) || a.piece.id_pieza - b.piece.id_pieza)
    .map(entry => entry.piece);
}

// Ángulos que se recorren por pieza: 0, paso, 2·paso… hasta antes de 360°.
export function previewAngles(step) {
  const value = Number(step);
  const safe = Number.isFinite(value) && value > 0 && value <= 360 ? value : 5;
  const count = Math.min(MAX_TURNS, Math.max(1, Math.ceil(360 / safe)));
  return Array.from({ length: count }, (_, i) => Number((i * safe).toFixed(3))).filter(angle => angle < 360);
}

