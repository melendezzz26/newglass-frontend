import { useEffect, useState } from 'react';
import { loadDashboardSource } from './dashboardApi';
import {
  createDashboardBlocks, DashboardDataError, getDashboardActions, getDashboardSources,
  getDashboardStatus, isDashboardSourceEmpty, transformDashboardSource,
} from './dashboardModel';

const NOOP = () => {};
const matches = (snapshot, context) => snapshot && ['userId', 'permissionsKey', 'token', 'version'].every(key => snapshot[key] === context[key]);
// Same session: an automatic refresh keeps the figures on screen until the new ones arrive.
const sameSession = (snapshot, context) => snapshot && ['userId', 'permissionsKey', 'token'].every(key => snapshot[key] === context[key]);
export const DASHBOARD_REFRESH_MS = 30000;
const safeError = error => error instanceof DashboardDataError ? error.message
  : error.status === 403 ? 'No tienes permiso para consultar esta información.'
    : 'No se pudo cargar esta información. Inténtalo otra vez.';

export function useDashboard({ user, token, onSessionExpired = NOOP, refreshMs = DASHBOARD_REFRESH_MS }) {
  // background: an automatic refresh, which keeps the current figures until the new ones arrive.
  const [{ version, background }, setLoad] = useState({ version: 0, background: false });
  const [snapshot, setSnapshot] = useState(null);
  // S1-RBAC: las fuentes dependen de los permisos de la sesión, no del nombre del rol.
  const permissionsKey = (user?.permisos ?? []).join(',');
  const userId = user?.id_usuario;
  const context = { userId, permissionsKey, token, version };
  const blocks = matches(snapshot, context) || (background && sameSession(snapshot, context))
    ? snapshot.blocks : createDashboardBlocks(user);

  useEffect(() => {
    if (!token || !refreshMs) return undefined;
    const refreshInBackground = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      setLoad(current => ({ version: current.version + 1, background: true }));
    };
    const timer = setInterval(refreshInBackground, refreshMs);
    window.addEventListener('focus', refreshInBackground);
    return () => { clearInterval(timer); window.removeEventListener('focus', refreshInBackground); };
  }, [token, refreshMs]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const currentContext = { userId, permissionsKey, token, version };
    const currentUser = { permisos: permissionsKey ? permissionsKey.split(',') : [] };
    const initialBlocks = createDashboardBlocks(currentUser);
    const sources = getDashboardSources(currentUser);
    const publish = (source, block) => {
      if (!active) return;
      setSnapshot(previous => ({ ...currentContext, blocks: {
        ...(matches(previous, currentContext) || (background && sameSession(previous, currentContext))
          ? previous.blocks : initialBlocks), [source]: block,
      } }));
    };
    for (const source of sources) {
      loadDashboardSource(source, { signal: controller.signal, token })
        .then(response => {
          if (!active) return;
          const data = transformDashboardSource(source, response);
          publish(source, { status: isDashboardSourceEmpty(source, data) ? 'empty' : 'success', data, error: '' });
        })
        .catch(error => {
          if (!active || error.name === 'AbortError') return;
          if (error.status === 401) {
            active = false;
            controller.abort();
            setSnapshot({ ...currentContext, blocks: Object.fromEntries(sources.map(id => [id, {
              status: 'error', data: null, error: 'Tu sesión venció. Inicia sesión otra vez.',
            }])) });
            onSessionExpired();
            return;
          }
          publish(source, { status: 'error', data: null, error: safeError(error) });
        });
    }
    return () => { active = false; controller.abort(); };
  }, [userId, permissionsKey, token, version, background, onSessionExpired]);

  return { blocks, status: getDashboardStatus(blocks), actions: getDashboardActions(user), refresh: () => setLoad(current => ({ version: current.version + 1, background: false })) };
}
