import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import './feedback.css';

function initiallyOnline() {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

// Aviso persistente cuando el navegador pierde la conexión: explica por qué fallarán las
// operaciones antes de que la persona lo descubra con un error.
export function ConnectionNotice() {
  const [online, setOnline] = useState(initiallyOnline);

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  if (online) return null;
  return (
    <div className="ng-ui ng-connection-notice" role="alert">
      <WifiOff size={18} aria-hidden="true" />
      <span>Sin conexión a internet. Los cambios no se pueden guardar hasta que vuelva la conexión.</span>
    </div>
  );
}
