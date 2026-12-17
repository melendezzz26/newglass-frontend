// Only retain the public admission fields; never render arbitrary server data.
export const ADMISSIONS_CLOSED = 'OPTIMIZATION_ADMISSIONS_CLOSED';
export const WORKER_UNAVAILABLE = 'WORKER_UNAVAILABLE';
export const workerUnavailableMessage = 'No hay un servidor de cálculo activo; inténtalo en unos minutos';
export const admissionsClosedMessage = 'Las nuevas optimizaciones están temporalmente suspendidas. Puedes seguir consultando los resultados guardados.';

export function admissionDiagnostic(detail) {
  if (detail?.code === WORKER_UNAVAILABLE) {
    return { code: WORKER_UNAVAILABLE, message: workerUnavailableMessage };
  }
  const limit = detail?.limit;
  if (detail?.code !== 'OPTIMIZER_BUSY' || !['active_runs', 'active_runs_per_user'].includes(limit?.name)
      || !Number.isSafeInteger(limit.actual) || limit.actual < 0
      || !Number.isSafeInteger(limit.maximum) || limit.maximum < 0) return null;
  return { code: 'OPTIMIZER_BUSY', name: limit.name, actual: limit.actual, maximum: limit.maximum };
}
