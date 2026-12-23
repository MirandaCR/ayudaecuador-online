import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CircleAlert,
  CircleCheck,
  CircleHelp,
  CircleX,
  ExternalLink,
  Search,
  Sparkles,
  Upload,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CHIP, FIELD, HINT, LABEL, TEXTAREA } from '../lib/formStyles';
import { curatorAuthHeaders } from '../lib/curatorSession';
import type { TacticalRoleId } from '../data/tacticalCatalog';
import {
  ECUADOR_PROVINCES,
  EMERGENCY_ALERT_LABELS,
  EMERGENCY_CATEGORIES,
  EMERGENCY_CATEGORY_LABELS,
  EMERGENCY_STATUS_LABELS,
  FACT_CHECK_VERDICT_LABELS,
  NEED_CATEGORIES,
  type EmergencyAlertLevel,
  type EmergencyStatus,
  type EmergencyTypeId,
  type FactCheckAiAnalysis,
  type FactCheckItem,
  type FactCheckMediaKind,
  type FactCheckVerdict,
  type NeedCategory,
  type RegisteredEmergency,
} from '../types/sitedeck';
import ListSkeleton from './shell/ListSkeleton';
import Notice from './shell/Notice';
import PageIntro from './shell/PageIntro';

interface FactCheckDeskProps {
  /** Rol verificado por el servidor: decide qué acciones se muestran. */
  activeRole: TacticalRoleId;
  section: 'factcheck' | 'emergencies';
  onEmergenciesChanged?: () => void;
}

const PLATFORMS = [
  'X / Twitter',
  'Facebook',
  'TikTok',
  'Instagram',
  'WhatsApp / Telegram',
  'YouTube',
  'Portal web / medio',
  'Documento / captura directa',
];

const VERDICTS = Object.keys(FACT_CHECK_VERDICT_LABELS) as FactCheckVerdict[];

const VERDICT_LOOK: Record<FactCheckVerdict, { icon: LucideIcon; tone: string }> = {
  verificado_real: { icon: CircleCheck, tone: 'bg-[var(--task-help)] text-[var(--ink-primary)]' },
  falso_manipulado: { icon: CircleX, tone: 'bg-[var(--task-need)] text-[var(--ink-primary)]' },
  fuera_de_contexto: { icon: CircleAlert, tone: 'bg-[var(--task-need)] text-[var(--ink-primary)]' },
  parcialmente_cierto: { icon: CircleAlert, tone: 'bg-[var(--surface-subtle)] text-[var(--ink-primary)]' },
  en_revision: { icon: CircleHelp, tone: 'bg-[var(--surface-subtle)] text-[var(--ink-primary)]' },
};

const MEDIA_KINDS: { id: FactCheckMediaKind; label: string }[] = [
  { id: 'url', label: 'Un enlace' },
  { id: 'imagen', label: 'Una foto' },
  { id: 'documento', label: 'Un documento' },
  { id: 'texto', label: 'Un mensaje de texto' },
];

const ALERT_TONE: Partial<Record<EmergencyAlertLevel, string>> = {
  roja: 'text-[var(--alert-red)]',
  naranja: 'text-[var(--alert-orange)]',
};

