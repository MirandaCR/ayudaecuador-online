import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TRACK_STAGES, TRACK_STATUS, findFolio, readMyDonations } from '../../lib/donation';
import { formatUpdatedAt } from '../../lib/situation';
import type { DonationLot } from '../../types/sitedeck';
import DeliveryRiver from '../illustrations/DeliveryRiver';
import QrDeliveryScanner from '../QrDeliveryScanner';
import QrLabel from './QrLabel';

type Result = { status: 'idle' | 'loading' | 'ready' } | { status: 'error'; message: string };

export default function DonationTracker({
  initialFolio = '',
  scannedCode = '',
  isTeam,
}: {
  initialFolio?: string;
  /** Código que venía en el QR de la etiqueta. */
  scannedCode?: string;
  isTeam: boolean;
}) {
  const [text, setText] = useState(initialFolio);
  const [lot, setLot] = useState<DonationLot | null>(null);
  const [result, setResult] = useState<Result>({ status: 'idle' });
  const [mine] = useState(readMyDonations);
  const request = useRef(0);

  const search = useCallback(async (value: string) => {
    const current = (request.current += 1);
    const folio = findFolio(value);
    if (!folio) {
      setLot(null);
      setResult({ status: 'error', message: 'Escribe el folio completo. Se ve así: DON-EC-20261222-A1B2.' });
      return;
    }
    setText(folio);
    setResult({ status: 'loading' });
    try {
      const res = await fetch(`/api/v1/donations?q=${encodeURIComponent(folio)}`);
      const body = (await res.json()) as { donations?: DonationLot[] };
      if (!res.ok || !Array.isArray(body.donations)) throw new Error(`HTTP ${res.status}`);
      if (current !== request.current) return;
      const found = body.donations.find((item) => item.folio === folio) ?? null;
      setLot(found);
      setResult(found ? { status: 'ready' } : { status: 'error', message: `No encontramos ${folio}. Revisa que esté bien escrito.` });
    } catch {
      if (current !== request.current) return;
      setLot(null);
      setResult({ status: 'error', message: 'No pudimos consultar en este momento. Intenta de nuevo.' });
    }
  }, []);

  useEffect(() => {
    if (initialFolio) void search(initialFolio);
    return () => {
      request.current += 1;
    };
  }, [initialFolio, search]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void search(text);
  };

  const state = lot && TRACK_STATUS[lot.status];

  // Quien llega escaneando la etiqueta suele ser quien recibe: su formulario va primero.
  const saved = lot && mine.find((item) => item.folio === lot.folio);
  const code = saved?.code ?? (lot?.folio === initialFolio ? scannedCode : '');
  const scanned = Boolean(lot && lot.folio === initialFolio && !saved);
  const receipt = (!lot || lot.status !== 'verificado') && (
    <details key={lot?.folio ?? 'sin-folio'} open={scanned}>
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-base font-semibold text-[var(--accent-ink)] hover:underline">
        Recibí esta donación y quiero confirmarla
      </summary>
      <div className="mt-3">
        <QrDeliveryScanner defaultFolio={lot?.folio ?? ''} defaultCode={code} isTeam={isTeam} onConfirmed={(confirmed) => confirmed && setLot(confirmed)} />
      </div>
    </details>
  );

  return (
    <div className="space-y-8">
      <section aria-labelledby="seguir-title">
        <h2
          id="seguir-title"
          className="text-[clamp(1.625rem,1.35rem+1.2vw,2.25rem)] font-extrabold leading-tight tracking-[-0.025em] text-[var(--ink-primary)]"
        >
          ¿Dónde está mi donación?
        </h2>
        <form onSubmit={submit} className="mt-5 flex max-w-2xl flex-col gap-2 sm:flex-row sm:items-end">
          <label className="block min-w-0 flex-1 text-sm font-semibold text-[var(--ink-primary)]">
            Folio de la etiqueta o enlace del QR
            <input
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="DON-EC-20261222-A1B2"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              className="nb-input mt-1.5 h-13 w-full px-3.5 text-base font-normal"
            />
          </label>
          <Button type="submit" className="h-13 cursor-pointer rounded-xl px-6 text-base font-semibold" disabled={result.status === 'loading'}>
            <Search aria-hidden="true" />
            {result.status === 'loading' ? 'Buscando…' : 'Buscar'}
          </Button>
        </form>
        {mine.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-[var(--ink-secondary)]">
            <span>Registradas en este dispositivo:</span>
            {mine.slice(0, 4).map(({ folio }) => (
              <button
                key={folio}
                type="button"
                onClick={() => void search(folio)}
                className="min-h-11 cursor-pointer rounded-full bg-[var(--surface-panel)] px-4 font-semibold tabular-nums text-[var(--ink-primary)] hover:bg-[var(--accent-soft)]"
              >
                {folio}
              </button>
            ))}
          </div>
        )}
        <p role="status" className={result.status === 'error' ? 'mt-4 text-base font-medium text-[var(--alert-red)]' : 'sr-only'}>
          {result.status === 'error' ? result.message : state ? `${state.title}. ${state.detail}` : ''}
        </p>
      </section>

      {scanned && receipt}

      {lot && state && (
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12">
          <section aria-labelledby="seguir-estado">
            <div className="overflow-hidden rounded-2xl bg-[var(--surface-panel)]">
              <DeliveryRiver stage={state.stage} className="block w-full" />
              <ol className="grid grid-cols-4 gap-1 px-2 py-4 sm:px-4" aria-label="Etapas">
                {TRACK_STAGES.map((label, index) => (
                  <li
                    key={label}
                    aria-current={index === state.stage ? 'step' : undefined}
                    className={`border-t-4 pt-2 text-[0.8125rem] leading-tight sm:text-base ${
                      index <= state.stage
                        ? 'border-[var(--accent)] font-bold text-[var(--ink-primary)]'
                        : 'border-[var(--border-hairline)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    {label}
                  </li>
                ))}
              </ol>
            </div>
            <h3 id="seguir-estado" className="mt-6 text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
              {state.title}
            </h3>
            <p className="mt-1 text-base text-[var(--ink-secondary)]">
              {state.detail} Último cambio: {formatUpdatedAt(lot.updated_at)}.
            </p>
            <dl className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-[var(--ink-muted)]">Lleva</dt>
                <dd className="mt-0.5 text-base font-semibold text-[var(--ink-primary)]">{lot.item_description}</dd>
              </div>
              <div>
                <dt className="text-sm text-[var(--ink-muted)]">Destino</dt>
                <dd className="mt-0.5 text-base font-semibold text-[var(--ink-primary)]">
                  {lot.target_center_name}, {lot.target_province}
                </dd>
              </div>
            </dl>
            <h4 className="mt-7 text-base font-bold text-[var(--ink-primary)]">Recorrido</h4>
            <ol className="mt-2">
              {lot.history.map((entry, index) => (
                <li
                  key={`${entry.timestamp}-${index}`}
                  className="flex flex-wrap justify-between gap-x-4 border-t border-[var(--border-hairline)] py-2.5 text-sm"
                >
                  <span className="font-semibold text-[var(--ink-primary)]">{TRACK_STATUS[entry.status].title}</span>
                  <time dateTime={entry.timestamp} className="text-[var(--ink-secondary)]">
                    {formatUpdatedAt(entry.timestamp)}
                  </time>
                </li>
              ))}
            </ol>
          </section>
          {code && <QrLabel folio={lot.folio} code={code} />}
        </div>
      )}

      {!scanned && receipt}
    </div>
  );
}
