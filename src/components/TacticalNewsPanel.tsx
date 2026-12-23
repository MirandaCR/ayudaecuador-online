import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { FIELD, LABEL } from '../lib/formStyles';
import ListSkeleton from './shell/ListSkeleton';
import Notice from './shell/Notice';
import PageIntro from './shell/PageIntro';
import { Check, Copy, ExternalLink, Plus, RefreshCw, Trash2 } from 'lucide-react';
import {
  ECUADOR_PROVINCES,
  EMERGENCY_CATEGORIES,
  FACT_CHECK_VERDICT_LABELS,
  type EmergencyTypeId,
  type IntelligenceFeedEntry,
} from '../types/sitedeck';
import { curatorAuthHeaders } from '../lib/curatorSession';
import type { TacticalRoleId } from '../data/tacticalCatalog';

interface TacticalNewsPanelProps {
  activeRole?: TacticalRoleId;
  onDonateForEmergency: (province: string, emergencyType: EmergencyTypeId) => void;
  onOpenReports: () => void;
  onOpenVerification?: () => void;
}

interface SourceCheck {
  id: string;
  name: string;
  url: string;
  source_group?: 'publico' | 'privado' | 'verificacion';
  status: 'live_rss' | 'unavailable';
  items_count: number;
  builtin: boolean;
}

interface FeedResponse {
  updated_at: string;
  live_rss_count: number;
  validated_emergencies_count: number;
  fact_checks_count: number;
  source_checks: SourceCheck[];
  outbound_rss?: Array<{ id: string; label: string; url: string }>;
  lnd_summary: {
    feed_url: string;
    verified_centers: number;
    critical_needs: number;
    emergency_types_tracked: number;
  };
  entries: IntelligenceFeedEntry[];
}

const DEFAULT_OUTBOUND_RSS = [
  { id: 'all', label: 'Todo el flujo', url: '/api/v1/feeds/all.rss' },
  { id: 'emergencies', label: 'Emergencias validadas', url: '/api/v1/feeds/emergencies.rss' },
  { id: 'factcheck', label: 'Verificaciones', url: '/api/v1/feeds/factcheck.rss' },
  { id: 'needs', label: 'Necesidades críticas', url: '/api/v1/feeds/needs.rss' },
];

const SOURCE_GROUP_LABELS: Record<'publico' | 'privado' | 'verificacion', string> = {
  publico: 'Oficial pública',
  privado: 'Medio privado',
  verificacion: 'Verificación',
};

function sourceBadge(entry: IntelligenceFeedEntry): { label: string; className: string } {
  if (entry.source_kind === 'verificacion_periodistica' && entry.verdict) {
    const tone =
      entry.verdict === 'verificado_real'
        ? 'text-emerald-700'
        : entry.verdict === 'falso_manipulado'
          ? 'text-red-700'
          : 'text-amber-700';
    return { label: FACT_CHECK_VERDICT_LABELS[entry.verdict], className: tone };
  }
  if (entry.source_kind === 'emergencia_validada') {
    const tone =
      entry.alert_level === 'roja'
        ? 'text-red-700'
        : entry.alert_level === 'naranja'
          ? 'text-amber-700'
          : 'text-emerald-700';
    return { label: `Emergencia validada (${entry.alert_level})`, className: tone };
  }
  if (entry.source_status === 'live_rss') {
    if (entry.source_group === 'verificacion') {
      return { label: 'RSS verificación en vivo', className: 'text-amber-700' };
    }
    if (entry.source_group === 'privado') {
      return { label: 'RSS medio privado en vivo', className: 'text-slate-700' };
    }
    return { label: 'RSS oficial pública en vivo', className: 'text-emerald-700' };
  }
  return { label: 'Fuente registrada', className: 'text-slate-600' };
}