function SourceLinks({ links }: { links: { label: string; url: string }[] }) {
  if (links.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-x-5">
      {links.map((link) => (
        <li key={link.url}>
          <a
            href={link.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[var(--accent-ink)] underline underline-offset-4"
          >
            {link.label}
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
        </li>
      ))}
    </ul>
  );
}

function CheckList<Id extends string>({
  legend,
  options,
  selected,
  onToggle,
}: {
  legend: string;
  options: readonly { id: Id; label: string }[];
  selected: Id[];
  onToggle: (id: Id) => void;
}) {
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-[var(--ink-primary)]">{legend}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((option) => (
          <label key={option.id} className={CHIP}>
            <input type="checkbox" className="sr-only" checked={selected.includes(option.id)} onChange={() => onToggle(option.id)} />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

async function stripExifToJpegDataUrl(file: File): Promise<{ dataUrl: string; name: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 1400;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          const ratio = Math.min(maxSide / width, maxSide / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve({ dataUrl: canvas.toDataURL('image/jpeg', 0.86), name: file.name });
      };
      img.onerror = () => reject(new Error('Archivo de imagen inválido.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(file);
  });
}

async function readDocumentDataUrl(file: File): Promise<{ dataUrl: string; name: string }> {
  return new Promise((resolve, reject) => {
    if (file.size > 2.8 * 1024 * 1024) {
      reject(new Error('El documento supera el límite de 2.8 MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve({ dataUrl: String(reader.result), name: file.name });
    reader.onerror = () => reject(new Error('No se pudo leer el documento.'));
    reader.readAsDataURL(file);
  });
}

export default function FactCheckDesk({
  activeRole,
  section,
  onEmergenciesChanged,
}: FactCheckDeskProps) {
  const isEditor = activeRole === 'official_media' || activeRole === 'super_admin';

  // Data
  const [factChecks, setFactChecks] = useState<FactCheckItem[]>([]);
  const [emergencies, setEmergencies] = useState<RegisteredEmergency[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  // Filters
  const [fcQuery, setFcQuery] = useState('');
  const [fcVerdictFilter, setFcVerdictFilter] = useState('');

  // Fact-check submission state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [mediaKind, setMediaKind] = useState<FactCheckMediaKind>('url');
  const [headline, setHeadline] = useState('');
  const [claimSummary, setClaimSummary] = useState('');
  const [platform, setPlatform] = useState(PLATFORMS[0]);
  const [sourceUrl, setSourceUrl] = useState('');
  const [fcProvince, setFcProvince] = useState('Nacional');
  const [fcEmergencyId, setFcEmergencyId] = useState('');
  const [verdict, setVerdict] = useState<FactCheckVerdict>('en_revision');
  const [explanation, setExplanation] = useState('');
  const [refLabel, setRefLabel] = useState('');
  const [refUrl, setRefUrl] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [attachmentDataUrl, setAttachmentDataUrl] = useState<string | null>(null);
  const [attachmentName, setAttachmentName] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState<FactCheckAiAnalysis | null>(null);
  const [fcError, setFcError] = useState<string | null>(null);
  const [fcSuccess, setFcSuccess] = useState<string | null>(null);
  const [fcSubmitting, setFcSubmitting] = useState(false);

  // Inline reviewer modal/row state
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [reviewVerdict, setReviewVerdict] = useState<FactCheckVerdict>('falso_manipulado');
  const [reviewExplanation, setReviewExplanation] = useState('');
  const [reviewRefUrl, setReviewRefUrl] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);

  // Emergency registry state
  const [emTitle, setEmTitle] = useState('');
  const [emCategory, setEmCategory] = useState<EmergencyTypeId>('inundaciones');
  const [emAlert, setEmAlert] = useState<EmergencyAlertLevel>('naranja');
  const [emProvinces, setEmProvinces] = useState<string[]>([]);
  const [emCantons, setEmCantons] = useState('');
  const [emOrg, setEmOrg] = useState('');
  const [emSourceLabel, setEmSourceLabel] = useState('');
  const [emSourceUrl, setEmSourceUrl] = useState('');
  const [emDate, setEmDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [emSummary, setEmSummary] = useState('');
  const [emNeeds, setEmNeeds] = useState<NeedCategory[]>([]);
  const [emValidateNow, setEmValidateNow] = useState(true);
  const [emError, setEmError] = useState<string | null>(null);
  const [emSuccess, setEmSuccess] = useState<string | null>(null);
  const [emSubmitting, setEmSubmitting] = useState(false);
  const [emActionBusy, setEmActionBusy] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const fcParams = new URLSearchParams();
      if (fcVerdictFilter) fcParams.set('verdict', fcVerdictFilter);
      if (fcQuery.trim()) fcParams.set('q', fcQuery.trim());

      const [fcRes, emRes] = await Promise.all([
        fetch(`/api/v1/factcheck?${fcParams.toString()}`),
        fetch('/api/v1/emergencies'),
      ]);
      const fcJson = await fcRes.json();
      const emJson = await emRes.json();
      if (fcRes.ok && Array.isArray(fcJson.items)) setFactChecks(fcJson.items);
      if (emRes.ok && Array.isArray(emJson.emergencies)) setEmergencies(emJson.emergencies);
      setLoadFailed(!fcRes.ok || !emRes.ok);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, [fcQuery, fcVerdictFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFcError(null);
    try {
      if (file.type.startsWith('image/')) {
        const processed = await stripExifToJpegDataUrl(file);
        setAttachmentDataUrl(processed.dataUrl);
        setAttachmentName(processed.name);
        setMediaKind('imagen');
      } else if (file.type === 'application/pdf' || file.type === 'text/plain') {
        const processed = await readDocumentDataUrl(file);
        setAttachmentDataUrl(processed.dataUrl);
        setAttachmentName(processed.name);
        setMediaKind('documento');
      } else {
        setFcError('Solo se permiten imágenes (JPG/PNG/WebP) o documentos (PDF/TXT).');
      }
    } catch (err) {
      setFcError(err instanceof Error ? err.message : 'No se pudo cargar el archivo.');
    }
  };

  const handleAnalyzeWithAi = async () => {
    setAiLoading(true);
    setFcError(null);
    try {
      const res = await fetch('/api/v1/factcheck/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          headline,
          claim_summary: claimSummary,
          source_url: sourceUrl,
          platform,
          attachment_data_url: attachmentDataUrl || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFcError(json.error || 'No se pudo ejecutar el asistente de revisión.');
        return;
      }
      setAiAnalysis(json.analysis as FactCheckAiAnalysis);
      if (isEditor && json.analysis?.recommended_verdict) {
        setVerdict(json.analysis.recommended_verdict);
      }
    } catch {
      setFcError('No hubo respuesta del asistente. Puedes enviarlo a revisar igual.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmitFactCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    setFcError(null);
    setFcSuccess(null);
    setFcSubmitting(true);
    try {
      const res = await fetch('/api/v1/factcheck', {
        method: 'POST',
        headers: curatorAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          headline,
          claim_summary: claimSummary,
          media_kind: mediaKind,
          platform,
          source_url: sourceUrl,
          file_name: attachmentName,
          attachment_data_url: attachmentDataUrl || undefined,
          province: fcProvince,
          emergency_id: fcEmergencyId || undefined,
          verdict: isEditor ? verdict : 'en_revision',
          explanation,
          reference_source_label: refLabel,
          reference_source_url: refUrl,
          submitted_by_name: authorName || (isEditor ? 'Redacción verificada' : 'Reporte ciudadano'),
          ai_analysis: aiAnalysis,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFcError(json.error || 'No se pudo guardar la verificación.');
        return;
      }
      setFcSuccess(json.message);
      setHeadline('');
      setClaimSummary('');
      setSourceUrl('');
      setExplanation('');
      setRefLabel('');
      setRefUrl('');
      setAttachmentDataUrl(null);
      setAttachmentName(null);
      setAiAnalysis(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await loadAll();
    } catch {
      setFcError('Error de red al enviar la verificación.');
    } finally {
      setFcSubmitting(false);
    }
  };

  const handleSaveReview = async (id: string) => {
    setReviewBusy(true);
    setFcError(null);
    try {
      const res = await fetch(`/api/v1/factcheck/${encodeURIComponent(id)}/review`, {
        method: 'PATCH',
        headers: curatorAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          verdict: reviewVerdict,
          explanation: reviewExplanation,
          reference_source_url: reviewRefUrl,
          reference_source_label: 'Fuente de contraste',
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFcError(json.error || 'No se pudo publicar el veredicto.');
        return;
      }
      setReviewingId(null);
      setReviewExplanation('');
      setReviewRefUrl('');
      await loadAll();
    } catch {
      setFcError('No se pudo publicar el resultado. Revisa tu conexión.');
    } finally {
      setReviewBusy(false);
    }
  };

  const toggleEmProvince = (prov: string) => {
    setEmProvinces((prev) =>
      prev.includes(prov) ? prev.filter((p) => p !== prov) : [...prev, prov]
    );
  };

  const toggleEmNeed = (cat: NeedCategory) => {
    setEmNeeds((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleCreateEmergency = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmError(null);
    setEmSuccess(null);
    setEmSubmitting(true);
    try {
      const res = await fetch('/api/v1/emergencies', {
        method: 'POST',
        headers: curatorAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          title: emTitle,
          category: emCategory,
          alert_level: emAlert,
          provinces: emProvinces,
          cantons: emCantons,
          issuing_org: emOrg,
          source_label: emSourceLabel || emOrg,
          source_url: emSourceUrl,
          event_date: emDate,
          summary: emSummary,
          recommended_categories: emNeeds,
          validate_now: isEditor && emValidateNow,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setEmError(json.error || 'No se pudo registrar la emergencia.');
        return;
      }
      setEmSuccess(json.message);
      setEmTitle('');
      setEmCantons('');
      setEmOrg('');
      setEmSourceLabel('');
      setEmSourceUrl('');
      setEmSummary('');
      setEmProvinces([]);
      setEmNeeds([]);
      await loadAll();
      onEmergenciesChanged?.();
    } catch {
      setEmError('Error de conexión al registrar la emergencia.');
    } finally {
      setEmSubmitting(false);
    }
  };

  const handleChangeEmergencyStatus = async (id: string, status: EmergencyStatus) => {
    setEmActionBusy(id);
    setEmError(null);
    try {
      const res = await fetch(`/api/v1/emergencies/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        headers: curatorAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          status,
          note: `Actualizado a ${EMERGENCY_STATUS_LABELS[status]} desde mesa editorial.`,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setEmError(json.error || 'No se pudo actualizar el estado.');
        return;
      }
      await loadAll();
      onEmergenciesChanged?.();
    } catch {
      setEmError('No se pudo actualizar el estado. Revisa tu conexión.');
    } finally {
      setEmActionBusy(null);
    }
  };

  const notices = (error: string | null, success: string | null) => (
    <>
      {error && <Notice tone="error">{error}</Notice>}
      {success && <Notice tone="ok">{success}</Notice>}
    </>
  );

  if (section === 'emergencies') {
    return (
      <div className="space-y-8">
        <PageIntro title="Emergencias registradas" picture="megafono">
          Solo entran con un enlace de respaldo, y una persona del equipo las valida. Si hay peligro ahora, llama al{' '}
          <a href="tel:911" className="font-bold text-[var(--ink-primary)] underline underline-offset-4">
            911
          </a>
          .
        </PageIntro>

        {notices(emError, emSuccess)}

        {loading && emergencies.length === 0 ? (
          <ListSkeleton label="Cargando emergencias" className="space-y-3" rowClassName="rounded-2xl bg-[var(--surface-panel)] p-5 space-y-3" />
        ) : loadFailed ? (
          <Notice tone="error">No se pudieron cargar las emergencias. Revisa tu conexión e inténtalo de nuevo.</Notice>
        ) : emergencies.length === 0 ? (
          <p className="text-base text-[var(--ink-secondary)]">No hay emergencias registradas.</p>
        ) : (
          <ul className="divide-y divide-[var(--border-hairline)] rounded-2xl bg-[var(--surface-panel)] px-5">
            {emergencies.map((em) => (
              <li key={em.id} className="space-y-2 py-5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h3 className="text-lg font-bold text-[var(--ink-primary)]">{em.title}</h3>
                  <p className={`text-sm font-bold ${ALERT_TONE[em.alert_level] ?? 'text-[var(--ink-primary)]'}`}>
                    {EMERGENCY_ALERT_LABELS[em.alert_level]}
                  </p>
                </div>
                <p className="text-sm text-[var(--ink-secondary)]">
                  <strong className="text-[var(--ink-primary)]">{EMERGENCY_STATUS_LABELS[em.status]}</strong>.{' '}
                  {EMERGENCY_CATEGORY_LABELS[em.category]}, {em.provinces.join(', ')}
                  {em.cantons ? ` (${em.cantons})` : ''}. {em.event_date}
                </p>
                <p className="max-w-prose text-base leading-relaxed text-[var(--ink-secondary)]">{em.summary}</p>
                <SourceLinks links={em.sources} />
                {isEditor && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {em.status !== 'activa_verificada' && (
                      <Button className="h-11 cursor-pointer px-4" disabled={emActionBusy === em.id} onClick={() => handleChangeEmergencyStatus(em.id, 'activa_verificada')}>
                        Validar como activa
                      </Button>
                    )}
                    {em.status !== 'en_monitoreo' && em.status !== 'cerrada' && (
                      <Button variant="outline" className="h-11 cursor-pointer px-4" disabled={emActionBusy === em.id} onClick={() => handleChangeEmergencyStatus(em.id, 'en_monitoreo')}>
                        Pasar a monitoreo
                      </Button>
                    )}
                    {em.status !== 'cerrada' && (
                      <Button variant="outline" className="h-11 cursor-pointer px-4" disabled={emActionBusy === em.id} onClick={() => handleChangeEmergencyStatus(em.id, 'cerrada')}>
                        Cerrar
                      </Button>
                    )}
                    {em.status === 'pendiente_validacion' && (
                      <Button variant="ghost" className="h-11 cursor-pointer px-4" disabled={emActionBusy === em.id} onClick={() => handleChangeEmergencyStatus(em.id, 'rechazada')}>
                        Rechazar
                      </Button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        <details className="group rounded-2xl bg-[var(--surface-panel)] p-5 sm:p-6">
          <summary className="flex min-h-11 cursor-pointer items-center text-lg font-bold text-[var(--ink-primary)]">
            Registrar una emergencia con su fuente
          </summary>
          <form onSubmit={handleCreateEmergency} className="mt-5 space-y-6">
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              <label className={`${LABEL} sm:col-span-2 lg:col-span-3`}>
                <span>¿Qué está pasando?</span>
                <input required value={emTitle} onChange={(e) => setEmTitle(e.target.value)} placeholder="Desbordamiento del río en…" className={FIELD} />
              </label>
              <label className={LABEL}>
                <span>Tipo</span>
                <select value={emCategory} onChange={(e) => setEmCategory(e.target.value as EmergencyTypeId)} className={FIELD}>
                  {EMERGENCY_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>{c.shortLabel}</option>
                  ))}
                </select>
              </label>
              <label className={LABEL}>
                <span>Nivel de alerta</span>
                <select value={emAlert} onChange={(e) => setEmAlert(e.target.value as EmergencyAlertLevel)} className={FIELD}>
                  {(Object.keys(EMERGENCY_ALERT_LABELS) as EmergencyAlertLevel[]).map((lvl) => (
                    <option key={lvl} value={lvl}>{EMERGENCY_ALERT_LABELS[lvl]}</option>
                  ))}
                </select>
              </label>
              <label className={LABEL}>
                <span>Fecha</span>
                <input type="date" required value={emDate} onChange={(e) => setEmDate(e.target.value)} className={FIELD} />
              </label>
            </div>

            <CheckList legend="Provincias afectadas" options={ECUADOR_PROVINCES.map((p) => ({ id: p, label: p }))} selected={emProvinces} onToggle={toggleEmProvince} />

            <label className={LABEL}>
              <span>Resumen de la situación</span>
              <textarea required rows={3} value={emSummary} onChange={(e) => setEmSummary(e.target.value)} className={TEXTAREA} />
            </label>

            <div className="grid gap-5 sm:grid-cols-2">
              <label className={LABEL}>
                <span>Enlace de respaldo</span>
                <input type="url" required value={emSourceUrl} onChange={(e) => setEmSourceUrl(e.target.value)} placeholder="https://" className={FIELD} />
              </label>
              <label className={LABEL}>
                <span>Institución o medio que lo publica</span>
                <input required value={emOrg} onChange={(e) => setEmOrg(e.target.value)} className={FIELD} />
              </label>
              <label className={LABEL}>
                <span>Nombre del boletín o resolución (opcional)</span>
                <input value={emSourceLabel} onChange={(e) => setEmSourceLabel(e.target.value)} className={FIELD} />
              </label>
              <label className={LABEL}>
                <span>Cantones o zonas (opcional)</span>
                <input value={emCantons} onChange={(e) => setEmCantons(e.target.value)} className={FIELD} />
              </label>
            </div>

            <CheckList legend="Lo que más hace falta (opcional)" options={NEED_CATEGORIES} selected={emNeeds} onToggle={toggleEmNeed} />

            {isEditor && (
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-base text-[var(--ink-primary)]">
                <input type="checkbox" checked={emValidateNow} onChange={(e) => setEmValidateNow(e.target.checked)} className="size-5 accent-[var(--accent)]" />
                Publicar de inmediato como activa y verificada
              </label>
            )}
            {notices(emError, emSuccess)}
            <Button type="submit" className="h-13 cursor-pointer rounded-xl px-6 text-base font-semibold" disabled={emSubmitting}>
              {emSubmitting ? 'Registrando…' : isEditor && emValidateNow ? 'Registrar y validar' : 'Enviar para validación'}
            </Button>
          </form>
        </details>
      </div>
    );
  }

  const searching = Boolean(fcQuery.trim() || fcVerdictFilter);

  return (
    <div className="space-y-12">
      <section aria-labelledby="verificar-titulo" className="space-y-6">
        <PageIntro id="verificar-titulo" title="¿Es cierto lo que te llegó?" picture="lupa">
          Busca si ya lo revisamos antes de reenviarlo. Si no está, envíalo y lo revisa una persona.
        </PageIntro>

        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_16rem]">
          <label className="relative block">
            <span className="sr-only">Buscar una noticia, enlace o folio</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-[var(--accent)]" aria-hidden="true" />
            <input
              type="search"
              value={fcQuery}
              onChange={(e) => setFcQuery(e.target.value)}
              placeholder="Palabra, enlace o folio"
              className={`${FIELD} pl-11`}
            />
          </label>
          <select value={fcVerdictFilter} onChange={(e) => setFcVerdictFilter(e.target.value)} aria-label="Resultado de la revisión" className={FIELD}>
            <option value="">Todos los resultados</option>
            {VERDICTS.map((v) => (
              <option key={v} value={v}>{FACT_CHECK_VERDICT_LABELS[v]}</option>
            ))}
          </select>
        </div>

        {loading && factChecks.length === 0 ? (
          <ListSkeleton label="Cargando verificaciones" className="space-y-3" rowClassName="rounded-2xl bg-[var(--surface-panel)] p-5 space-y-3" />
        ) : loadFailed ? (
          <Notice tone="error">No se pudo consultar. Revisa tu conexión e inténtalo de nuevo.</Notice>
        ) : factChecks.length === 0 ? (
          <p role="status" className="text-base text-[var(--ink-secondary)]">
            {searching ? 'No encontramos nada con esa búsqueda. Puedes enviarlo a revisar aquí abajo.' : 'Todavía no hay noticias revisadas. Envía la primera aquí abajo.'}
          </p>
        ) : (
          <ul className="space-y-3">
            {factChecks.map((item) => {
              const { icon: VerdictIcon, tone } = VERDICT_LOOK[item.verdict];
              return (
                <li key={item.id} className="rounded-2xl bg-[var(--surface-panel)] p-5 sm:p-6">
                  <p className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-bold ${tone}`}>
                    <VerdictIcon className="size-4.5" aria-hidden="true" />
                    {FACT_CHECK_VERDICT_LABELS[item.verdict]}
                  </p>
                  <div className="mt-3 flex flex-col gap-5 sm:flex-row">
                    <div className="min-w-0 flex-1 space-y-2">
                      <h3 className="text-lg font-bold leading-snug text-[var(--ink-primary)]">{item.headline}</h3>
                      <p className="max-w-prose text-base leading-relaxed text-[var(--ink-secondary)]">{item.claim_summary}</p>
                      {item.explanation && (
                        <p className="max-w-prose text-base leading-relaxed text-[var(--ink-primary)]">
                          <strong>Lo que encontramos:</strong> {item.explanation}
                        </p>
                      )}
                      {item.duplicate_of_folio && (
                        <p className="text-sm font-semibold text-[var(--alert-orange)]">Es el mismo contenido de {item.duplicate_of_folio}.</p>
                      )}
                      <SourceLinks
                        links={[...item.reference_sources, ...(item.source_url ? [{ label: 'Publicación revisada', url: item.source_url }] : [])]}
                      />
                      <p className="text-sm text-[var(--ink-secondary)]">
                        {item.platform}, {item.province}. {(item.published_at ?? item.created_at).slice(0, 10)}. Folio {item.folio}
                      </p>
                    </div>
                    {item.image_preview_data_url && (
                      <img src={item.image_preview_data_url} alt={`Imagen revisada: ${item.headline}`} className="max-h-48 rounded-xl object-cover sm:w-56" />
                    )}
                  </div>

                  {isEditor && reviewingId !== item.id && (
                    <Button
                      variant="outline"
                      className="mt-4 h-11 cursor-pointer px-4"
                      onClick={() => {
                        setReviewingId(item.id);
                        setReviewVerdict(item.verdict === 'en_revision' ? 'falso_manipulado' : item.verdict);
                        setReviewExplanation(item.explanation || '');
                      }}
                    >
                      Emitir o cambiar resultado
                    </Button>
                  )}
                  {isEditor && reviewingId === item.id && (
                    <div className="mt-5 space-y-4 border-t border-[var(--border-hairline)] pt-5">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className={LABEL}>
                          <span>Resultado</span>
                          <select value={reviewVerdict} onChange={(e) => setReviewVerdict(e.target.value as FactCheckVerdict)} className={FIELD}>
                            {VERDICTS.map((v) => (
                              <option key={v} value={v}>{FACT_CHECK_VERDICT_LABELS[v]}</option>
                            ))}
                          </select>
                        </label>
                        <label className={LABEL}>
                          <span>Enlace que lo respalda</span>
                          <input type="url" value={reviewRefUrl} onChange={(e) => setReviewRefUrl(e.target.value)} placeholder="https://" className={FIELD} />
                        </label>
                      </div>
                      <label className={LABEL}>
                        <span>Lo que encontraste</span>
                        <textarea rows={3} value={reviewExplanation} onChange={(e) => setReviewExplanation(e.target.value)} className={TEXTAREA} />
                      </label>
                      {notices(fcError, null)}
                      <div className="flex flex-wrap gap-2">
                        <Button className="h-11 cursor-pointer px-4" disabled={reviewBusy} onClick={() => handleSaveReview(item.id)}>
                          Publicar resultado
                        </Button>
                        <Button variant="ghost" className="h-11 cursor-pointer px-4" onClick={() => setReviewingId(null)}>
                          Cancelar
                        </Button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="enviar-revision" className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <form onSubmit={handleSubmitFactCheck} className="space-y-6">
          <h2 id="enviar-revision" className="text-2xl font-extrabold tracking-tight text-[var(--ink-primary)]">
            Envíalo a revisar
          </h2>

          <fieldset>
            <legend className="text-sm font-semibold text-[var(--ink-primary)]">¿Cómo te llegó?</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {MEDIA_KINDS.map((item) => (
                <label key={item.id} className={CHIP}>
                  <input type="radio" name="tipo-contenido" className="sr-only" checked={mediaKind === item.id} onChange={() => setMediaKind(item.id)} />
                  {item.label}
                </label>
              ))}
            </div>
          </fieldset>

          {mediaKind === 'url' && (
            <label className={LABEL}>
              <span>Enlace de la publicación</span>
              <input type="url" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://" className={FIELD} />
            </label>
          )}

          {(mediaKind === 'imagen' || mediaKind === 'documento') && (
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                id="fc-archivo"
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf,text/plain"
                onChange={handleFileChange}
                className="peer sr-only"
              />
              <label
                htmlFor="fc-archivo"
                className="flex min-h-24 cursor-pointer items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--surface-panel)] px-5 text-center text-base font-semibold text-[var(--ink-primary)] hover:bg-[var(--accent-soft)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[var(--accent)]"
              >
                <Upload className="size-5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">{attachmentName ?? 'Elegir foto, PDF o texto'}</span>
              </label>
              <p className={HINT}>Quitamos la ubicación guardada en las fotos antes de enviarlas.</p>
              {attachmentDataUrl && mediaKind === 'imagen' && (
                <img src={attachmentDataUrl} alt="Vista previa de la foto elegida" className="max-h-56 rounded-xl object-contain" />
              )}
            </div>
          )}

          <label className={LABEL}>
            <span>¿De qué trata?</span>
            <input required value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder="Un video dice que se cayó un puente en…" className={FIELD} />
          </label>
          <label className={LABEL}>
            <span>¿Qué dice o qué pide hacer?</span>
            <textarea required rows={3} value={claimSummary} onChange={(e) => setClaimSummary(e.target.value)} className={TEXTAREA} />
          </label>

          <div className="grid gap-5 sm:grid-cols-2">
            <label className={LABEL}>
              <span>¿Dónde lo viste?</span>
              <select value={platform} onChange={(e) => setPlatform(e.target.value)} className={FIELD}>
                {PLATFORMS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </label>
            <label className={LABEL}>
              <span>Provincia de la que habla</span>
              <select value={fcProvince} onChange={(e) => setFcProvince(e.target.value)} className={FIELD}>
                <option value="Nacional">Todo el país</option>
                {ECUADOR_PROVINCES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="space-y-3">
            <Button type="button" variant="outline" className="h-11 cursor-pointer px-4" disabled={aiLoading} onClick={handleAnalyzeWithAi}>
              <Sparkles aria-hidden="true" />
              {aiLoading ? 'Buscando señales…' : 'Buscar señales de engaño con IA'}
            </Button>
            <p className={HINT}>La IA solo orienta. El resultado lo decide una persona.</p>
            {aiAnalysis && (
              <div role="status" className="space-y-2 rounded-2xl bg-[var(--task-inform)] p-5 text-base leading-relaxed text-[var(--ink-primary)]">
                <p className="font-bold">Riesgo {aiAnalysis.risk_signal}</p>
                <p>{aiAnalysis.summary}</p>
                {aiAnalysis.verification_questions?.length > 0 && (
                  <ul className="list-disc space-y-1 pl-5">
                    {aiAnalysis.verification_questions.map((question) => (
                      <li key={question}>{question}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {isEditor && (
            <fieldset className="space-y-5 border-t border-[var(--border-hairline)] pt-6">
              <legend className="sr-only">Publicación del equipo editorial</legend>
              <div className="grid gap-5 sm:grid-cols-2">
                <label className={LABEL}>
                  <span>Resultado</span>
                  <select value={verdict} onChange={(e) => setVerdict(e.target.value as FactCheckVerdict)} className={FIELD}>
                    {VERDICTS.map((v) => (
                      <option key={v} value={v}>{FACT_CHECK_VERDICT_LABELS[v]}</option>
                    ))}
                  </select>
                </label>
                <label className={LABEL}>
                  <span>Medio o periodista</span>
                  <input value={authorName} onChange={(e) => setAuthorName(e.target.value)} className={FIELD} />
                </label>
                <label className={LABEL}>
                  <span>Nombre de la fuente</span>
                  <input value={refLabel} onChange={(e) => setRefLabel(e.target.value)} className={FIELD} />
                </label>
                <label className={LABEL}>
                  <span>Enlace de la fuente</span>
                  <input type="url" value={refUrl} onChange={(e) => setRefUrl(e.target.value)} placeholder="https://" className={FIELD} />
                </label>
              </div>
              <label className={LABEL}>
                <span>Lo que encontraste</span>
                <textarea rows={3} value={explanation} onChange={(e) => setExplanation(e.target.value)} className={TEXTAREA} />
              </label>
              {emergencies.length > 0 && (
                <label className={LABEL}>
                  <span>Emergencia relacionada (opcional)</span>
                  <select value={fcEmergencyId} onChange={(e) => setFcEmergencyId(e.target.value)} className={FIELD}>
                    <option value="">Ninguna</option>
                    {emergencies.map((em) => (
                      <option key={em.id} value={em.id}>{em.title}</option>
                    ))}
                  </select>
                </label>
              )}
            </fieldset>
          )}

          {!reviewingId && notices(fcError, fcSuccess)}
          <Button type="submit" className="h-13 cursor-pointer rounded-xl px-6 text-base font-semibold" disabled={fcSubmitting}>
            {fcSubmitting ? 'Enviando…' : isEditor ? 'Publicar verificación' : 'Enviar a revisión'}
          </Button>
        </form>

        <div className="rounded-2xl bg-[var(--task-need)] p-6 text-[var(--ink-primary)]">
          <h2 className="text-lg font-bold">Desconfía si…</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-base leading-relaxed">
            <li>Pide depositar en la cuenta de una persona.</li>
            <li>No dice quién lo publica ni cuándo pasó.</li>
            <li>Te apura a reenviarlo a todos tus contactos.</li>
            <li>Ninguna institución lo confirma en su página oficial.</li>
          </ul>
        </div>
      </section>
    </div>
  );
}
