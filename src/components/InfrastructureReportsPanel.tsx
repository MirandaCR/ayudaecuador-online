import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { CloudOff, ExternalLink, LocateFixed, RefreshCw } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { provinceCenter } from '../data/ecuadorProvinces';
import { CHIP, FIELD, HINT, LABEL, PICTURE_OPTION, TEXTAREA } from '../lib/formStyles';
import { curatorAuthHeaders } from '../lib/curatorSession';
import type { TacticalRoleId } from '../data/tacticalCatalog';
import { ECUADOR_PROVINCES } from '../types/sitedeck';
import Pictogram, { type PictogramName } from './illustrations/Pictogram';
import ListSkeleton from './shell/ListSkeleton';
import Notice, { type NoticeTone } from './shell/Notice';
import PageIntro from './shell/PageIntro';

export type InfraCategory =
  | 'dano_estructural'
  | 'via_colapsada'
  | 'puente_afectado'
  | 'maquinaria_pesada'
  | 'socorro_rescate'
  | 'apoyo_aereo';

export type InfraUrgency = 'critica' | 'alta' | 'media' | 'baja';
export type InfraStatus = 'reportado' | 'en_evaluacion' | 'atendido' | 'cerrado';

export interface InfrastructureReport {
  id: string;
  folio: string;
  category: InfraCategory;
  title: string;
  description: string;
  urgency: InfraUrgency;
  province: string;
  canton: string;
  latitude: number;
  longitude: number;
  evidence_url: string | null;
  evidence_sha256: string | null;
  status: InfraStatus;
  assigned_entity: string | null;
  source_mode: 'online' | 'offline_sync';
  created_at: string;
  history: Array<{ status: InfraStatus; timestamp: string; actor_role: string; note: string }>;
}

export const INFRA_CATEGORY_LABELS: Record<InfraCategory, string> = {
  dano_estructural: 'Daños estructurales',
  via_colapsada: 'Vías colapsadas',
  puente_afectado: 'Puentes afectados',
  maquinaria_pesada: 'Maquinaria pesada',
  socorro_rescate: 'Socorro y rescate',
  apoyo_aereo: 'Apoyo aéreo (helicóptero)',
};

const CATEGORY_PICTURE: Record<InfraCategory, PictogramName> = {
  via_colapsada: 'via',
  puente_afectado: 'puente',
  dano_estructural: 'casa',
  maquinaria_pesada: 'excavadora',
  socorro_rescate: 'salvavidas',
  apoyo_aereo: 'helicoptero',
};

const CATEGORY_CHOICE: Record<InfraCategory, string> = {
  via_colapsada: 'Vía cerrada',
  puente_afectado: 'Puente dañado',
  dano_estructural: 'Casa o edificio dañado',
  maquinaria_pesada: 'Hace falta maquinaria',
  socorro_rescate: 'Hace falta rescate',
  apoyo_aereo: 'Hace falta helicóptero',
};

const URGENCY_CHOICE: Record<InfraUrgency, string> = {
  critica: 'Hay vidas en riesgo',
  alta: 'No se puede pasar',
  media: 'Se pasa con cuidado',
  baja: 'Daño leve',
};

const URGENCY_LABEL: Record<InfraUrgency, string> = {
  critica: 'Gravedad crítica',
  alta: 'Gravedad alta',
  media: 'Gravedad media',
  baja: 'Gravedad baja',
};

const URGENCY_TONE: Record<InfraUrgency, string> = {
  critica: 'text-[var(--alert-red)]',
  alta: 'text-[var(--alert-red)]',
  media: 'text-[var(--alert-orange)]',
  baja: 'text-[var(--ink-secondary)]',
};

const STATUS_LABEL: Record<InfraStatus, string> = {
  reportado: 'Sin revisar',
  en_evaluacion: 'En evaluación',
  atendido: 'Atendido',
  cerrado: 'Cerrado',
};

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('es-EC', { day: 'numeric', month: 'long', timeZone: 'America/Guayaquil' });

const INFRA_QUEUE_KEY = 'ayudaec_offline_infra_queue';
const MODERATOR_ROLES = new Set<TacticalRoleId>(['super_admin', 'coordinator', 'official_media', 'center_admin']);

interface QueuedInfra {
  idempotency_key: string;
  payload: Record<string, unknown>;
}

function readQueue(): QueuedInfra[] {
  try {
    const raw = window.localStorage.getItem(INFRA_QUEUE_KEY);
    return raw ? (JSON.parse(raw) as QueuedInfra[]) : [];
  } catch {
    return [];
  }
}

function saveQueue(q: QueuedInfra[]) {
  try {
    window.localStorage.setItem(INFRA_QUEUE_KEY, JSON.stringify(q));
  } catch {
    // ignore
  }
}

