// Aviso no bloqueante: una pieza que no cabe en ninguna plancha con stock de su vidrio y espesor
// quedará sin colocar en la optimización. No es una regla de negocio: el pedido se puede guardar.

function finitePositive(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

// Rectángulo que envuelve la pieza (ancho × alto) en mm, o null si aún no tiene medidas válidas.
export function pieceBounds(piece) {
  const dims = piece?.dimensiones ?? {};
  if (piece?.tipo_forma === 'RECTANGULO') {
    const width = finitePositive(dims.width_mm);
    const height = finitePositive(dims.height_mm);
    return width && height ? { width, height, exact: true } : null;
  }
  if (piece?.tipo_forma === 'CIRCUNFERENCIA') {
    const radius = finitePositive(dims.radius_mm);
    return radius ? { width: radius * 2, height: radius * 2, exact: true } : null;
  }
  const vertices = Array.isArray(dims.vertices) ? dims.vertices : [];
  if (vertices.length < 3) return null;
  const xs = vertices.map((vertex) => Number(vertex?.[0]));
  const ys = vertices.map((vertex) => Number(vertex?.[1]));
  if (![...xs, ...ys].every(Number.isFinite)) return null;
  const width = Math.max(...xs) - Math.min(...xs);
  const height = Math.max(...ys) - Math.min(...ys);
  // Un polígono girado en otro ángulo podría caber aunque su caja no quepa: el aviso lo matiza.
  return width > 0 && height > 0 ? { width, height, exact: false } : null;
}

// Planchas activas con stock del mismo tipo de vidrio y espesor.
export function matchingSheets(sheets, tipoVidrioId, espesor) {
  if (!Array.isArray(sheets)) return [];
  return sheets.filter((sheet) => sheet?.estado !== false
    && Number(sheet?.cantidad) > 0
    && Number(sheet?.id_tipo_vidrio) === Number(tipoVidrioId)
    && Number(sheet?.espesor_mm) === Number(espesor));
}

/**
 * Devuelve el aviso para una pieza, o null.
 * sheets null significa que no se pudo consultar el inventario: no se avisa nada.
 */
export function sheetFitWarning(piece, sheets, tipoVidrioId, espesor) {
  if (!Array.isArray(sheets) || !tipoVidrioId || !espesor) return null;
  const bounds = pieceBounds(piece);
  if (!bounds) return null;
  const candidates = matchingSheets(sheets, tipoVidrioId, espesor);
  if (candidates.length === 0) return null; // El aviso de grupo ya informa que no hay stock.
  const fits = candidates.some((sheet) => {
    const width = Number(sheet.ancho_mm);
    const height = Number(sheet.alto_mm);
    return (bounds.width <= width && bounds.height <= height) || (bounds.height <= width && bounds.width <= height);
  });
  if (fits) return null;
  const largest = candidates.reduce((best, sheet) => (
    Number(sheet.ancho_mm) * Number(sheet.alto_mm) > Number(best.ancho_mm) * Number(best.alto_mm) ? sheet : best));
  const size = `${Number(largest.ancho_mm)} × ${Number(largest.alto_mm)} mm`;
  return bounds.exact
    ? `Esta pieza es más grande que todas las planchas con stock de este vidrio y espesor (la mayor mide ${size}). Puedes guardarla, pero la optimización la dejará sin colocar.`
    : `Esta figura podría no caber en las planchas con stock de este vidrio y espesor (la mayor mide ${size}). Puedes guardarla; la optimización lo confirmará.`;
}

export function groupStockWarning(sheets, tipoVidrioId, espesor) {
  if (!Array.isArray(sheets) || !tipoVidrioId || !espesor) return null;
  return matchingSheets(sheets, tipoVidrioId, espesor).length === 0
    ? 'No hay planchas con stock para este vidrio y espesor. Puedes registrar el pedido, pero no se podrá optimizar hasta que haya stock.'
    : null;
}
