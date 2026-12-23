import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { ArrowLeft, Camera, Search, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { curatorAuthHeaders } from '../lib/curatorSession';
import type { TacticalRoleId } from '../data/tacticalCatalog';
import type {
  AffinityBand,
  ClaimStatus,
  PublicClaimRecord,
  PublicReunificationCase,
  ReunificationDirection,
  ReunificationKind,
  ReunificationMatchCandidate,
} from '../types/reunification';
import { ECUADOR_PROVINCES } from '../types/sitedeck';
import { FIELD, HINT, LABEL, PICTURE_OPTION, TEXTAREA } from '../lib/formStyles';
import Pictogram from './illustrations/Pictogram';
import ListSkeleton from './shell/ListSkeleton';
import Notice from './shell/Notice';
import PageIntro, { PAGE_HEADING } from './shell/PageIntro';
import PillTabs from './shell/PillTabs';

interface ReunificationPhase2DeckProps {
  activeRole: TacticalRoleId;
}

/**
 * Re-encodes an uploaded image through an HTML canvas to remove hidden GPS/EXIF metadata
 * and keep the file lightweight before uploading.
 */
function stripExifAndResizeImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      reject(new Error('Formato no soportado. Usa JPEG, PNG o WebP.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('El archivo no es una imagen válida.'));
      img.onload = () => {
        const maxSide = 960;
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;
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
          reject(new Error('No se pudo procesar la imagen en el navegador.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

const CASE_STATUS: Record<PublicReunificationCase['status'], string> = {
  active: 'Seguimos buscando',
  pending_review: 'Por revisar',
  potential_match: 'Hay un caso parecido',
  reunited: 'Ya están juntos',
  rejected: 'Descartado',
  archived: 'Archivado',
};

const CLAIM_STATUS: Record<ClaimStatus, string> = {
  pending_verification: 'En revisión',
  authorized_supervised: 'Encuentro supervisado autorizado',
  more_proof_needed: 'Faltan pruebas',
  rejected: 'Rechazada',
};

const AFFINITY: Record<AffinityBand, string> = {
  alta: 'Se parecen mucho',
  media: 'Se parecen en parte',
  baja: 'Se parecen poco',
};

const directionLabel = (item: PublicReunificationCase) =>
  item.direction === 'missing'
    ? item.subject_kind === 'pet' ? 'Buscan a su mascota' : 'Su familia le busca'
    : item.subject_kind === 'pet' ? 'Mascota encontrada' : 'Persona encontrada';

/** Fecha local en formato de <input type="date">. */
function today(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

function CasePicture({ item, className }: { item: PublicReunificationCase; className: string }) {
  if (item.photo_preview_url && !item.is_minor) {
    return (
      <img
        src={item.photo_preview_url}
        alt={`Foto de ${item.public_display_name}`}
        referrerPolicy="no-referrer"
        className={`rounded-2xl object-cover ${className}`}
      />
    );
  }
  return (
    <span className={`grid place-items-center rounded-2xl ${item.direction === 'missing' ? 'bg-[var(--task-need)]' : 'bg-[var(--task-help)]'} ${className}`}>
      <Pictogram name={item.subject_kind === 'person' ? 'persona' : /gat[oa]|michi|felin/i.test(`${item.species_or_profile} ${item.public_display_name}`) ? 'gato' : 'mascota'} className="size-24" />
    </span>
  );
}

function PhotoButton({ onPick, children }: { onPick: (event: ChangeEvent<HTMLInputElement>) => void; children: ReactNode }) {
  return (
    <label className="inline-flex min-h-12 max-w-full cursor-pointer items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-panel)] px-4 text-sm font-semibold text-[var(--ink-primary)] hover:bg-[var(--accent-soft)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[var(--accent)]">
      <Camera className="size-4 shrink-0" aria-hidden="true" />
      <span className="truncate">{children}</span>
      <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={onPick} />
    </label>
  );
}

function CheckRow({
  checked,
  onChange,
  required,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-base leading-relaxed text-[var(--ink-primary)]">
      <input
        type="checkbox"
        required={required}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 size-5 shrink-0 accent-[var(--accent)]"
      />
      <span>{children}</span>
    </label>
  );
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('es-EC', {
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return iso.slice(0, 16);
  }
}

export default function ReunificationPhase2Deck({ activeRole }: ReunificationPhase2DeckProps) {
  const canModerate = activeRole === 'super_admin' || activeRole === 'official_media';

  const [screen, setScreen] = useState<'list' | 'detail' | 'report' | 'claim'>('list');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  const [subTab, setSubTab] = useState<'cases' | 'matches' | 'claims'>('cases');
  const [kindFilter, setKindFilter] = useState<'all' | ReunificationKind>('all');
  const [directionFilter, setDirectionFilter] = useState<'all' | ReunificationDirection>('all');
  const [provinceFilter, setProvinceFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cases, setCases] = useState<PublicReunificationCase[]>([]);
  const [matches, setMatches] = useState<ReunificationMatchCandidate[]>([]);
  const [claims, setClaims] = useState<PublicClaimRecord[]>([]);
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Match by photo state
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [matchSummaryText, setMatchSummaryText] = useState<string | null>(null);
  const [queryPhotoUrl, setQueryPhotoUrl] = useState<string | null>(null);
  const [queryPhotoName, setQueryPhotoName] = useState<string | null>(null);

  // New report modal
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [photoAnalyzing, setPhotoAnalyzing] = useState(false);
  const [photoTip, setPhotoTip] = useState<string | null>(null);
  const [formKind, setFormKind] = useState<ReunificationKind>('person');
  const [formDirection, setFormDirection] = useState<ReunificationDirection>('missing');
  const [formIsMinor, setFormIsMinor] = useState(false);
  const [formName, setFormName] = useState('');
  const [formAge, setFormAge] = useState('');
  const [formProfile, setFormProfile] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formMarks, setFormMarks] = useState('');
  const [formClothing, setFormClothing] = useState('');
  const [formSecret, setFormSecret] = useState('');
  const [formProvince, setFormProvince] = useState('');
  const [formDate, setFormDate] = useState(today);
  const [formCanton, setFormCanton] = useState('');
  const [formZone, setFormZone] = useState('');
  const [formReporterName, setFormReporterName] = useState('');
  const [formReporterContact, setFormReporterContact] = useState('');
  const [formPhotoUrl, setFormPhotoUrl] = useState<string | null>(null);
  const [formPhotoName, setFormPhotoName] = useState<string | null>(null);
  const [formConsent, setFormConsent] = useState(false);
  const [formGuardianAuth, setFormGuardianAuth] = useState(false);

  // Anti-impersonation claim modal
  const [claimSubmitting, setClaimSubmitting] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimRelation, setClaimRelation] = useState('Familiar directo');
  const [claimName, setClaimName] = useState('');
  const [claimContact, setClaimContact] = useState('');
  const [claimProof, setClaimProof] = useState('');
  const [claimIdAgreed, setClaimIdAgreed] = useState(false);
  const [claimConsent, setClaimConsent] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams();
      if (kindFilter !== 'all') params.set('kind', kindFilter);
      if (directionFilter !== 'all') params.set('direction', directionFilter);
      if (provinceFilter) params.set('province', provinceFilter);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());

      const res = await fetch(`/api/v2/reunification/cases?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setLoadError(data.error || 'No se pudieron cargar los reportes.');
        return;
      }
      setCases(data.cases || []);
      setMatches(data.matches || []);
      setClaims(data.claims || []);
    } catch {
      setLoadError('No se pudo conectar con el servidor.');
    } finally {
      setLoading(false);
    }
  }, [kindFilter, directionFilter, provinceFilter, searchQuery]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Al cambiar de pantalla, el foco va a su título.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, [screen]);

  const openCase = (id: string, keepFeedback = false) => {
    setSelectedCaseId(id);
    setMatchSummaryText(null);
    setMatchError(null);
    setQueryPhotoUrl(null);
    setQueryPhotoName(null);
    if (!keepFeedback) setFeedback(null);
    setScreen('detail');
  };

  const selectedCase = cases.find((c) => c.id === selectedCaseId) || null;
  const selectedCaseMatches = selectedCase
    ? matches.filter(
        (m) => m.source_case_id === selectedCase.id || m.candidate_case_id === selectedCase.id
      )
    : [];

  const handlePhotoUpload = async (
    event: ChangeEvent<HTMLInputElement>,
    target: 'form' | 'query'
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const cleanDataUrl = await stripExifAndResizeImage(file);
      if (target === 'form') {
        setFormPhotoUrl(cleanDataUrl);
        setFormPhotoName(file.name);
        setFormError(null);
        setPhotoTip(null);
      } else {
        setQueryPhotoUrl(cleanDataUrl);
        setQueryPhotoName(file.name);
        setMatchError(null);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al procesar la imagen.';
      if (target === 'form') setFormError(msg);
      else setMatchError(msg);
    }
  };

  const handleAnalyzeFormPhoto = async () => {
    if (!formPhotoUrl) return;
    setPhotoAnalyzing(true);
    setFormError(null);
    setPhotoTip(null);
    try {
      const res = await fetch('/api/v2/reunification/analyze-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject_kind: formKind, photo_data_url: formPhotoUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'No se pudo analizar la foto.');
        return;
      }
      const t = data.traits || {};
      if (t.suggested_profile) setFormProfile(String(t.suggested_profile));
      if (t.approximate_age) setFormAge(String(t.approximate_age));
      if (t.physical_description) setFormDesc(String(t.physical_description));
      if (t.clothing_or_collar) setFormClothing(String(t.clothing_or_collar));
      if (t.distinctive_marks) setFormMarks(String(t.distinctive_marks));
      if (t.verification_tip) setPhotoTip(String(t.verification_tip));
    } catch {
      setFormError('No se pudo conectar para analizar la foto.');
    } finally {
      setPhotoAnalyzing(false);
    }
  };

  const handleCreateCase = async (e: FormEvent) => {
    e.preventDefault();
    setFormSubmitting(true);
    setFormError(null);
    try {
      const res = await fetch('/api/v2/reunification/cases', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject_kind: formKind,
          direction: formDirection,
          is_minor: formKind === 'person' ? formIsMinor : false,
          full_name: formName,
          approximate_age: formAge,
          species_or_profile: formProfile.trim() || (formIsMinor ? 'Menor de edad' : 'Persona adulta'),
          physical_description: formDesc,
          distinctive_marks: formMarks,
          clothing_or_collar: formClothing,
          private_verification_detail: formSecret,
          province: formProvince,
          canton: formCanton,
          last_seen_zone: formZone,
          last_seen_at: new Date(`${formDate}T12:00:00`).toISOString(),
          reporter_name: formReporterName,
          reporter_contact: formReporterContact,
          photo_data_url: formPhotoUrl,
          photo_public_mode:
            formKind === 'person' && formIsMinor
              ? 'hidden_minor'
              : formKind === 'pet'
                ? 'visible'
                : 'blurred_pending',
          lopdp_consent_accepted: formConsent,
          guardian_authorization: formKind === 'person' && formIsMinor ? formGuardianAuth : false,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'No se pudo guardar el reporte.');
        return;
      }
      setFormDate(today());
      setFormName('');
      setFormAge('');
      setFormDesc('');
      setFormMarks('');
      setFormClothing('');
      setFormSecret('');
      setFormCanton('');
      setFormZone('');
      setFormReporterName('');
      setFormReporterContact('');
      setFormPhotoUrl(null);
      setFormPhotoName(null);
      setPhotoTip(null);
      setFormConsent(false);
      setFormGuardianAuth(false);
      setFeedback({
        type: 'ok',
        text: `Reporte ${data.case.case_code} recibido. Lo revisará una persona. Tu contacto y el detalle privado no se publican.`,
      });
      await loadData();
      openCase(data.case.id, true);
    } catch {
      setFormError('No se pudo conectar con el servidor.');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleRunAiMatch = async () => {
    if (!selectedCase) return;
    setMatchLoading(true);
    setMatchError(null);
    setMatchSummaryText(null);
    try {
      const res = await fetch('/api/v2/reunification/ai-match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source_case_id: selectedCase.id,
          query_photo_data_url: queryPhotoUrl || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMatchError(data.error || 'No se pudo buscar coincidencias.');
        return;
      }
      setMatchSummaryText(
        data.analysis_summary || data.note || 'Búsqueda de coincidencias completada.'
      );
      await loadData();
    } catch {
      setMatchError('No se pudo conectar para comparar coincidencias.');
    } finally {
      setMatchLoading(false);
    }
  };

  const handleSubmitClaim = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedCase) return;
    setClaimSubmitting(true);
    setClaimError(null);
    try {
      const res = await fetch(`/api/v2/reunification/cases/${selectedCase.id}/claims`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          relationship_type: claimRelation,
          claimant_name: claimName,
          claimant_contact: claimContact,
          proof_description: claimProof,
          in_person_id_agreed: claimIdAgreed,
          lopdp_consent_accepted: claimConsent,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setClaimError(data.error || 'No se pudo enviar la solicitud.');
        return;
      }
      setClaimName('');
      setClaimContact('');
      setClaimProof('');
      setClaimIdAgreed(false);
      setClaimConsent(false);
      setFeedback({ type: 'ok', text: data.message });
      setSubTab('claims');
      setScreen('list');
      await loadData();
    } catch {
      setClaimError('Error de conexión al enviar tu solicitud.');
    } finally {
      setClaimSubmitting(false);
    }
  };

  const handleModerate = async (
    caseId: string,
    decision: 'approve' | 'reject' | 'mark_reunited' | 'archive'
  ) => {
    try {
      const res = await fetch(`/api/v2/reunification/cases/${caseId}/moderate`, {
        method: 'POST',
        headers: curatorAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          decision,
          note: 'Revisión realizada por equipo autorizado.',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'No tienes permisos para esta acción.' });
        return;
      }
      setFeedback({ type: 'ok', text: `Estado actualizado para ${data.case.case_code}.` });
      await loadData();
    } catch {
      setFeedback({ type: 'err', text: 'Error al actualizar el caso.' });
    }
  };

  const handleReviewMatch = async (matchId: string, decision: 'confirm_reunion' | 'dismiss') => {
    try {
      const res = await fetch(`/api/v2/reunification/matches/${matchId}/review`, {
        method: 'POST',
        headers: curatorAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          decision,
          note:
            decision === 'confirm_reunion'
              ? 'Coincidencia validada para pasar a verificación presencial.'
              : 'Descartada tras revisión humana.',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Acción no permitida.' });
        return;
      }
      setFeedback({
        type: 'ok',
        text:
          decision === 'confirm_reunion'
            ? 'Coincidencia aprobada para verificación presencial.'
            : 'Coincidencia descartada.',
      });
      await loadData();
    } catch {
      setFeedback({ type: 'err', text: 'Error de conexión.' });
    }
  };

  const handleReviewClaim = async (
    claimId: string,
    decision: 'authorize_supervised' | 'more_proof_needed' | 'reject'
  ) => {
    try {
      const res = await fetch(`/api/v2/reunification/claims/${claimId}/review`, {
        method: 'POST',
        headers: curatorAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          decision,
          note:
            decision === 'authorize_supervised'
              ? 'Detalle privado verificado. Coordinar encuentro con cédula en punto oficial.'
              : decision === 'more_proof_needed'
                ? 'Faltan detalles verificables o documento de respaldo.'
                : 'Los datos aportados no coinciden con el registro privado.',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'err', text: data.error || 'Acción no permitida.' });
        return;
      }
      setFeedback({ type: 'ok', text: `Reclamo ${data.claim.claim_code} actualizado.` });
      await loadData();
    } catch {
      setFeedback({ type: 'err', text: 'Error de conexión.' });
    }
  };

  const openForm = (direction: ReunificationDirection) => {
    setFormDirection(direction);
    setFormError(null);
    setFeedback(null);
    setScreen('report');
  };

  const backToList = (
    <Button variant="ghost" className="-ml-3 h-11 cursor-pointer px-3" onClick={() => setScreen('list')}>
      <ArrowLeft aria-hidden="true" />
      Volver a los casos
    </Button>
  );

  const feedbackNotice = feedback && <Notice tone={feedback.type === 'ok' ? 'ok' : 'error'}>{feedback.text}</Notice>;
  const isPet = formKind === 'pet';

  if (screen === 'report') {
    return (
      <div className="space-y-6">
        {backToList}
        <form onSubmit={handleCreateCase} className="space-y-9">
          <PageIntro
            headingRef={headingRef}
            title={formDirection === 'missing' ? '¿A quién buscas?' : '¿A quién encontraste?'}
            picture={isPet ? 'mascota' : 'persona'}
          >
            {isPet ? (
              'Cuéntanos cómo es. Tu nombre y tu contacto no se publican.'
            ) : (
              <>
                Avisa primero al{' '}
                <a href="tel:911" className="font-bold text-[var(--ink-primary)] underline underline-offset-4">
                  911
                </a>
                . Este reporte ayuda a buscar, pero no reemplaza a la policía. Tu nombre y tu contacto no se publican.
              </>
            )}
          </PageIntro>

          <fieldset>
            <legend className="sr-only">¿Persona o mascota?</legend>
            <div className="grid max-w-md grid-cols-2 gap-3">
              {(
                [
                  { id: 'person', label: 'Una persona', picture: 'persona' },
                  { id: 'pet', label: 'Una mascota', picture: 'mascota' },
                ] as const
              ).map((option) => (
                <label key={option.id} className={PICTURE_OPTION}>
                  <input
                    type="radio"
                    name="tipo-reporte"
                    className="sr-only"
                    checked={formKind === option.id}
                    onChange={() => {
                      setFormKind(option.id);
                      setFormIsMinor(false);
                      setFormProfile('');
                    }}
                  />
                  <Pictogram name={option.picture} className="size-16" />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>

          {!isPet && (
            <div className="space-y-3">
              <CheckRow checked={formIsMinor} onChange={setFormIsMinor}>
                Es menor de 18 años
              </CheckRow>
              {formIsMinor && (
                <div className="space-y-3 rounded-2xl bg-[var(--task-need)] p-5 text-base leading-relaxed text-[var(--ink-primary)]">
                  <p>No publicaremos su foto ni su nombre completo. La entrega se hace solo con la autoridad presente.</p>
                  <CheckRow required checked={formGuardianAuth} onChange={setFormGuardianAuth}>
                    Soy su representante legal o una autoridad autorizada para reportar.
                  </CheckRow>
                </div>
              )}
            </div>
          )}

          <section className="space-y-5">
            <h3 className="text-xl font-bold text-[var(--ink-primary)]">Cómo es</h3>
            <div className="flex flex-wrap items-center gap-4">
              {formPhotoUrl && (
                <img src={formPhotoUrl} alt="Vista previa de la foto elegida" className="size-28 rounded-xl object-cover" />
              )}
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  <PhotoButton onPick={(e) => handlePhotoUpload(e, 'form')}>
                    {formPhotoName ? 'Cambiar foto' : 'Agregar foto'}
                  </PhotoButton>
                  {formPhotoUrl && (
                    <Button type="button" variant="outline" className="h-12 cursor-pointer px-4" disabled={photoAnalyzing} onClick={handleAnalyzeFormPhoto}>
                      <Sparkles aria-hidden="true" />
                      {photoAnalyzing ? 'Describiendo…' : 'Describir con IA'}
                    </Button>
                  )}
                </div>
                <p className={HINT}>
                  Opcional. Quitamos la ubicación guardada en la foto.
                  {formPhotoUrl && ' Si usas la IA, la foto se envía a un servicio externo de Google.'}
                </p>
              </div>
            </div>
            {photoTip && <Notice tone="info">{photoTip}</Notice>}

            <div className="grid gap-5 sm:grid-cols-2">
              <label className={LABEL}>
                <span>{formDirection === 'found' ? 'Nombre, o cómo le dices si no lo sabes' : 'Nombre o apodo'}</span>
                <input required minLength={2} maxLength={120} value={formName} onChange={(e) => setFormName(e.target.value)} className={FIELD} />
                {!isPet && (
                  <span className={HINT}>
                    {formIsMinor ? 'Se publican solo sus iniciales.' : 'Es público. Puedes usar un nombre y una inicial.'}
                  </span>
                )}
              </label>
              <label className={LABEL}>
                <span>Edad aproximada</span>
                <input value={formAge} onChange={(e) => setFormAge(e.target.value)} className={FIELD} />
              </label>
              {isPet && (
                <label className={LABEL}>
                  <span>¿Qué animal es?</span>
                  <input required value={formProfile} onChange={(e) => setFormProfile(e.target.value)} placeholder="Perro mestizo, gato…" className={FIELD} />
                </label>
              )}
              <label className={LABEL}>
                <span>{isPet ? 'Collar, placa o ropa' : 'Ropa y accesorios'}</span>
                <input value={formClothing} onChange={(e) => setFormClothing(e.target.value)} className={FIELD} />
              </label>
              <label className={LABEL}>
                <span>{isPet ? 'Manchas o señas visibles' : 'Tatuajes, lunares o cicatrices visibles'}</span>
                <input value={formMarks} onChange={(e) => setFormMarks(e.target.value)} className={FIELD} />
              </label>
            </div>
            <label className={LABEL}>
              <span>Descripción</span>
              <textarea
                required
                minLength={10}
                maxLength={1000}
                rows={3}
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                placeholder={isPet ? 'Tamaño, color y pelaje' : 'Estatura, contextura y cabello'}
                className={TEXTAREA}
              />
            </label>
          </section>

          <section className="space-y-5">
            <h3 className="text-xl font-bold text-[var(--ink-primary)]">
              {formDirection === 'missing' ? 'Dónde se le vio por última vez' : 'Dónde le encontraste'}
            </h3>
            <div className="grid gap-5 sm:grid-cols-2">
              <label className={LABEL}>
                <span>Provincia</span>
                <select required value={formProvince} onChange={(e) => setFormProvince(e.target.value)} className={FIELD}>
                  <option value="">Elige una provincia</option>
                  {ECUADOR_PROVINCES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </label>
              <label className={LABEL}>
                <span>Cantón</span>
                <input required value={formCanton} onChange={(e) => setFormCanton(e.target.value)} className={FIELD} />
              </label>
              <label className={LABEL}>
                <span>Barrio o lugar conocido</span>
                <input required value={formZone} onChange={(e) => setFormZone(e.target.value)} className={FIELD} />
                <span className={HINT}>Es público. No escribas la dirección de una casa.</span>
              </label>
              <label className={LABEL}>
                <span>Fecha</span>
                <input type="date" required max={today()} value={formDate} onChange={(e) => setFormDate(e.target.value)} className={FIELD} />
              </label>
            </div>
          </section>

          <section className="space-y-5">
            <h3 className="text-xl font-bold text-[var(--ink-primary)]">Solo para el equipo que revisa</h3>
            <label className={LABEL}>
              <span>Un detalle que solo la familia sabría</span>
              <textarea rows={2} maxLength={500} value={formSecret} onChange={(e) => setFormSecret(e.target.value)} className={TEXTAREA} />
              <span className={HINT}>
                {isPet ? 'Por ejemplo, el número de microchip o una seña escondida.' : 'Por ejemplo, un apodo familiar o una seña que no se ve.'}{' '}
                Sirve para descartar reclamos falsos.
              </span>
            </label>
            <div className="grid gap-5 sm:grid-cols-2">
              <label className={LABEL}>
                <span>Tu nombre</span>
                <input required autoComplete="name" value={formReporterName} onChange={(e) => setFormReporterName(e.target.value)} className={FIELD} />
              </label>
              <label className={LABEL}>
                <span>Tu teléfono o correo</span>
                <input required minLength={6} value={formReporterContact} onChange={(e) => setFormReporterContact(e.target.value)} className={FIELD} />
              </label>
            </div>
            <CheckRow required checked={formConsent} onChange={setFormConsent}>
              Autorizo usar estos datos solo para ayudar a la reunificación, según la ley de protección de datos (LOPDP).
            </CheckRow>
          </section>

          {formError && <Notice tone="error">{formError}</Notice>}
          <Button type="submit" className="h-13 cursor-pointer rounded-xl px-6 text-base font-semibold" disabled={formSubmitting}>
            {formSubmitting ? 'Enviando…' : 'Enviar reporte'}
          </Button>
        </form>
      </div>
    );
  }

  if (screen === 'claim' && selectedCase) {
    return (
      <div className="space-y-6">
        {backToList}
        <form onSubmit={handleSubmitClaim} className="max-w-3xl space-y-7">
          <PageIntro headingRef={headingRef} title="Pide que verifiquen tu vínculo" picture="apoyo">
            Sobre el caso de {selectedCase.public_display_name}.{' '}
            {selectedCase.is_minor
              ? 'Es menor de edad: la entrega se coordina solo con la autoridad y con documentos en persona.'
              : 'Una persona del equipo compara lo que escribas con el detalle privado del reporte. No compartimos el contacto de quien reportó.'}
          </PageIntro>
          <div className="grid gap-5 sm:grid-cols-2">
            <label className={LABEL}>
              <span>Tu nombre completo</span>
              <input required minLength={3} autoComplete="name" value={claimName} onChange={(e) => setClaimName(e.target.value)} className={FIELD} />
            </label>
            <label className={LABEL}>
              <span>Tu teléfono o correo</span>
              <input required minLength={6} value={claimContact} onChange={(e) => setClaimContact(e.target.value)} className={FIELD} />
            </label>
            <label className={LABEL}>
              <span>Tu vínculo</span>
              <select value={claimRelation} onChange={(e) => setClaimRelation(e.target.value)} className={FIELD}>
                <option value="Familiar directo">Familiar directo</option>
                <option value="Representante / tutor legal">Representante o tutor legal</option>
                <option value="Propietario / dueño de mascota">Dueño o dueña de la mascota</option>
                <option value="Autoridad o refugio acreditado">Autoridad o refugio acreditado</option>
              </select>
            </label>
          </div>
          <label className={LABEL}>
            <span>Un detalle que solo tú sabrías</span>
            <textarea required minLength={10} maxLength={600} rows={3} value={claimProof} onChange={(e) => setClaimProof(e.target.value)} className={TEXTAREA} />
            <span className={HINT}>
              {selectedCase.subject_kind === 'pet'
                ? 'El microchip, su veterinaria o una seña escondida. No se publica.'
                : 'Una marca que no se ve, un apodo familiar o una medicina que toma. No se publica.'}
            </span>
          </label>
          <div className="space-y-2">
            <CheckRow required checked={claimIdAgreed} onChange={setClaimIdAgreed}>
              Acepto mostrar mi documento en persona antes de cualquier entrega.
            </CheckRow>
            <CheckRow required checked={claimConsent} onChange={setClaimConsent}>
              Autorizo usar estos datos solo para verificar mi solicitud (LOPDP).
            </CheckRow>
          </div>
          {claimError && <Notice tone="error">{claimError}</Notice>}
          <Button type="submit" className="h-13 cursor-pointer rounded-xl px-6 text-base font-semibold" disabled={claimSubmitting}>
            {claimSubmitting ? 'Enviando…' : 'Enviar solicitud'}
          </Button>
        </form>
      </div>
    );
  }

  if (screen === 'detail' && selectedCase) {
    const facts = [
      ['Cómo es', selectedCase.physical_description],
      [selectedCase.subject_kind === 'pet' ? 'Collar o ropa' : 'Ropa y accesorios', selectedCase.clothing_or_collar],
      ['Señas visibles', selectedCase.distinctive_marks],
      ['Lugar aproximado', `${selectedCase.last_seen_zone}. ${selectedCase.canton}, ${selectedCase.province}`],
      ['Fecha', formatDate(selectedCase.last_seen_at)],
    ].filter(([, value]) => value);
    return (
      <div className="space-y-6">
        {backToList}
        {feedbackNotice}
        <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div>
            <CasePicture item={selectedCase} className="h-64 w-full" />
            <p className="mt-5 text-sm font-bold text-[var(--accent-ink)]">{directionLabel(selectedCase)}</p>
            <h2 ref={headingRef} tabIndex={-1} className={PAGE_HEADING}>
              {selectedCase.public_display_name}
            </h2>
            <p className="mt-1 text-base text-[var(--ink-secondary)]">
              {[selectedCase.species_or_profile, selectedCase.approximate_age].filter((value) => value && value !== 'Por confirmar').join(', ')}
            </p>
            <dl className="mt-5 space-y-4">
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm font-semibold text-[var(--ink-secondary)]">{label}</dt>
                  <dd className="max-w-prose text-base leading-relaxed text-[var(--ink-primary)]">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-5 text-sm text-[var(--ink-secondary)]">
              {CASE_STATUS[selectedCase.status]}. Código {selectedCase.case_code}
            </p>
          </div>

          <div className="space-y-4">
            {selectedCase.status !== 'reunited' && (
              <div className="rounded-2xl bg-[var(--task-help)] p-6 text-[var(--ink-primary)]">
                <h3 className="text-lg font-bold">
                  {selectedCase.subject_kind === 'person' ? '¿Es tu familiar?' : '¿Es tu mascota?'}
                </h3>
                <p className="mt-2 text-base leading-relaxed">
                  {selectedCase.is_minor
                    ? 'Es menor de edad. Toda entrega se hace en persona y con la autoridad presente.'
                    : 'Nunca publicamos teléfonos ni direcciones. Te pediremos un detalle que solo tú sabrías.'}
                </p>
                <Button
                  className="mt-4 h-12 cursor-pointer px-5 text-[0.9375rem]"
                  onClick={() => {
                    setClaimError(null);
                    setClaimRelation(selectedCase.subject_kind === 'pet' ? 'Propietario / dueño de mascota' : 'Familiar directo');
                    setScreen('claim');
                  }}
                >
                  Pedir verificación
                </Button>
              </div>
            )}

            <div className="space-y-4 rounded-2xl bg-[var(--surface-panel)] p-6">
              <h3 className="text-lg font-bold text-[var(--ink-primary)]">Buscar casos parecidos</h3>
              <p className="text-base leading-relaxed text-[var(--ink-secondary)]">
                La IA compara este reporte con los demás. Es una pista: siempre la confirma una persona.
              </p>
              <PhotoButton onPick={(e) => handlePhotoUpload(e, 'query')}>{queryPhotoName ?? 'Agregar una foto'}</PhotoButton>
              <Button variant="outline" className="h-12 cursor-pointer px-4" disabled={matchLoading} onClick={handleRunAiMatch}>
                <Sparkles aria-hidden="true" />
                {matchLoading ? 'Comparando…' : 'Comparar'}
              </Button>
              <p className={HINT}>La comparación usa un servicio externo de Google.</p>
              {matchError && <Notice tone="error">{matchError}</Notice>}
              {matchSummaryText && (
                <p role="status" className="text-base leading-relaxed text-[var(--ink-primary)]">{matchSummaryText}</p>
              )}
              {selectedCaseMatches.length > 0 && (
                <ul className="divide-y divide-[var(--border-hairline)]">
                  {selectedCaseMatches.map((m) => (
                    <li key={m.id} className="py-3 text-base">
                      <p className="font-bold text-[var(--ink-primary)]">
                        {m.source_case_id === selectedCase.id ? m.candidate_display_name : m.source_display_name}
                      </p>
                      <p className="text-sm font-semibold text-[var(--ink-secondary)]">{AFFINITY[m.affinity_band]}</p>
                      <p className="mt-1 text-[var(--ink-secondary)]">{m.ai_rationale}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {canModerate && (
              <div className="space-y-3 rounded-2xl bg-[var(--surface-panel)] p-6">
                <h3 className="text-lg font-bold text-[var(--ink-primary)]">Revisión del equipo</h3>
                <div className="flex flex-wrap gap-2">
                  {selectedCase.status === 'pending_review' && (
                    <Button className="h-11 cursor-pointer px-4" onClick={() => handleModerate(selectedCase.id, 'approve')}>
                      Aprobar
                    </Button>
                  )}
                  {selectedCase.status !== 'reunited' && (
                    <Button variant="outline" className="h-11 cursor-pointer px-4" onClick={() => handleModerate(selectedCase.id, 'mark_reunited')}>
                      Marcar como reunidos
                    </Button>
                  )}
                  {selectedCase.status !== 'rejected' && (
                    <Button variant="ghost" className="h-11 cursor-pointer px-4" onClick={() => handleModerate(selectedCase.id, 'reject')}>
                      Descartar
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <PageIntro title="Personas y mascotas" headingRef={headingRef}>
        Aquí se cruzan los reportes de quienes buscan y de quienes encontraron. Cada caso lo revisa una persona.
      </PageIntro>

      {feedbackNotice}

      <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4">
        {(
          [
            { direction: 'missing', title: 'Busco a alguien', text: 'A un familiar o a mi mascota', picture: 'lupa', tone: 'bg-[var(--task-need)]' },
            { direction: 'found', title: 'Encontré a alguien', text: 'A una persona o a un animal perdido', picture: 'apoyo', tone: 'bg-[var(--task-help)]' },
          ] as const
        ).map((task) => (
          <li key={task.direction}>
            <button
              type="button"
              onClick={() => openForm(task.direction)}
              className={`group flex h-full w-full cursor-pointer items-center gap-5 rounded-2xl p-5 text-left text-[var(--ink-primary)] sm:p-7 ${task.tone}`}
            >
              <Pictogram name={task.picture} className="size-20 shrink-0 sm:size-24" />
              <span>
                <span className="block text-xl font-extrabold leading-tight group-hover:underline group-hover:underline-offset-4 sm:text-2xl">
                  {task.title}
                </span>
                <span className="mt-1 block text-base leading-snug">{task.text}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      {(canModerate || claims.length > 0) && (
        <PillTabs
          label="Casos y solicitudes"
          active={subTab}
          onSelect={setSubTab}
          tabs={[
            { id: 'cases', label: 'Casos' },
            { id: 'claims', label: `Solicitudes (${claims.length})` },
            ...(canModerate ? [{ id: 'matches' as const, label: `Parecidos por revisar (${matches.length})` }] : []),
          ]}
        />
      )}

      {loadError && <Notice tone="error">{loadError}</Notice>}

      {subTab === 'cases' && (
        <section aria-labelledby="casos-titulo" className="space-y-5">
          <h3 id="casos-titulo" className="text-2xl font-extrabold tracking-tight text-[var(--ink-primary)]">
            Casos abiertos
          </h3>
          {cases.some((item) => item.is_synthetic_demo) && (
            <p className="text-base text-[var(--ink-secondary)]">
              Los casos marcados como «Ejemplo» no son reales. Muestran cómo se verá esta sección.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select aria-label="Persona o mascota" value={kindFilter} onChange={(e) => setKindFilter(e.target.value as typeof kindFilter)} className={FIELD}>
              <option value="all">Personas y mascotas</option>
              <option value="person">Personas</option>
              <option value="pet">Mascotas</option>
            </select>
            <select
              aria-label="Buscados o encontrados"
              value={directionFilter}
              onChange={(e) => setDirectionFilter(e.target.value as typeof directionFilter)}
              className={FIELD}
            >
              <option value="all">Buscados y encontrados</option>
              <option value="missing">Los están buscando</option>
              <option value="found">Los encontraron</option>
            </select>
            <select aria-label="Provincia" value={provinceFilter} onChange={(e) => setProvinceFilter(e.target.value)} className={FIELD}>
              <option value="">Todas las provincias</option>
              {ECUADOR_PROVINCES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <label className="relative block">
              <span className="sr-only">Buscar por ropa, lugar o raza</span>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-[var(--accent)]" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ropa, lugar o raza"
                className={`${FIELD} pl-11`}
              />
            </label>
          </div>

          {loading && cases.length === 0 ? (
            <ListSkeleton label="Cargando casos" className="cq-grid-cards" rowClassName="rounded-2xl bg-[var(--surface-panel)] p-5 space-y-3" />
          ) : cases.length === 0 && !loadError ? (
            <p role="status" className="text-base text-[var(--ink-secondary)]">No hay casos con esa búsqueda.</p>
          ) : (
            <ul className="cq-grid-cards">
              {cases.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => openCase(item.id)}
                    className="flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-2xl bg-[var(--surface-panel)] text-left hover:bg-[var(--accent-soft)]"
                  >
                    <CasePicture item={item} className="h-36 w-full" />
                    <span className="flex flex-1 flex-col p-5">
                      <span className="flex items-baseline justify-between gap-3 text-sm font-bold text-[var(--accent-ink)]">
                        {directionLabel(item)}
                        {item.is_synthetic_demo && <span className="text-[var(--alert-orange)]">Ejemplo</span>}
                      </span>
                      <span className="mt-1 text-lg font-bold leading-snug text-[var(--ink-primary)]">{item.public_display_name}</span>
                      <span className="mt-1 text-sm text-[var(--ink-secondary)]">
                        {item.canton}, {item.province}. {formatDate(item.last_seen_at)}
                      </span>
                      <span className="mt-2 line-clamp-2 text-sm leading-relaxed text-[var(--ink-primary)]">
                        {item.clothing_or_collar || item.physical_description}
                      </span>
                      <span className="mt-auto pt-3 text-sm font-semibold text-[var(--ink-secondary)]">{CASE_STATUS[item.status]}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {subTab === 'matches' && canModerate && (
        <section className="space-y-4">
          {matches.length === 0 ? (
            <p className="text-base text-[var(--ink-secondary)]">No hay casos parecidos por revisar.</p>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)] rounded-2xl bg-[var(--surface-panel)] px-5">
              {matches.map((m) => (
                <li key={m.id} className="space-y-2 py-5">
                  <h3 className="text-base font-bold text-[var(--ink-primary)]">
                    {m.source_display_name} y {m.candidate_display_name}
                  </h3>
                  <p className="text-sm font-semibold text-[var(--ink-secondary)]">{AFFINITY[m.affinity_band]}</p>
                  <p className="max-w-prose text-base leading-relaxed text-[var(--ink-secondary)]">{m.ai_rationale}</p>
                  {m.verification_checklist.length > 0 && (
                    <ul className="list-disc space-y-1 pl-5 text-base text-[var(--ink-secondary)]">
                      {m.verification_checklist.map((q) => (
                        <li key={q}>{q}</li>
                      ))}
                    </ul>
                  )}
                  {m.human_status === 'pending_human_review' && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button className="h-11 cursor-pointer px-4" onClick={() => handleReviewMatch(m.id, 'confirm_reunion')}>
                        Pasar a verificación en persona
                      </Button>
                      <Button variant="outline" className="h-11 cursor-pointer px-4" onClick={() => handleReviewMatch(m.id, 'dismiss')}>
                        Descartar
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {subTab === 'claims' && (
        <section className="space-y-4">
          <p className="max-w-prose text-base leading-relaxed text-[var(--ink-secondary)]">
            Busca el código de tu solicitud para ver cómo va. No mostramos quién la hizo ni sus pruebas.
          </p>
          {claims.length === 0 ? (
            <p className="text-base text-[var(--ink-secondary)]">Todavía no hay solicitudes.</p>
          ) : (
            <ul className="divide-y divide-[var(--border-hairline)] rounded-2xl bg-[var(--surface-panel)] px-5">
              {claims.map((clm) => (
                <li key={clm.id} className="space-y-2 py-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h3 className="text-base font-bold text-[var(--ink-primary)]">{clm.claim_code}</h3>
                    <p className="text-sm font-semibold text-[var(--ink-primary)]">{CLAIM_STATUS[clm.status]}</p>
                  </div>
                  <p className="text-base text-[var(--ink-secondary)]">Sobre {clm.case_display_name}</p>
                  {clm.reviewer_note && <p className="max-w-prose text-base text-[var(--ink-primary)]">{clm.reviewer_note}</p>}
                  {canModerate && clm.status === 'pending_verification' && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button className="h-11 cursor-pointer px-4" onClick={() => handleReviewClaim(clm.id, 'authorize_supervised')}>
                        Autorizar encuentro supervisado
                      </Button>
                      <Button variant="outline" className="h-11 cursor-pointer px-4" onClick={() => handleReviewClaim(clm.id, 'more_proof_needed')}>
                        Pedir más pruebas
                      </Button>
                      <Button variant="ghost" className="h-11 cursor-pointer px-4" onClick={() => handleReviewClaim(clm.id, 'reject')}>
                        Rechazar
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