export default function InfrastructureReportsPanel({
  activeRole,
  onReportsUpdated,
}: {
  activeRole: TacticalRoleId;
  onReportsUpdated?: (items: InfrastructureReport[]) => void;
}) {
  const [reports, setReports] = useState<InfrastructureReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [queue, setQueue] = useState<QueuedInfra[]>(() => (typeof window === 'undefined' ? [] : readQueue()));
  const [notice, setNotice] = useState<{ tone: NoticeTone; text: string } | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [filterProvince, setFilterProvince] = useState('');
  const formRef = useRef<HTMLFormElement>(null);
  const [syncing, setSyncing] = useState(false);

  const [category, setCategory] = useState<InfraCategory>('via_colapsada');
  const [urgency, setUrgency] = useState<InfraUrgency>('alta');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [province, setProvince] = useState('');
  const [canton, setCanton] = useState('');
  const [position, setPosition] = useState<{ latitude: number; longitude: number } | null>(null);
  const [evidenceUrl, setEvidenceUrl] = useState('');

  const canManage = MODERATOR_ROLES.has(activeRole);

  const loadReports = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/infrastructure');
      setLoadFailed(!res.ok);
      if (!res.ok) return;
      const d = (await res.json()) as { reports?: InfrastructureReport[] };
      const list = d.reports || [];
      setReports(list);
      onReportsUpdated?.(list);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [onReportsUpdated]);

  const flushQueue = useCallback(async () => {
    const pending = readQueue();
    if (pending.length === 0) return;
    setSyncing(true);
    const left: QueuedInfra[] = [];
    let sent = 0;
    let rejected = 0;
    for (const item of pending) {
      try {
        const res = await fetch('/api/v1/infrastructure', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': item.idempotency_key },
          body: JSON.stringify({ ...item.payload, source_mode: 'offline_sync' }),
        });
        if (res.ok) sent += 1;
        else if (res.status >= 500 || res.status === 429) left.push(item);
        else rejected += 1;
      } catch {
        left.push(item);
      }
    }
    saveQueue(left);
    setQueue(left);
    setSyncing(false);
    if (sent > 0) {
      setNotice({ tone: 'ok', text: sent === 1 ? 'Se envió el reporte pendiente.' : `Se enviaron ${sent} reportes pendientes.` });
      void loadReports();
    }
    if (rejected > 0) {
      setNotice({ tone: 'error', text: 'Un reporte guardado no se pudo publicar porque le faltaban datos. Vuelve a escribirlo.' });
    }
  }, [loadReports]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      void flushQueue();
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [flushQueue]);

  const captureGps = () => {
    if (!navigator.geolocation) {
      setNotice({ tone: 'error', text: 'Este navegador no permite usar tu ubicación.' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPosition({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        setNotice(null);
      },
      () => setNotice({ tone: 'error', text: 'No pudimos obtener tu ubicación. Puedes enviar el reporte sin ella.' })
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const place = position ?? provinceCenter(province);
    if (!place) return;
    const idempotencyKey = `inf-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const payload = {
      category,
      urgency,
      title: title.trim(),
      description: description.trim(),
      province,
      canton: canton.trim() || province,
      latitude: place.latitude,
      longitude: place.longitude,
      evidence_url: evidenceUrl.trim() || undefined,
      source_mode: isOnline ? 'online' : 'offline_sync',
      idempotency_key: idempotencyKey,
    };

    if (!isOnline) {
      const next = [...readQueue(), { idempotency_key: idempotencyKey, payload }];
      saveQueue(next);
      setQueue(next);
      setTitle('');
      setDescription('');
      setFormOpen(false);
      setNotice({ tone: 'info', text: 'Sin señal. El reporte quedó guardado y se enviará al volver internet.' });
      return;
    }

    setSending(true);
    try {
      const res = await fetch('/api/v1/infrastructure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify(payload),
      });
      const d = (await res.json()) as { report?: InfrastructureReport; error?: string };
      if (!res.ok) {
        setNotice({ tone: 'error', text: d.error || 'Revisa los datos del reporte.' });
        return;
      }
      setTitle('');
      setDescription('');
      setEvidenceUrl('');
      setPosition(null);
      setFormOpen(false);
      setNotice({ tone: 'ok', text: `Gracias. Tu reporte ${d.report?.folio ?? ''} ya está en la lista y en el mapa.` });
      void loadReports();
    } catch {
      const next = [...readQueue(), { idempotency_key: idempotencyKey, payload }];
      saveQueue(next);
      setQueue(next);
      setFormOpen(false);
      setNotice({ tone: 'info', text: 'No hubo respuesta. El reporte quedó guardado en este dispositivo y se enviará al volver la señal.' });
    } finally {
      setSending(false);
    }
  };

  const handleAdvanceStatus = async (id: string, status: InfraStatus) => {
    const res = await fetch(`/api/v1/infrastructure/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: curatorAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        status,
        assigned_entity: status === 'en_evaluacion' ? 'Equipo técnico / GAD' : undefined,
      }),
    });
    if (res.ok) {
      setNotice({ tone: 'ok', text: `Estado actualizado: ${STATUS_LABEL[status].toLowerCase()}.` });
      void loadReports();
    } else {
      setNotice({ tone: 'error', text: 'No se pudo cambiar el estado. Revisa tu credencial.' });
    }
  };

  const visible = filterProvince ? reports.filter((rep) => rep.province === filterProvince) : reports;
  const reportedProvinces = [...new Set(reports.map((rep) => rep.province))].sort((a, b) => a.localeCompare(b, 'es'));

  return (
    <div className="space-y-10">
      <PageIntro
        title="Vías y daños reportados"
        picture="via"
        actions={
          <>
            <Button
              className="h-12 cursor-pointer px-5 text-[0.9375rem]"
              onClick={() => {
                setFormOpen(true);
                requestAnimationFrame(() => formRef.current?.querySelector('h3')?.focus());
              }}
            >
              Reportar un daño
            </Button>
            <a href="tel:911" className={cn(buttonVariants({ variant: 'outline' }), 'h-12 px-5 text-[0.9375rem]')}>
              Hay heridos: llamar al 911
            </a>
          </>
        }
      >
        Son reportes, no el estado oficial de las vías. Antes de viajar, confirma con el ECU 911.
      </PageIntro>

      {(!isOnline || queue.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--task-inform)] p-4 text-base text-[var(--ink-primary)]">
          <p role="status" className="flex items-center gap-3">
            <CloudOff className="size-5 shrink-0" aria-hidden="true" />
            {!isOnline && 'Sin internet. Lo que reportes se guarda en este dispositivo y se envía al volver la señal. '}
            {queue.length > 0 && `${queue.length} ${queue.length === 1 ? 'reporte' : 'reportes'} por enviar.`}
          </p>
          {isOnline && queue.length > 0 && (
            <Button className="h-11 cursor-pointer px-4" disabled={syncing} onClick={() => void flushQueue()}>
              <RefreshCw className={syncing ? 'animate-spin' : ''} aria-hidden="true" />
              Enviar ahora
            </Button>
          )}
        </div>
      )}

      {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}

      {formOpen && (
        <form ref={formRef} onSubmit={handleSubmit} className="space-y-6 rounded-2xl bg-[var(--surface-panel)] p-5 sm:p-7">
          <h3 tabIndex={-1} className="text-2xl font-extrabold tracking-tight text-[var(--ink-primary)] outline-none">
            ¿Qué viste?
          </h3>
          <fieldset>
            <legend className="sr-only">Tipo de reporte</legend>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {(Object.keys(INFRA_CATEGORY_LABELS) as InfraCategory[]).map((key) => (
                <label key={key} className={`${PICTURE_OPTION} bg-[var(--surface-subtle)]`}>
                  <input type="radio" name="tipo-dano" className="sr-only" checked={category === key} onChange={() => setCategory(key)} />
                  <Pictogram name={CATEGORY_PICTURE[key]} className="size-14" />
                  {CATEGORY_CHOICE[key]}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-sm font-semibold text-[var(--ink-primary)]">¿Qué tan grave es?</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {(Object.keys(URGENCY_CHOICE) as InfraUrgency[]).map((key) => (
                <label key={key} className={CHIP}>
                  <input type="radio" name="gravedad" className="sr-only" checked={urgency === key} onChange={() => setUrgency(key)} />
                  {URGENCY_CHOICE[key]}
                </label>
              ))}
            </div>
          </fieldset>

          <label className={LABEL}>
            <span>Resúmelo en una línea</span>
            <input required minLength={5} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Deslizamiento tapa los dos carriles" className={FIELD} />
          </label>
          <label className={LABEL}>
            <span>Cuéntanos más</span>
            <textarea required minLength={10} rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Si se puede pasar, si hay gente aislada, si hay otra ruta" className={TEXTAREA} />
            <span className={HINT}>Se publica al enviarlo. No escribas nombres ni teléfonos.</span>
          </label>

          <div className="grid gap-5 sm:grid-cols-2">
            <label className={LABEL}>
              <span>Provincia</span>
              <select
                required
                value={province}
                onChange={(e) => setProvince(e.target.value)}
                className={FIELD}
              >
                <option value="">Elige una provincia</option>
                {ECUADOR_PROVINCES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </label>
            <label className={LABEL}>
              <span>Cantón, vía o kilómetro</span>
              <input required value={canton} onChange={(e) => setCanton(e.target.value)} placeholder="Alóag a Santo Domingo, km 42" className={FIELD} />
            </label>
          </div>

          <div className="space-y-2">
            <Button type="button" variant="outline" className="h-12 cursor-pointer px-4" onClick={captureGps}>
              <LocateFixed aria-hidden="true" />
              {position ? 'Actualizar mi ubicación' : 'Usar mi ubicación'}
            </Button>
            <p className={HINT}>
              {position
                ? 'Se publicará el punto exacto donde estás. Úsalo solo si estás junto al daño.'
                : 'Si no la agregas, el mapa mostrará el reporte en el centro de la provincia.'}
            </p>
            {position && (
              <Button type="button" variant="ghost" className="h-11 cursor-pointer px-3" onClick={() => setPosition(null)}>
                Quitar mi ubicación
              </Button>
            )}
          </div>

          <label className={LABEL}>
            <span>Enlace a una foto o noticia (opcional)</span>
            <input type="url" value={evidenceUrl} onChange={(e) => setEvidenceUrl(e.target.value)} placeholder="https://" className={FIELD} />
          </label>

          <div className="flex flex-wrap gap-2.5">
            <Button type="submit" disabled={sending} className="h-13 cursor-pointer rounded-xl px-6 text-base font-semibold">
              {sending ? 'Enviando…' : 'Publicar reporte'}
            </Button>
            <Button type="button" variant="ghost" className="h-13 cursor-pointer px-4 text-[0.9375rem]" onClick={() => setFormOpen(false)}>
              Cancelar
            </Button>
          </div>
        </form>
      )}

      <section aria-labelledby="vias-lista" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h3 id="vias-lista" className="text-2xl font-extrabold tracking-tight text-[var(--ink-primary)]">
            {visible.length} {visible.length === 1 ? 'reporte' : 'reportes'}
          </h3>
          {reports.length > 0 && (
            <select aria-label="Provincia" value={filterProvince} onChange={(e) => setFilterProvince(e.target.value)} className={`${FIELD} sm:w-64`}>
              <option value="">Todas las provincias</option>
              {reportedProvinces.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          )}
        </div>
        {loading && reports.length === 0 ? (
          <ListSkeleton label="Cargando reportes" rows={4} className="grid gap-4 md:grid-cols-2" rowClassName="rounded-2xl bg-[var(--surface-panel)] p-5 space-y-2.5" />
        ) : loadFailed && reports.length === 0 ? (
          <Notice tone="error">No se pudieron cargar los reportes. Revisa tu conexión.</Notice>
        ) : reports.length === 0 ? (
          <p className="text-base text-[var(--ink-secondary)]">No hay daños reportados ahora.</p>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {visible.map((rep) => (
              <li key={rep.id} className="flex gap-4 rounded-2xl bg-[var(--surface-panel)] p-5">
                <Pictogram name={CATEGORY_PICTURE[rep.category]} className="size-14 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-bold ${URGENCY_TONE[rep.urgency]}`}>{URGENCY_LABEL[rep.urgency]}</p>
                  <h4 className="mt-0.5 text-lg font-bold leading-snug text-[var(--ink-primary)]">{rep.title}</h4>
                  <p className="mt-0.5 text-sm text-[var(--ink-secondary)]">
                    {rep.canton === rep.province ? rep.province : `${rep.canton}, ${rep.province}`}
                  </p>
                  <p className="mt-2 text-base leading-relaxed text-[var(--ink-secondary)]">{rep.description}</p>
                  <p className="mt-2 text-sm text-[var(--ink-secondary)]">
                    {STATUS_LABEL[rep.status]}. Reportado el {formatDate(rep.created_at)}
                  </p>
                  {rep.evidence_url && (
                    <a
                      href={rep.evidence_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[var(--accent-ink)] underline underline-offset-4"
                    >
                      Ver la fuente
                      <ExternalLink className="size-3.5" aria-hidden="true" />
                    </a>
                  )}
                  {canManage && rep.status !== 'cerrado' && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {rep.status === 'reportado' && (
                        <Button variant="outline" className="h-11 cursor-pointer px-4" onClick={() => void handleAdvanceStatus(rep.id, 'en_evaluacion')}>
                          Poner en evaluación
                        </Button>
                      )}
                      {rep.status !== 'atendido' && (
                        <Button variant="outline" className="h-11 cursor-pointer px-4" onClick={() => void handleAdvanceStatus(rep.id, 'atendido')}>
                          Marcar atendido
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
