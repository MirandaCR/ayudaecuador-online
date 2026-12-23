import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { curatorAuthHeaders } from '../../lib/curatorSession';
import { TRACK_STATUS } from '../../lib/donation';
import { DONATION_STATUS_LABELS, type DonationLot, type DonationTrackingStatus } from '../../types/sitedeck';
import ListSkeleton from '../shell/ListSkeleton';

const NEXT: Record<DonationTrackingStatus, { status: DonationTrackingStatus; label: string } | null> = {
  comprometido: { status: 'almacenado', label: 'Marcar en bodega' },
  almacenado: { status: 'en_transito', label: 'Marcar en camino' },
  en_transito: { status: 'recibido_en_destino', label: 'Marcar recibida' },
  recibido_en_destino: { status: 'entregado', label: 'Marcar entregada' },
  entregado: { status: 'verificado', label: 'Confirmar recepción' },
  verificado: null,
};

/** Lista completa para quien tiene credencial: buscar, filtrar y avanzar el estado de cada entrega. */
export default function TeamLots() {
  const [lots, setLots] = useState<DonationLot[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const params = new URLSearchParams();
        if (filter) params.set('status', filter);
        if (query.trim()) params.set('q', query.trim());
        const res = await fetch(`/api/v1/donations?${params}`, { signal });
        const body = (await res.json()) as { donations?: DonationLot[] };
        if (!res.ok || !Array.isArray(body.donations)) throw new Error(`HTTP ${res.status}`);
        if (signal?.aborted) return;
        setLots(body.donations);
        setStatus('ready');
      } catch {
        if (!signal?.aborted) setStatus('error');
      }
    },
    [filter, query]
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => void load(controller.signal), 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [load]);

  const advance = async (lot: DonationLot, next: DonationTrackingStatus) => {
    setBusy(lot.folio);
    setError('');
    try {
      const res = await fetch(`/api/v1/donations/${encodeURIComponent(lot.folio)}/status`, {
        method: 'PATCH',
        headers: curatorAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ status: next }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(body?.error);
      await load();
    } catch (cause) {
      setError((cause instanceof Error && cause.message) || 'No se pudo actualizar la entrega.');
    } finally {
      setBusy('');
    }
  };

  return (
    <section aria-labelledby="registro-title" className="space-y-5">
      <h2 id="registro-title" className="text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
        Entregas registradas
      </h2>
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Buscar por folio, donante, punto o provincia"
          placeholder="Folio, donante, punto o provincia"
          className="nb-input h-12 w-full px-3.5 text-base sm:max-w-md"
        />
        <select
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          aria-label="Filtrar por estado"
          className="nb-input h-12 cursor-pointer px-3.5 text-base"
        >
          <option value="">Todos los estados</option>
          {Object.entries(DONATION_STATUS_LABELS).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </div>
      {(error || status === 'error') && (
        <p role="alert" className="text-sm font-medium text-[var(--alert-red)]">
          {error || 'No se pudo cargar la lista. Intenta de nuevo en un momento.'}
        </p>
      )}
      {status === 'loading' ? (
        <ListSkeleton label="Cargando entregas" />
      ) : lots.length === 0 ? (
        status === 'ready' && <p className="py-4 text-base text-[var(--ink-secondary)]">No hay entregas con esos filtros.</p>
      ) : (
        <ul>
          {lots.map((lot) => {
            const next = NEXT[lot.status];
            return (
              <li
                key={lot.folio}
                className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-[var(--border-hairline)] py-4"
              >
                <div className="min-w-0 flex-1 basis-72">
                  <p className="text-base font-semibold text-[var(--ink-primary)]">
                    <span className="tabular-nums">{lot.folio}</span>, {lot.donor_name}
                  </p>
                  <p className="text-sm text-[var(--ink-secondary)]">
                    {lot.item_description} ({lot.quantity})
                  </p>
                  <p className="text-sm text-[var(--ink-secondary)]">
                    {lot.target_center_name}, {lot.target_province}
                  </p>
                </div>
                <p className="text-sm font-semibold text-[var(--ink-primary)]">{TRACK_STATUS[lot.status].title}</p>
                {next && (
                  <Button
                    variant="outline"
                    className="h-11 cursor-pointer px-4"
                    disabled={busy === lot.folio}
                    onClick={() => void advance(lot, next.status)}
                  >
                    {next.label}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