export default function TacticalNewsPanel({
  activeRole = 'public',
  onDonateForEmergency,
  onOpenReports,
  onOpenVerification,
}: TacticalNewsPanelProps) {
  const [data, setData] = useState<FeedResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState<string>('');
  const [provinceFilter, setProvinceFilter] = useState('');
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newProvince, setNewProvince] = useState('Ecuador');
  const [newType, setNewType] = useState<EmergencyTypeId>('otra');
  const [sourceMsg, setSourceMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [savingSource, setSavingSource] = useState(false);

  const canManageSources = activeRole === 'official_media' || activeRole === 'super_admin';

  const loadFeeds = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/intelligence/feeds');
      const json = await res.json();
      if (!res.ok) throw new Error('No se pudo consultar el panel de feeds.');
      setData(json as FeedResponse);
    } catch {
      setError('No se pudo actualizar el monitoreo de fuentes RSS en este momento.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFeeds();
  }, [loadFeeds]);

  const provinces = useMemo(() => {
    if (!data) return [];
    return Array.from(new Set(data.entries.map((e) => e.province))).sort();
  }, [data]);

  const filteredEntries = useMemo(() => {
    if (!data) return [];
    return data.entries.filter((entry) => {
      if (kindFilter && entry.source_kind !== kindFilter) return false;
      if (provinceFilter && entry.province !== provinceFilter) return false;
      return true;
    });
  }, [data, kindFilter, provinceFilter]);

  const outboundRss = data?.outbound_rss?.length ? data.outbound_rss : DEFAULT_OUTBOUND_RSS;

  const handleCopyRss = async (relativeUrl: string) => {
    const fullUrl = `${window.location.origin}${relativeUrl}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedUrl(relativeUrl);
      window.setTimeout(() => setCopiedUrl((prev) => (prev === relativeUrl ? null : prev)), 2000);
    } catch {
      setCopiedUrl(null);
    }
  };

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    setSourceMsg(null);
    setSavingSource(true);
    try {
      const res = await fetch('/api/v1/intelligence/rss-sources', {
        method: 'POST',
        headers: curatorAuthHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          name: newName,
          url: newUrl,
          province: newProvince,
          emergency_type: newType,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'No se pudo agregar la fuente RSS.');
      setNewName('');
      setNewUrl('');
      setSourceMsg({ kind: 'ok', text: `Fuente "${json.source.name}" agregada. Actualizando feeds...` });
      await loadFeeds();
    } catch (err) {
      setSourceMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Error agregando RSS.' });
    } finally {
      setSavingSource(false);
    }
  };

  const handleRemoveSource = async (id: string) => {
    setSourceMsg(null);
    try {
      const res = await fetch(`/api/v1/intelligence/rss-sources/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: curatorAuthHeaders({ 'Content-Type': 'application/json' }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'No se pudo eliminar la fuente.');
      setSourceMsg({ kind: 'ok', text: 'Fuente RSS eliminada.' });
      await loadFeeds();
    } catch (err) {
      setSourceMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Error eliminando RSS.' });
    }
  };

  return (
    <div className="space-y-8">
      <PageIntro
        title="Alertas y noticias"
        picture="noticia"
        actions={
          onOpenVerification && (
            <Button variant="outline" className="h-12 cursor-pointer px-5 text-[0.9375rem]" onClick={onOpenVerification}>
              ¿Te llegó una noticia dudosa?
            </Button>
          )
        }
      >
        Boletines oficiales, emergencias validadas y noticias revisadas. Cada una lleva a su fuente.
      </PageIntro>

      <div className="grid gap-3 sm:max-w-3xl sm:grid-cols-[1fr_1fr_auto]">
        <select value={kindFilter} onChange={(e) => setKindFilter(e.target.value)} aria-label="Tipo de noticia" className={FIELD}>
          <option value="">Todo</option>
          <option value="emergencia_validada">Emergencias validadas</option>
          <option value="verificacion_periodistica">Noticias revisadas</option>
          <option value="rss_oficial">Boletines y medios</option>
        </select>
        <select value={provinceFilter} onChange={(e) => setProvinceFilter(e.target.value)} aria-label="Provincia" className={FIELD}>
          <option value="">Todas las provincias</option>
          {provinces.map((p) => (
            <option key={p} value={p}>{p === 'Ecuador' ? 'Todo el país' : p}</option>
          ))}
        </select>
        <Button variant="outline" className="h-12 cursor-pointer px-4" disabled={loading} onClick={loadFeeds}>
          <RefreshCw className={loading ? 'animate-spin' : ''} aria-hidden="true" />
          {loading ? 'Actualizando…' : 'Actualizar'}
        </Button>
      </div>

      {error && <Notice tone="error">{error}</Notice>}

      {loading && !data ? (
        <ListSkeleton label="Consultando las fuentes" className="space-y-3" rowClassName="rounded-2xl bg-[var(--surface-panel)] p-5 space-y-3" rows={4} />
      ) : filteredEntries.length === 0 ? (
        !error && (
          <p role="status" className="text-base text-[var(--ink-secondary)]">
            {kindFilter || provinceFilter ? 'No hay noticias con ese filtro.' : 'Las fuentes no tienen noticias ahora.'}
          </p>
        )
      ) : (
        <ul className="divide-y divide-[var(--border-hairline)] rounded-2xl bg-[var(--surface-panel)] px-5 sm:px-6">
          {filteredEntries.map((entry) => (
            <li key={entry.id} className="space-y-2 py-6">
              <p className="text-sm text-[var(--ink-secondary)]">
                <strong className="text-[var(--ink-primary)]">{sourceBadge(entry).label}</strong>. {entry.source_name},{' '}
                {entry.province === 'Ecuador' ? 'todo el país' : entry.province}. {entry.published_at}
              </p>
              <h3 className="max-w-prose text-xl font-bold leading-snug text-[var(--ink-primary)]">{entry.title}</h3>
              <p className="max-w-prose text-base leading-relaxed text-[var(--ink-secondary)]">{entry.summary}</p>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                {entry.url && (
                  <a
                    href={entry.url}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Ver la fuente: ${entry.title}`}
                    className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[var(--accent-ink)] underline underline-offset-4"
                  >
                    Ver la fuente
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                  </a>
                )}
                {entry.source_kind === 'emergencia_validada' && (
                  <Button
                    className="h-11 cursor-pointer px-4"
                    onClick={() => onDonateForEmergency(entry.province === 'Ecuador' ? '' : entry.province, entry.emergency_type)}
                  >
                    Donar para esta zona
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <details className="space-y-4">
        <summary className="flex min-h-11 w-fit cursor-pointer items-center text-base font-semibold text-[var(--ink-primary)] underline underline-offset-4">
          Recibir estas noticias en otra aplicación (RSS)
        </summary>
        <p className="max-w-prose text-base leading-relaxed text-[var(--ink-secondary)]">
          Copia un enlace y pégalo en tu lector de noticias. No necesitas cuenta ni dar tus datos.
        </p>
        <ul className="divide-y divide-[var(--border-hairline)] rounded-2xl bg-[var(--surface-panel)] px-5">
          {outboundRss.map((feed) => (
            <li key={feed.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
              <a
                href={feed.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center text-base font-semibold text-[var(--ink-primary)] underline underline-offset-4"
              >
                {feed.label}
              </a>
              <Button variant="outline" className="h-11 cursor-pointer px-4" aria-label={`Copiar enlace: ${feed.label}`} onClick={() => handleCopyRss(feed.url)}>
                {copiedUrl === feed.url ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                {copiedUrl === feed.url ? 'Copiado' : 'Copiar enlace'}
              </Button>
            </li>
          ))}
        </ul>
      </details>

      <details className="space-y-4">
        <summary className="flex min-h-11 w-fit cursor-pointer items-center text-base font-semibold text-[var(--ink-primary)] underline underline-offset-4">
          De dónde salen estas noticias
        </summary>
        <ul className="divide-y divide-[var(--border-hairline)] rounded-2xl bg-[var(--surface-panel)] px-5">
          {(data?.source_checks || []).map((src) => (
            <li key={src.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-4">
              <div className="min-w-0">
                <p className="text-base font-semibold text-[var(--ink-primary)]">{src.name}</p>
                <p className="break-all text-sm text-[var(--ink-secondary)]">
                  {src.source_group ? `${SOURCE_GROUP_LABELS[src.source_group]}. ` : ''}
                  {src.url}
                </p>
              </div>
              <div className="flex items-center gap-3 text-sm font-semibold text-[var(--ink-primary)]">
                {src.status === 'live_rss' ? `${src.items_count} noticias` : 'No responde ahora'}
                {!src.builtin && canManageSources && (
                  <Button variant="ghost" size="icon" className="size-11 cursor-pointer" aria-label={`Eliminar fuente ${src.name}`} onClick={() => handleRemoveSource(src.id)}>
                    <Trash2 aria-hidden="true" />
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
        {canManageSources && (
          <form onSubmit={handleAddSource} className="grid items-end gap-4 sm:grid-cols-2">
            <label className={LABEL}>
              <span>Nombre de la fuente</span>
              <input required value={newName} onChange={(e) => setNewName(e.target.value)} className={FIELD} />
            </label>
            <label className={LABEL}>
              <span>Enlace RSS (https)</span>
              <input type="url" required value={newUrl} onChange={(e) => setNewUrl(e.target.value)} placeholder="https://institucion.gob.ec/feed/" className={FIELD} />
            </label>
            <label className={LABEL}>
              <span>Provincia</span>
              <select value={newProvince} onChange={(e) => setNewProvince(e.target.value)} className={FIELD}>
                <option value="Ecuador">Todo el país</option>
                {ECUADOR_PROVINCES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </label>
            <label className={LABEL}>
              <span>Tipo de evento</span>
              <select value={newType} onChange={(e) => setNewType(e.target.value as EmergencyTypeId)} className={FIELD}>
                {EMERGENCY_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </label>
            <Button type="submit" className="h-12 w-fit cursor-pointer px-5" disabled={savingSource}>
              <Plus aria-hidden="true" />
              {savingSource ? 'Guardando…' : 'Agregar fuente'}
            </Button>
          </form>
        )}
        {sourceMsg && <Notice tone={sourceMsg.kind === 'ok' ? 'ok' : 'error'}>{sourceMsg.text}</Notice>}
      </details>
    </div>
  );
}
