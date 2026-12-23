import { useCallback, useEffect, useRef, useState } from 'react';
import { isLiveSnapshot } from '../lib/live';
import { withoutExpired } from '../lib/liveAlerts';
import { savedCopyDate } from '../lib/situation';
import type { LiveSnapshot } from '../types/live';

const REFRESH_MS = 5 * 60 * 1000;

interface LiveState {
  status: 'loading' | 'ready' | 'error';
  snapshot: LiveSnapshot | null;
  /** Fecha de la copia del teléfono cuando no hay conexión con el servidor. */
  savedAt: string | null;
}

/** Clima, mar, ríos y sismos. Un fallo nunca borra lo que ya estaba en pantalla. */
export function useLive() {
  const [state, setState] = useState<LiveState>({ status: 'loading', snapshot: null, savedAt: null });
  const controllerRef = useRef<AbortController | null>(null);

  const reload = useCallback(async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    try {
      const res = await fetch('/api/v1/live', { signal: controller.signal });
      const payload: unknown = res.ok ? await res.json() : null;
      if (!isLiveSnapshot(payload)) throw new Error(`HTTP ${res.status}`);
      if (!controller.signal.aborted) {
        const savedAt = savedCopyDate(res.headers.get('date'));
        const alerts = withoutExpired(payload.alerts, Date.now(), savedAt !== null || payload.alerts.status === 'saved');
        setState({ status: 'ready', snapshot: { ...payload, alerts }, savedAt });
      }
    } catch {
      if (!controller.signal.aborted) setState((prev) => ({ ...prev, status: 'error' }));
    }
  }, []);

  useEffect(() => {
    void reload();
    const onOnline = () => void reload();
    window.addEventListener('online', onOnline);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void reload();
    }, REFRESH_MS);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', onOnline);
      controllerRef.current?.abort();
    };
  }, [reload]);

  return { ...state, reload };
}
