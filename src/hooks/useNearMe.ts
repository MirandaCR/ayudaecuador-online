import { useCallback, useEffect, useRef, useState } from 'react';
import type { Coordinates } from '../lib/donation';

/** Ubicación bajo pedido. Solo se usa en el dispositivo; nunca se envía al servidor. */
export function useNearMe(onFound: () => void) {
  const [position, setPosition] = useState<Coordinates | null>(null);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');
  /** Cada búsqueda tiene su número: una respuesta tardía no pisa lo que la persona eligió después. */
  const request = useRef(0);

  useEffect(
    () => () => {
      request.current += 1;
    },
    []
  );

  const reset = useCallback(() => {
    request.current += 1;
    setLocating(false);
    setPosition(null);
    setError('');
  }, []);

  const locate = () => {
    if (!('geolocation' in navigator)) {
      setError('Este navegador no comparte la ubicación. Elige tu provincia en la lista.');
      return;
    }
    const current = (request.current += 1);
    setLocating(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (current !== request.current) return;
        setLocating(false);
        setPosition({ latitude: coords.latitude, longitude: coords.longitude });
        onFound();
      },
      () => {
        if (current !== request.current) return;
        setLocating(false);
        setError('No pudimos obtener tu ubicación. Elige tu provincia en la lista.');
      },
      { timeout: 10000, maximumAge: 300000 }
    );
  };

  return { position, locating, error, locate, reset };
}
