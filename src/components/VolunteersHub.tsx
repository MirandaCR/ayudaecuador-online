import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { CloudOff, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { curatorAuthHeaders } from '../lib/curatorSession';
import type { TacticalRoleId } from '../data/tacticalCatalog';
import { ECUADOR_PROVINCES, type PreviewCenter } from '../types/sitedeck';
import { CHIP, FIELD, HINT, LABEL, PICTURE_OPTION, TEXTAREA } from '../lib/formStyles';
import WorkerClientHub from './WorkerClientHub';
import Pictogram, { type PictogramName } from './illustrations/Pictogram';
import ListSkeleton from './shell/ListSkeleton';
import Notice from './shell/Notice';
import PageIntro from './shell/PageIntro';
import PillTabs from './shell/PillTabs';

type VolunteerSubTab = 'log' | 'register' | 'directory' | 'worker';

type VolunteerSkill =
  | 'logistica'
  | 'primeros_auxilios'
  | 'rescate'
  | 'transporte'
  | 'soporte_ti'
  | 'comunicacion'
  | 'verificacion'
  | 'veterinaria'
  | 'salud_mental'
  | 'cocina_albergue';

type VolunteerAvailability = 'inmediata' | 'fines_de_semana' | 'turnos_nocturnos' | 'remoto';

type ActivityCategory =
  | 'entrega_insumos'
  | 'registro_centro'
  | 'apoyo_medico'
  | 'rescate_apoyo'
  | 'verificacion_campo'
  | 'soporte_tecnico'
  | 'traslado'
  | 'tarea_equipo_voluntario'
  | 'otro';

interface PublicVolunteerProfile {
  id: string;
  code: string;
  display_name: string;
  province: string;
  canton: string;
  skills: VolunteerSkill[];
  availability: VolunteerAvailability;
  organization: string;
  registered_at: string;
  verified_hours: number;
  activities_count: number;
}

interface VolunteerActivityRecord {
  id: string;
  folio: string;
  chain_index?: number;
  volunteer_code: string;
  volunteer_display_name: string;
  worker_kind?: string;
  province: string;
  center_slug: string | null;
  category: ActivityCategory;
  summary: string;
  hours: number;
  status: 'pendiente_verificacion' | 'verificado' | 'rechazado';
  evidence_sha256: string | null;
  receipt_hash?: string;
  possible_duplicate_of_folio?: string | null;
  source_mode: 'online' | 'offline_sync';
  client_created_at: string;
  synced_at: string;
  verified_by_role: string | null;
  verified_note: string | null;
}

interface VolunteerSummary {
  total_volunteers: number;
  total_activities: number;
  verified_hours: number;
  provinces_covered: number;
}

interface QueuedVolunteerAction {
  idempotency_key: string;
  kind: 'register' | 'activity';
  created_at: string;
  payload: Record<string, unknown>;
  label: string;
}

const OFFLINE_QUEUE_KEY = 'ayudaec_offline_volunteer_queue';
const LAST_CODE_KEY = 'ayudaec_my_volunteer_code';
const VERIFIER_ROLES = new Set<TacticalRoleId>([
  'coordinator',
  'center_admin',
  'super_admin',
  'official_media',
]);

const SKILL_OPTIONS: Array<{ id: VolunteerSkill; label: string; picture: PictogramName }> = [
  { id: 'logistica', label: 'Clasificar y cargar', picture: 'donacion' },
  { id: 'primeros_auxilios', label: 'Primeros auxilios', picture: 'medicina' },
  { id: 'rescate', label: 'Rescate', picture: 'salvavidas' },
  { id: 'transporte', label: 'Transporte', picture: 'camioneta' },
  { id: 'soporte_ti', label: 'Computación y datos', picture: 'monitoreo' },
  { id: 'comunicacion', label: 'Radio y comunicación', picture: 'radio' },
  { id: 'verificacion', label: 'Verificar noticias', picture: 'lupa' },
  { id: 'veterinaria', label: 'Cuidar animales', picture: 'mascota' },
  { id: 'salud_mental', label: 'Acompañar y escuchar', picture: 'apoyo' },
  { id: 'cocina_albergue', label: 'Cocina y albergues', picture: 'olla' },
];

const AVAILABILITY_LABELS: Record<VolunteerAvailability, string> = {
  inmediata: 'Ahora mismo',
  fines_de_semana: 'Fines de semana',
  turnos_nocturnos: 'En la noche',
  remoto: 'Desde casa',
};

const ACTIVITY_OPTIONS: Array<{ id: ActivityCategory; label: string }> = [
  { id: 'entrega_insumos', label: 'Entrega de insumos' },
  { id: 'registro_centro', label: 'Datos de un centro' },
  { id: 'apoyo_medico', label: 'Apoyo médico' },
  { id: 'rescate_apoyo', label: 'Apoyo a rescate' },
  { id: 'verificacion_campo', label: 'Verificar en el lugar' },
  { id: 'soporte_tecnico', label: 'Computación y mapas' },
  { id: 'tarea_equipo_voluntario', label: 'Ayuda desde casa' },
  { id: 'traslado', label: 'Traslado de carga' },
  { id: 'otro', label: 'Otra actividad' },
];

const ACTIVITY_LABEL_MAP = Object.fromEntries(
  ACTIVITY_OPTIONS.map((a) => [a.id, a.label])
) as Record<ActivityCategory, string>;

const SKILL_LABEL_MAP = Object.fromEntries(
  SKILL_OPTIONS.map((s) => [s.id, s.label])
) as Record<VolunteerSkill, string>;

const ACTIVITY_STATUS: Record<VolunteerActivityRecord['status'], string> = {
  pendiente_verificacion: 'por revisar',
  verificado: 'validadas',
  rechazado: 'rechazadas',
};

function makeIdempotencyKey(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${rand}`;
}

function readQueue(): QueuedVolunteerAction[] {
  try {
    const raw = window.localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveQueue(items: QueuedVolunteerAction[]): void {
  try {
    window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function readSavedCode(): string {
  try {
    return window.localStorage.getItem(LAST_CODE_KEY) || '';
  } catch {
    return '';
  }
}

function persistSavedCode(code: string): void {
  try {
    window.localStorage.setItem(LAST_CODE_KEY, code);
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function formatDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('es-EC', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

interface VolunteersHubProps {
  activeRole: TacticalRoleId;
  centers: PreviewCenter[];
  initialSubTab?: VolunteerSubTab;
}

export default function VolunteersHub({
  activeRole,
  centers,
  initialSubTab = 'register',
}: VolunteersHubProps) {
  const [subTab, setSubTab] = useState<VolunteerSubTab>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [queue, setQueue] = useState<QueuedVolunteerAction[]>(() =>
    typeof window === 'undefined' ? [] : readQueue()
  );
  const [volunteers, setVolunteers] = useState<PublicVolunteerProfile[]>([]);
  const [activities, setActivities] = useState<VolunteerActivityRecord[]>([]);
  const [summary, setSummary] = useState<VolunteerSummary>({
    total_volunteers: 0,
    total_activities: 0,
    verified_hours: 0,
    provinces_covered: 0,
  });
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'info' | 'error'; text: string } | null>(null);
  const [filterProvince, setFilterProvince] = useState('');
  const [filterSkill, setFilterSkill] = useState('');
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  // Registration form
  const [fullName, setFullName] = useState('');
  const [regProvince, setRegProvince] = useState('');
  const [regCanton, setRegCanton] = useState('');
  const [regOrg, setRegOrg] = useState('');
  const [regAvailability, setRegAvailability] = useState<VolunteerAvailability>('inmediata');
  const [regContact, setRegContact] = useState('');
  const [regSkills, setRegSkills] = useState<VolunteerSkill[]>([]);
  const [registeredCode, setRegisteredCode] = useState('');
  const resultRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (registeredCode) resultRef.current?.focus();
  }, [registeredCode]);
  const [submittingReg, setSubmittingReg] = useState(false);

  // Activity log form
  const [actCode, setActCode] = useState<string>(() =>
    typeof window === 'undefined' ? '' : readSavedCode()
  );
  const [actName, setActName] = useState('');
  const [actProvince, setActProvince] = useState('');
  const [actCenterSlug, setActCenterSlug] = useState('');
  const [actCategory, setActCategory] = useState<ActivityCategory>('entrega_insumos');
  const [actHours, setActHours] = useState('2');
  const [actSummary, setActSummary] = useState('');
  const [actHash, setActHash] = useState('');
  const [submittingAct, setSubmittingAct] = useState(false);

  const canVerify = VERIFIER_ROLES.has(activeRole);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const volParams = new URLSearchParams();
      if (filterProvince) volParams.set('province', filterProvince);
      if (filterSkill) volParams.set('skill', filterSkill);

      const actParams = new URLSearchParams();
      if (filterProvince) actParams.set('province', filterProvince);

      const [volRes, actRes] = await Promise.all([
        fetch(`/api/v1/volunteers?${volParams.toString()}`),
        fetch(`/api/v1/volunteers/activities?${actParams.toString()}`),
      ]);

      if (volRes.ok) {
        const volData = (await volRes.json()) as {
          volunteers?: PublicVolunteerProfile[];
          summary?: VolunteerSummary;
        };
        setVolunteers(Array.isArray(volData.volunteers) ? volData.volunteers : []);
        if (volData.summary) setSummary(volData.summary);
      }
      if (actRes.ok) {
        const actData = (await actRes.json()) as {
          activities?: VolunteerActivityRecord[];
          summary?: VolunteerSummary;
        };
        setActivities(Array.isArray(actData.activities) ? actData.activities : []);
        if (actData.summary) setSummary(actData.summary);
      }
    } catch {
      setNotice({
        kind: 'info',
        text: 'No se pudo cargar la información. Igual puedes llenar los formularios: se enviarán cuando vuelva la señal.',
      });
    } finally {
      setLoading(false);
    }
  }, [filterProvince, filterSkill]);

  const flushQueue = useCallback(
    async (silentIfEmpty = false) => {
      const pending = readQueue();
      if (pending.length === 0) {
        if (!silentIfEmpty) {
          setNotice({ kind: 'info', text: 'No hay registros pendientes por sincronizar.' });
        }
        return;
      }

      setSyncing(true);
      const remaining: QueuedVolunteerAction[] = [];
      let syncedCount = 0;

      for (const item of pending) {
        const endpoint =
          item.kind === 'register' ? '/api/v1/volunteers' : '/api/v1/volunteers/activities';
        try {
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Idempotency-Key': item.idempotency_key,
            },
            body: JSON.stringify(item.payload),
          });
          if (res.ok) {
            syncedCount += 1;
            if (item.kind === 'register') {
              const data = (await res.json()) as { volunteer?: PublicVolunteerProfile };
              if (data.volunteer?.code) {
                setActCode(data.volunteer.code);
                persistSavedCode(data.volunteer.code);
              }
            }
          } else if (res.status >= 500) {
            remaining.push(item);
          } else {
            // Permanent validation error: drop and notify
            setNotice({
              kind: 'error',
              text: `Un registro en cola (${item.label}) fue rechazado por validación del servidor.`,
            });
          }
        } catch {
          remaining.push(item);
        }
      }

      saveQueue(remaining);
      setQueue(remaining);
      setSyncing(false);

      if (syncedCount > 0) {
        setNotice({
          kind: 'ok',
          text:
            remaining.length === 0
              ? `Sincronización completa: ${syncedCount} ${syncedCount === 1 ? 'registro enviado' : 'registros enviados'} sin duplicados.`
              : `Se enviaron ${syncedCount} registros; quedan ${remaining.length} en cola esperando conexión.`,
        });
        void loadData();
      } else if (remaining.length > 0 && !silentIfEmpty) {
        setNotice({
          kind: 'info',
          text: `Aún no hay respuesta del servidor. Tus ${remaining.length} registros siguen seguros en este navegador.`,
        });
      }
    },
    [loadData]
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      void flushQueue(true);
    };
    const onOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [flushQueue]);

  const toggleSkill = (skill: VolunteerSkill) => {
    setRegSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]
    );
  };

  const enqueueOffline = (item: QueuedVolunteerAction) => {
    const next = [...readQueue(), item];
    saveQueue(next);
    setQueue(next);
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);

    if (fullName.trim().length < 3) {
      setNotice({ kind: 'error', text: 'Ingresa tu nombre y apellido o alias (mínimo 3 caracteres).' });
      return;
    }
    if (regContact.trim().length < 5) {
      setNotice({
        kind: 'error',
        text: 'Indica un contacto privado (correo o teléfono) para coordinación. No se publica en abierto.',
      });
      return;
    }

    const idempotencyKey = makeIdempotencyKey('vol');
    const createdAt = new Date().toISOString();
    const payload = {
      full_name: fullName.trim(),
      province: regProvince,
      canton: regCanton.trim() || regProvince,
      organization: regOrg.trim() || 'Independiente',
      availability: regAvailability,
      skills: regSkills,
      private_contact: regContact.trim(),
      idempotency_key: idempotencyKey,
      offline_created_at: createdAt,
    };

    setSubmittingReg(true);
    try {
      if (!isOnline) {
        enqueueOffline({
          idempotency_key: idempotencyKey,
          kind: 'register',
          created_at: createdAt,
          payload,
          label: `Alta voluntario (${fullName.trim()})`,
        });
        setFullName('');
        setRegContact('');
        setRegCanton('');
        setNotice({
          kind: 'info',
          text: 'Guardado sin conexión en este navegador. Se enviará automáticamente cuando vuelva internet.',
        });
        return;
      }

      const res = await fetch('/api/v1/volunteers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        volunteer?: PublicVolunteerProfile;
        message?: string;
        error?: string;
      };

      if (!res.ok) {
        setNotice({ kind: 'error', text: data.error || 'No se pudo completar el registro.' });
        return;
      }

      if (data.volunteer?.code) {
        setActCode(data.volunteer.code);
        persistSavedCode(data.volunteer.code);
      }
      setFullName('');
      setRegContact('');
      setRegCanton('');
      if (data.volunteer?.code) setRegisteredCode(data.volunteer.code);
      else setNotice({ kind: 'ok', text: data.message || 'Inscripción confirmada.' });
      void loadData();
    } catch {
      enqueueOffline({
        idempotency_key: idempotencyKey,
        kind: 'register',
        created_at: createdAt,
        payload,
        label: `Alta voluntario (${fullName.trim()})`,
      });
      setNotice({
        kind: 'info',
        text: 'No hubo respuesta. Tu inscripción quedó guardada en este dispositivo y se enviará al volver la señal.',
      });
    } finally {
      setSubmittingReg(false);
    }
  };

  const handleLogActivity = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);

    if (actCode.trim().length < 3) {
      setNotice({
        kind: 'error',
        text: 'Ingresa tu código de voluntario (ej. VOL-EC-2026-XXXX) o alias.',
      });
      return;
    }
    if (actSummary.trim().length < 10) {
      setNotice({
        kind: 'error',
        text: 'Describe brevemente la actividad realizada (mínimo 10 caracteres).',
      });
      return;
    }

    const idempotencyKey = makeIdempotencyKey('act');
    const createdAt = new Date().toISOString();
    const parsedHours = Number.parseFloat(actHours);
    const payload = {
      volunteer_code: actCode.trim().toUpperCase(),
      volunteer_display_name: actName.trim() || undefined,
      province: actProvince,
      center_slug: actCenterSlug || null,
      category: actCategory,
      hours: Number.isFinite(parsedHours) ? parsedHours : 1,
      summary: actSummary.trim(),
      evidence_sha256: actHash.trim() || null,
      source_mode: isOnline ? 'online' : 'offline_sync',
      idempotency_key: idempotencyKey,
      client_created_at: createdAt,
    };

    setSubmittingAct(true);
    try {
      if (!isOnline) {
        enqueueOffline({
          idempotency_key: idempotencyKey,
          kind: 'activity',
          created_at: createdAt,
          payload: { ...payload, source_mode: 'offline_sync' },
          label: `Bitácora (${ACTIVITY_LABEL_MAP[actCategory]})`,
        });
        setActSummary('');
        setActHash('');
        setNotice({
          kind: 'info',
          text: 'Actividad guardada en este dispositivo. Se enviará cuando vuelva internet.',
        });
        return;
      }

      const res = await fetch('/api/v1/volunteers/activities', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        activity?: VolunteerActivityRecord;
        message?: string;
        error?: string;
      };

      if (!res.ok) {
        setNotice({ kind: 'error', text: data.error || 'No se pudo registrar la actividad.' });
        return;
      }

      setActSummary('');
      setActHash('');
      persistSavedCode(actCode.trim().toUpperCase());
      setNotice({
        kind: 'ok',
        text: data.activity
          ? `Actividad registrada con folio ${data.activity.folio}. Las horas se suman cuando el equipo la revise.`
          : data.message || 'Actividad registrada.',
      });
      void loadData();
    } catch {
      enqueueOffline({
        idempotency_key: idempotencyKey,
        kind: 'activity',
        created_at: createdAt,
        payload: { ...payload, source_mode: 'offline_sync' },
        label: `Bitácora (${ACTIVITY_LABEL_MAP[actCategory]})`,
      });
      setNotice({
        kind: 'info',
        text: 'No hubo respuesta. La actividad quedó guardada en este dispositivo y se enviará al volver la señal.',
      });
    } finally {
      setSubmittingAct(false);
    }
  };

  const handleVerifyActivity = async (id: string, status: 'verificado' | 'rechazado') => {
    setVerifyingId(id);
    try {
      const res = await fetch(`/api/v1/volunteers/activities/${encodeURIComponent(id)}/verify`, {
        method: 'PATCH',
        headers: curatorAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          status,
          note:
            status === 'verificado'
              ? 'Validado en revisión operativa.'
              : 'Rechazado por falta de detalle verificable.',
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setNotice({ kind: 'error', text: data.error || 'No tienes permiso para validar horas.' });
        return;
      }
      setNotice({
        kind: 'ok',
        text:
          status === 'verificado'
            ? 'Actividad marcada como verificada. Las horas se sumaron al resumen.'
            : 'Actividad marcada como rechazada.',
      });
      void loadData();
    } catch {
      setNotice({ kind: 'error', text: 'Error de red al validar la actividad.' });
    } finally {
      setVerifyingId(null);
    }
  };

  const filteredCenters = useMemo(() => {
    return centers.filter((c) => !actProvince || c.province === actProvince);
  }, [centers, actProvince]);

  return (
    <div className="space-y-8">
      <PillTabs
        label="Voluntariado"
        active={subTab}
        onSelect={setSubTab}
        tabs={[
          { id: 'register', label: 'Inscribirme' },
          { id: 'log', label: 'Anotar mis horas' },
          { id: 'worker', label: 'Ayudar desde casa' },
          { id: 'directory', label: 'Quiénes ayudan' },
        ]}
      />

      {(!isOnline || queue.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[var(--task-inform)] p-4 text-base text-[var(--ink-primary)]">
          <p role="status" className="flex items-center gap-3">
            <CloudOff className="size-5 shrink-0" aria-hidden="true" />
            {!isOnline && 'Sin internet. Lo que escribas se guarda en este dispositivo y se envía al volver la señal. '}
            {queue.length > 0 && `${queue.length} ${queue.length === 1 ? 'registro' : 'registros'} por enviar.`}
          </p>
          {isOnline && queue.length > 0 && (
            <Button className="h-11 cursor-pointer px-4" disabled={syncing} onClick={() => void flushQueue(false)}>
              <RefreshCw className={syncing ? 'animate-spin' : ''} aria-hidden="true" />
              Enviar ahora
            </Button>
          )}
        </div>
      )}

      {notice && <Notice tone={notice.kind}>{notice.text}</Notice>}

      {subTab === 'register' && registeredCode && (
        <section aria-labelledby="voluntario-listo">
          <PageIntro
            id="voluntario-listo"
            headingRef={resultRef}
            title="Gracias, ya eres parte del equipo"
            picture="apoyo"
            actions={
              <>
                <Button className="h-12 cursor-pointer px-5 text-[0.9375rem]" onClick={() => setSubTab('log')}>
                  Anotar mis horas
                </Button>
                <Button
                  variant="outline"
                  className="h-12 cursor-pointer px-5 text-[0.9375rem]"
                  onClick={() => setSubTab('worker')}
                >
                  Ayudar desde casa
                </Button>
                <Button
                  variant="ghost"
                  className="h-12 cursor-pointer px-5 text-[0.9375rem]"
                  onClick={() => setRegisteredCode('')}
                >
                  Inscribir a otra persona
                </Button>
              </>
            }
          >
            <p>Este es tu código. Sirve para anotar tus horas y queda guardado en este dispositivo.</p>
            <p className="mt-3 text-2xl font-extrabold tracking-wide text-[var(--ink-primary)]">{registeredCode}</p>
          </PageIntro>
        </section>
      )}

      {subTab === 'register' && !registeredCode && (
        <form onSubmit={handleRegister} className="space-y-10">
          <fieldset>
            <legend className="sr-only">¿Cómo puedes ayudar?</legend>
            <PageIntro title="¿Cómo puedes ayudar?" picture="apoyo">
              Elige una o varias. No hace falta experiencia para casi todas.
            </PageIntro>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {SKILL_OPTIONS.map((skill) => (
                <label key={skill.id} className={PICTURE_OPTION}>
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={regSkills.includes(skill.id)}
                    onChange={() => toggleSkill(skill.id)}
                  />
                  <Pictogram name={skill.picture} className="size-16" />
                  {skill.label}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <div className="space-y-6">
              <h3 className="text-xl font-bold text-[var(--ink-primary)]">Tus datos</h3>
              <div className="grid gap-5 sm:grid-cols-2">
                <label className={LABEL}>
                  <span>Nombre y apellido, o un alias</span>
                  <input
                    required
                    minLength={3}
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className={FIELD}
                  />
                  <span className={HINT}>Se publica solo tu primer nombre y una inicial.</span>
                </label>
                <label className={LABEL}>
                  <span>Correo o WhatsApp</span>
                  <input
                    required
                    minLength={5}
                    value={regContact}
                    onChange={(e) => setRegContact(e.target.value)}
                    className={FIELD}
                  />
                  <span className={HINT}>No se publica.</span>
                </label>
                <label className={LABEL}>
                  <span>Provincia donde puedes ayudar</span>
                  <select required value={regProvince} onChange={(e) => setRegProvince(e.target.value)} className={FIELD}>
                    <option value="">Elige una provincia</option>
                    {ECUADOR_PROVINCES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={LABEL}>
                  <span>Cantón o sector (opcional)</span>
                  <input value={regCanton} onChange={(e) => setRegCanton(e.target.value)} className={FIELD} />
                </label>
              </div>

              <fieldset>
                <legend className="text-sm font-semibold text-[var(--ink-primary)]">¿Cuándo puedes?</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(Object.keys(AVAILABILITY_LABELS) as VolunteerAvailability[]).map((key) => (
                    <label key={key} className={CHIP}>
                      <input
                        type="radio"
                        name="disponibilidad"
                        className="sr-only"
                        checked={regAvailability === key}
                        onChange={() => setRegAvailability(key)}
                      />
                      {AVAILABILITY_LABELS[key]}
                    </label>
                  ))}
                </div>
              </fieldset>

              <label className={LABEL}>
                <span>Brigada, universidad u organización (opcional)</span>
                <input value={regOrg} onChange={(e) => setRegOrg(e.target.value)} className={FIELD} />
              </label>

              <Button
                type="submit"
                className="h-13 cursor-pointer rounded-xl px-6 text-base font-semibold"
                disabled={submittingReg || regSkills.length === 0}
              >
                {submittingReg ? 'Guardando…' : 'Inscribirme'}
              </Button>
              {regSkills.length === 0 && (
                <p className="text-sm text-[var(--ink-secondary)]">Elige arriba al menos una forma de ayudar.</p>
              )}
            </div>

            <div className="rounded-2xl bg-[var(--task-help)] p-6 text-[var(--ink-primary)]">
              <h3 className="text-lg font-bold">Antes de salir a ayudar</h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-base leading-relaxed">
                <li>Inscribirte no es un permiso para entrar a zonas de riesgo. Sigue lo que indiquen las autoridades.</li>
                <li>Lleva agua, botas y tu documento. Avisa a alguien a dónde vas.</li>
                <li>
                  Si ves a alguien en peligro, llama al{' '}
                  <a href="tel:911" className="font-bold underline underline-offset-4">
                    911
                  </a>
                  .
                </li>
              </ul>
            </div>
          </div>
        </form>
      )}

      {subTab === 'log' && (
        <div className="space-y-12">
          <form onSubmit={handleLogActivity} className="space-y-6">
            <PageIntro title="Anota lo que hiciste" picture="camioneta">
              Una persona del equipo revisa cada actividad antes de sumar las horas.
            </PageIntro>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              <label className={LABEL}>
                <span>Tu código de voluntario</span>
                <input
                  required
                  value={actCode}
                  onChange={(e) => setActCode(e.target.value)}
                  placeholder="VOL-EC-2026-XXXX"
                  className={FIELD}
                />
              </label>
              <label className={LABEL}>
                <span>¿Qué hiciste?</span>
                <select
                  value={actCategory}
                  onChange={(e) => setActCategory(e.target.value as ActivityCategory)}
                  className={FIELD}
                >
                  {ACTIVITY_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className={LABEL}>
                <span>¿Cuántas horas?</span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.25"
                  min="0.25"
                  max="24"
                  required
                  value={actHours}
                  onChange={(e) => setActHours(e.target.value)}
                  className={`${FIELD} tabular-nums`}
                />
              </label>
              <label className={LABEL}>
                <span>Provincia</span>
                <select
                  required
                  value={actProvince}
                  onChange={(e) => {
                    setActProvince(e.target.value);
                    setActCenterSlug('');
                  }}
                  className={FIELD}
                >
                  <option value="">Elige una provincia</option>
                  {ECUADOR_PROVINCES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>
              <label className={LABEL}>
                <span>Centro (opcional)</span>
                <select value={actCenterSlug} onChange={(e) => setActCenterSlug(e.target.value)} className={FIELD}>
                  <option value="">Fue en otro lugar</option>
                  {filteredCenters.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className={LABEL}>
                <span>Nombre para mostrar (opcional)</span>
                <input value={actName} onChange={(e) => setActName(e.target.value)} className={FIELD} />
              </label>
            </div>

            <label className={LABEL}>
              <span>Cuéntalo en una o dos frases</span>
              <textarea
                required
                minLength={10}
                rows={3}
                value={actSummary}
                onChange={(e) => setActSummary(e.target.value)}
                className={TEXTAREA}
              />
              <span className={HINT}>Es público. No escribas nombres, teléfonos ni cédulas de otras personas.</span>
            </label>

            <details className="text-sm text-[var(--ink-secondary)]">
              <summary className="flex min-h-11 w-fit cursor-pointer items-center font-semibold underline underline-offset-4">
                Agregar la huella de una foto o acta
              </summary>
              <label className={`mt-2 max-w-xl ${LABEL}`}>
                <span>Huella SHA-256</span>
                <input value={actHash} onChange={(e) => setActHash(e.target.value)} className={`${FIELD} font-mono`} />
              </label>
            </details>

            <Button
              type="submit"
              className="h-13 cursor-pointer rounded-xl px-6 text-base font-semibold"
              disabled={submittingAct}
            >
              {submittingAct ? 'Guardando…' : 'Guardar actividad'}
            </Button>
          </form>

          <section aria-labelledby="actividades-recientes">
            <h3 id="actividades-recientes" className="text-xl font-bold text-[var(--ink-primary)]">
              Actividades recientes
            </h3>
            {loading ? (
              <ListSkeleton
                label="Cargando actividades"
                className="mt-4 space-y-3"
                rowClassName="rounded-2xl bg-[var(--surface-panel)] p-5 space-y-3"
              />
            ) : activities.length === 0 ? (
              <p className="mt-3 text-base text-[var(--ink-secondary)]">
                Todavía no hay actividades. La tuya puede ser la primera.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-[var(--border-hairline)] rounded-2xl bg-[var(--surface-panel)] px-5">
                {activities.map((act) => (
                  <li key={act.id} className="space-y-2 py-5">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <h4 className="text-base font-bold text-[var(--ink-primary)]">
                        {ACTIVITY_LABEL_MAP[act.category] || act.category}, {act.province}
                      </h4>
                      <p className="text-sm font-semibold text-[var(--ink-primary)]">
                        <span className="tabular-nums">{act.hours} h</span>, {ACTIVITY_STATUS[act.status]}
                      </p>
                    </div>
                    <p className="max-w-prose text-base leading-relaxed text-[var(--ink-secondary)]">{act.summary}</p>
                    <p className="text-sm text-[var(--ink-secondary)]">
                      {act.volunteer_display_name},{' '}
                      <time dateTime={act.client_created_at}>{formatDateTime(act.client_created_at)}</time>. Folio {act.folio}
                    </p>
                    {act.possible_duplicate_of_folio && (
                      <p className="text-sm font-semibold text-[var(--alert-orange)]">
                        Se parece a la actividad {act.possible_duplicate_of_folio}
                      </p>
                    )}
                    {canVerify && act.status === 'pendiente_verificacion' && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button
                          className="h-11 cursor-pointer px-4"
                          disabled={verifyingId === act.id}
                          onClick={() => void handleVerifyActivity(act.id, 'verificado')}
                        >
                          Validar horas
                        </Button>
                        <Button
                          variant="outline"
                          className="h-11 cursor-pointer px-4"
                          disabled={verifyingId === act.id}
                          onClick={() => void handleVerifyActivity(act.id, 'rechazado')}
                        >
                          Rechazar
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {subTab === 'directory' && (
        <section aria-labelledby="quienes-ayudan" className="space-y-6">
          <PageIntro id="quienes-ayudan" title="Quiénes ayudan" picture="apoyo">
            {summary.total_volunteers === 0
              ? 'Aquí aparecerán las personas inscritas, sin teléfono ni correo.'
              : `${summary.total_volunteers} ${summary.total_volunteers === 1 ? 'persona inscrita' : 'personas inscritas'} y ${summary.verified_hours} horas validadas. Nunca publicamos su teléfono ni su correo.`}
          </PageIntro>
          <div className="grid gap-4 sm:max-w-2xl sm:grid-cols-2">
            <label className={LABEL}>
              <span>Provincia</span>
              <select value={filterProvince} onChange={(e) => setFilterProvince(e.target.value)} className={FIELD}>
                <option value="">Todas</option>
                {ECUADOR_PROVINCES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            <label className={LABEL}>
              <span>Forma de ayudar</span>
              <select value={filterSkill} onChange={(e) => setFilterSkill(e.target.value)} className={FIELD}>
                <option value="">Todas</option>
                {SKILL_OPTIONS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {loading ? (
            <ListSkeleton
              label="Cargando voluntarios"
              className="cq-grid-cards"
              rowClassName="rounded-2xl bg-[var(--surface-panel)] p-5 space-y-3"
            />
          ) : volunteers.length === 0 ? (
            <div className="space-y-4">
              <p className="text-base text-[var(--ink-secondary)]">
                {filterProvince || filterSkill
                  ? 'Nadie se ha inscrito todavía con esos filtros.'
                  : 'Todavía no hay personas inscritas.'}
              </p>
              <Button className="h-12 cursor-pointer px-5 text-[0.9375rem]" onClick={() => setSubTab('register')}>
                Inscribirme
              </Button>
            </div>
          ) : (
            <ul className="cq-grid-cards">
              {volunteers.map((vol) => (
                <li key={vol.id} className="rounded-2xl bg-[var(--surface-panel)] p-5">
                  <div className="flex items-center gap-3">
                    <Pictogram
                      name={SKILL_OPTIONS.find((s) => s.id === vol.skills[0])?.picture ?? 'apoyo'}
                      className="size-12 shrink-0"
                    />
                    <div>
                      <h3 className="text-base font-bold text-[var(--ink-primary)]">{vol.display_name}</h3>
                      <p className="text-sm text-[var(--ink-secondary)]">
                        {vol.canton === vol.province ? vol.province : `${vol.canton}, ${vol.province}`}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-[var(--ink-primary)]">
                    {vol.skills.map((s) => SKILL_LABEL_MAP[s] || s).join(', ')}
                  </p>
                  <p className="mt-1 text-sm text-[var(--ink-secondary)]">
                    {AVAILABILITY_LABELS[vol.availability]}
                    {vol.verified_hours > 0 && `, ${vol.verified_hours} h validadas`}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {subTab === 'worker' && (
        <WorkerClientHub savedVolunteerCode={actCode} onActivityCreated={() => void loadData()} />
      )}
    </div>
  );
}
