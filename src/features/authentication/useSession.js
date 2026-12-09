import { useCallback, useEffect, useState } from 'react';
import { clearSession, readSession, refreshSession, signIn as requestSignIn } from './authApi';
import { isTransientError } from '../../shared/httpErrors';

// Estado de la sesión para la aplicación: quién está conectado y cómo entrar o salir.
export function useSession() {
  const [session, setSession] = useState(null);
  // Si hay una sesión guardada, primero se confirma con el backend.
  const [isChecking, setIsChecking] = useState(() => Boolean(readSession()));
  const [notice, setNotice] = useState('');
  // Fallo temporal al comprobar la sesión (sin conexión o backend caído): la sesión guardada
  // se conserva y la pantalla ofrece reintentar en lugar de mandar al inicio de sesión.
  const [checkError, setCheckError] = useState('');
  const [checkAttempt, setCheckAttempt] = useState(0);

  useEffect(() => {
    if (!readSession()) return undefined;
    let active = true;
    refreshSession()
      .then((current) => { if (active) { setSession(current); setCheckError(''); } })
      .catch((error) => {
        if (!active) return;
        if (isTransientError(error)) setCheckError(error.message);
        else { setCheckError(''); setNotice(error.message); }
      })
      .finally(() => { if (active) setIsChecking(false); });
    return () => { active = false; };
  }, [checkAttempt]);

  const retryCheck = useCallback(() => {
    setIsChecking(true);
    setCheckError('');
    setCheckAttempt((attempt) => attempt + 1);
  }, []);

  const signIn = useCallback(async (username, password) => {
    setNotice('');
    setSession(await requestSignIn(username, password));
  }, []);

  const signOut = useCallback((message) => {
  clearSession();
  setCheckError('');
  setSession(null);
  setNotice(
    typeof message === 'string'
      ? message
      : 'Sesión cerrada.'
  );
  }, []);

  // S1-RBAC: vuelve a pedir /me para actualizar los permisos de la sesión
  // (por ejemplo, tras cambiar los permisos del propio rol).
  const refresh = useCallback(async () => {
    try {
      setSession(await refreshSession());
    } catch (error) {
      if (error.status === 401) {
        setSession(null);
        setNotice(error.message);
      }
    }
  }, []);

  return { session, isChecking, checkError, notice, signIn, signOut, refresh, retryCheck };
}
