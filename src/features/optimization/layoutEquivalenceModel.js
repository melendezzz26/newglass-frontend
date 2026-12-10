// Diferenciación de motores (2026-12). El backend publica en diagnostic.statistics
// una huella de la disposición (layout_signature) y contadores de decisiones.
// Con ellos la tabla dice cuándo dos motores dieron exactamente el mismo corte,
// en lugar de mostrarlos como resultados distintos.

const signatureOf = execution => {
  const value = execution?.diagnostic?.statistics?.layout_signature;
  return Number.isInteger(value) && execution?.metrics ? value : null;
};

/** method -> lista de otros motores con la misma disposición (orden del catálogo). */
export function layoutEquivalences(executions = []) {
  const groups = new Map();
  for (const execution of executions) {
    const signature = signatureOf(execution);
    if (signature === null) continue;
    groups.set(signature, [...(groups.get(signature) ?? []), execution.method]);
  }
  const result = {};
  for (const execution of executions) {
    const signature = signatureOf(execution);
    result[execution.method] = signature === null ? []
      : groups.get(signature).filter(method => method !== execution.method);
  }
  return result;
}

/** Cantidad de disposiciones distintas entre los motores con resultado. */
export function distinctLayouts(executions = []) {
  return new Set(executions.map(signatureOf).filter(value => value !== null)).size;
}

export function rotatedUnits(execution) {
  const value = execution?.diagnostic?.statistics?.layout_rotated_units;
  return Number.isInteger(value) ? value : null;
}

export function secondsForOperator(ms) {
  if (ms === null || ms === undefined) return '—';
  return `${new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 }).format(ms / 1000)} s`;
}
