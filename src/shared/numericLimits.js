// Límites técnicos de la base de datos (decisión del proyecto: no hay reglas de taller adicionales).
// planchas.ancho_mm y alto_mm son NUMERIC(10, 2); piezas.area_mm2 y retazos.area_mm2 son
// NUMERIC(18, 2); las cantidades son INTEGER. Un valor fuera de estos rangos no se puede guardar
// y el backend respondería con un error interno, así que se avisa antes de enviar.
export const MAX_DIMENSION_MM = 99999999.99;
export const MAX_DECIMALS_MM = 2;
export const MAX_DB_INTEGER = 2147483647;

const formatter = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 });
export const MAX_DIMENSION_LABEL = formatter.format(MAX_DIMENSION_MM);

function decimalPlaces(text) {
  const normalized = String(text).trim().toLowerCase();
  if (normalized.includes('e')) {
    const [mantissa, exponent] = normalized.split('e');
    const fraction = (mantissa.split('.')[1] ?? '').length;
    return Math.max(0, fraction - Number(exponent));
  }
  return (normalized.split('.')[1] ?? '').length;
}

/**
 * Error de una medida en milímetros, o null si es válida.
 * label: nombre del campo con artículo («el ancho», «el radio»).
 */
export function dimensionError(value, label = 'la medida') {
  const text = String(value ?? '').trim();
  if (!text) return `Completa ${label}.`;
  const number = Number(text);
  if (!Number.isFinite(number) || number <= 0) return 'Ingresa un número mayor que cero.';
  if (number > MAX_DIMENSION_MM) return `El valor no puede superar ${MAX_DIMENSION_LABEL} mm.`;
  if (decimalPlaces(text) > MAX_DECIMALS_MM) return `Usa como máximo ${MAX_DECIMALS_MM} decimales.`;
  return null;
}

// Cantidad entera dentro del rango de INTEGER; min 0 o 1 según la operación.
export function integerQuantityError(value, { min = 1, max = MAX_DB_INTEGER } = {}) {
  const text = String(value ?? '').trim();
  if (!text) return 'Completa la cantidad.';
  const number = Number(text);
  if (!Number.isInteger(number) || number < min) {
    return min === 0 ? 'Ingresa una cantidad entera mayor o igual que cero.' : 'Ingresa una cantidad entera mayor que cero.';
  }
  if (number > max) return `La cantidad no puede superar ${new Intl.NumberFormat('es-PE').format(max)}.`;
  return null;
}
