import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  MapPin,
  MessageSquare,
  QrCode,
  Route as RouteIcon,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { TacticalRoleId } from '../data/tacticalCatalog';
import { ENTITY_SECTOR_LABELS, type DonorOriginOption, type PreviewCenter } from '../types/sitedeck';
import { INFRA_CATEGORY_LABELS, type InfrastructureReport } from './InfrastructureReportsPanel';
import SecureMessagingPanel from './SecureMessagingPanel';

export type MapModalSubject =
  | { kind: 'center'; center: PreviewCenter }
  | { kind: 'infra'; report: InfrastructureReport };

interface MapDetailModalProps {
  subject: MapModalSubject | null;
  activeRole: TacticalRoleId;
  donorOrigin: DonorOriginOption;
  onClose: () => void;
  onRequestRoute?: (center: PreviewCenter) => void;
  onOpenQrPoster?: (center: PreviewCenter) => void;
}

export default function MapDetailModal({
  subject,
  activeRole,
  donorOrigin,
  onClose,
  onRequestRoute,
  onOpenQrPoster,
}: MapDetailModalProps) {
  const [tab, setTab] = useState<'details' | 'message'>('details');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    setTab('details');
    setCopiedKey(null);
  }, [subject]);

  useEffect(() => {
    if (!subject) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [subject, onClose]);

  if (!subject) return null;

  const isCenter = subject.kind === 'center';
  const title = isCenter ? subject.center.name : subject.report.title;
  const targetSlug = isCenter ? subject.center.slug : subject.report.folio;
  const lat = isCenter ? subject.center.latitude : subject.report.latitude;
  const lng = isCenter ? subject.center.longitude : subject.report.longitude;
  const province = isCenter ? subject.center.province : subject.report.province;
  const canton = isCenter ? subject.center.canton : subject.report.canton;
  const shareHash = `#ficha-${encodeURIComponent(targetSlug)}`;
  const shareUrl = `${window.location.origin}${window.location.pathname}${shareHash}`;

  const summaryText = isCenter
    ? `${subject.center.name} (${subject.center.canton}, ${subject.center.province}) · ${subject.center.address_line} · Horario: ${subject.center.operating_hours} · Coords: ${lat.toFixed(5)}, ${lng.toFixed(5)} · Enlace: ${shareUrl}`
    : `[${subject.report.folio}] ${INFRA_CATEGORY_LABELS[subject.report.category]} (${subject.report.urgency}) — ${subject.report.title}. ${subject.report.canton}, ${subject.report.province}. Coords: ${lat.toFixed(5)}, ${lng.toFixed(5)}. ${shareUrl}`;

  const jsonPayload = JSON.stringify(
    isCenter
      ? { ...subject.center, public_phone: undefined, share_url: shareUrl }
      : { ...subject.report, share_url: shareUrl },
    null,
    2
  );

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      setCopiedKey(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Ficha detallada: ${title}`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90dvh] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-panel)] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <header className="px-5 sm:px-6 py-4 border-b border-[var(--border-hairline)] flex items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-semibold text-[var(--accent-ink)] inline-flex items-center gap-1.5">
              <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
              <span>
                {isCenter
                  ? `${canton}, ${province}`
                  : `${subject.report.folio} · ${INFRA_CATEGORY_LABELS[subject.report.category]} `}
              </span>
            </p>
            <h2 className="text-xl font-bold text-[var(--ink-primary)] leading-snug">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ficha"
            className="nb-btn grid size-11 place-items-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        {/* Sub-tabs + 1-click Copy strip */}
        <div className="px-5 sm:px-6 py-3 border-b border-[var(--border-hairline)] bg-[var(--surface-subtle)] flex flex-wrap items-center justify-between gap-3">
          <div role="tablist" className="seg-bar flex items-center gap-1">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'details'}
              onClick={() => setTab('details')}
              className={`min-h-11 px-4 text-sm font-semibold rounded-md cursor-pointer ${
                tab === 'details' ? 'seg-btn-active' : 'seg-btn-idle'
              }`}
            >
              Datos
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'message'}
              onClick={() => setTab('message')}
              className={`min-h-11 px-4 text-sm font-semibold rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
                tab === 'message' ? 'seg-btn-active' : 'seg-btn-idle'
              }`}
            >
              <MessageSquare className="size-4" aria-hidden="true" />
              Escribir un mensaje
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6 text-base">
          {tab === 'message' ? (
            <SecureMessagingPanel activeRole={activeRole} targetSlug={targetSlug} targetName={title} />
          ) : isCenter ? (
            <>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 border-b border-[var(--border-hairline)] pb-4">
                <div>
                  <dt className="text-[var(--ink-secondary)]">Estado</dt>
                  <dd className="font-semibold text-[var(--ink-primary)] mt-0.5 capitalize">{subject.center.operational_status.replace(/_/g, ' ')}</dd>
                </div>
                <div>
                  <dt className="text-[var(--ink-secondary)]">Capacidad</dt>
                  <dd className="font-semibold text-[var(--ink-primary)] mt-0.5 capitalize">{subject.center.capacity_level}</dd>
                </div>
                <div>
                  <dt className="text-[var(--ink-secondary)]">Dirección</dt>
                  <dd className="text-[var(--ink-primary)] mt-0.5">{subject.center.address_line}</dd>
                </div>
                <div>
                  <dt className="text-[var(--ink-secondary)]">Horario</dt>
                  <dd className="text-[var(--ink-primary)] mt-0.5">{subject.center.operating_hours}</dd>
                </div>
                <div>
                  <dt className="text-[var(--ink-secondary)]">Punto en el mapa</dt>
                  <dd className="text-[var(--ink-primary)] mt-0.5">{lat.toFixed(5)}, {lng.toFixed(5)}</dd>
                </div>
                <div>
                  <dt className="text-[var(--ink-secondary)]">Contacto</dt>
                  <dd className="mt-0.5">
                    <button type="button" onClick={() => setTab('message')} className="text-[var(--accent-ink)] font-medium underline underline-offset-2 cursor-pointer">
                      Escribir un mensaje al centro
                    </button>
                  </dd>
                </div>
              </dl>

              <div className="flex flex-wrap gap-2">
                {onRequestRoute && (
                  <button
                    type="button"
                    onClick={() => {
                      onRequestRoute(subject.center);
                      onClose();
                    }}
                    className="nb-btn nb-btn-primary min-h-11 px-4 text-sm inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RouteIcon className="size-4" aria-hidden="true" />
                    Ver la ruta en el mapa
                  </button>
                )}
                <a
                  href={`https://www.google.com/maps/dir/?api=1&origin=${donorOrigin.lat},${donorOrigin.lng}&destination=${lat},${lng}&travelmode=driving`}
                  target="_blank"
                  rel="noreferrer"
                  className="nb-btn min-h-11 px-4 text-sm inline-flex items-center gap-1.5"
                >
                  <MapPin className="size-4" aria-hidden="true" />
                  Abrir en Google Maps
                </a>
                {onOpenQrPoster && (
                  <button
                    type="button"
                    onClick={() => onOpenQrPoster(subject.center)}
                    className="nb-btn nb-btn-soft min-h-11 px-4 text-sm inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <QrCode className="size-4" aria-hidden="true" />
                    Imprimir cartel con QR
                  </button>
                )}
                {subject.center.official_source_url && (
                  <a
                    href={subject.center.official_source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="nb-btn min-h-11 px-4 text-sm inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="size-4" aria-hidden="true" />
                    Ver {subject.center.source_label || 'PDF oficial MTDH 2026'}
                  </a>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="text-lg font-bold text-[var(--ink-primary)]">Qué piden</h3>
                <ul className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
                  {subject.center.needs.map((n) => (
                    <li key={`${n.category}-${n.item_name}`} className="py-2.5">
                      <p className="font-semibold text-[var(--ink-primary)]">{n.item_name}</p>
                      <p className="text-sm text-[var(--ink-secondary)]">Urgencia {n.urgency}. {n.quantity_needed}</p>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="text-lg font-bold text-[var(--ink-primary)]">Novedades</h3>
                <ul className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
                  {subject.center.updates.map((u, idx) => (
                    <li key={idx} className="py-2.5 space-y-0.5">
                      <p className="text-[var(--ink-secondary)]">{u.type}. {Number.isNaN(Date.parse(u.time)) ? u.time : new Date(u.time).toLocaleDateString('es-EC', { day: 'numeric', month: 'long' })}</p>
                      <p className="text-[var(--ink-primary)] leading-relaxed">{u.message}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          ) : (
            <>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 border-b border-[var(--border-hairline)] pb-4">
                <div>
                  <dt className="text-[var(--ink-secondary)]">Categoría</dt>
                  <dd className="font-semibold text-[var(--ink-primary)] mt-0.5">{INFRA_CATEGORY_LABELS[subject.report.category]}</dd>
                </div>
                <div>
                  <dt className="text-[var(--ink-secondary)]">Estado de atención</dt>
                  <dd className="font-semibold text-[var(--ink-primary)] mt-0.5 capitalize">{subject.report.status.replace(/_/g, ' ')}</dd>
                </div>
                <div>
                  <dt className="text-[var(--ink-secondary)]">Ubicación</dt>
                  <dd className="text-[var(--ink-primary)] mt-0.5">{subject.report.canton}, {subject.report.province}</dd>
                </div>
                <div>
                  <dt className="text-[var(--ink-secondary)]">Punto en el mapa</dt>
                  <dd className="text-[var(--ink-primary)] mt-0.5">{lat.toFixed(5)}, {lng.toFixed(5)}</dd>
                </div>
                <div>
                  <dt className="text-[var(--ink-secondary)]">Quién lo atiende</dt>
                  <dd className="text-[var(--ink-primary)] mt-0.5">{subject.report.assigned_entity || 'Nadie asignado todavía'}</dd>
                </div>
                <div>
                  <dt className="text-[var(--ink-secondary)]">Cómo llegó</dt>
                  <dd className="text-[var(--ink-primary)] mt-0.5">{subject.report.source_mode === 'online' ? 'Enviado con internet' : 'Guardado sin señal y enviado después'}</dd>
                </div>
              </dl>

              <div className="space-y-1.5">
                <h3 className="text-lg font-bold text-[var(--ink-primary)]">Qué pasó</h3>
                <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">{subject.report.description}</p>
              </div>

              {subject.report.evidence_url && (
                <div className="surface-tinted p-3.5 rounded-lg flex flex-wrap items-center justify-between gap-2">
                  <span>Hay una fuente o foto de este reporte</span>
                  <a href={subject.report.evidence_url} target="_blank" rel="noreferrer" className="underline font-semibold">
                    Verla
                  </a>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="nb-btn min-h-11 px-4 text-sm inline-flex items-center gap-1.5"
                >
                  <MapPin className="size-4" aria-hidden="true" />
                  Abrir en Google Maps
                </a>
                <button type="button" onClick={() => setTab('message')} className="nb-btn nb-btn-soft min-h-11 px-4 text-sm inline-flex items-center gap-1.5 cursor-pointer">
                  <MessageSquare className="size-4" aria-hidden="true" />
                  Escribir un mensaje
                </button>
              </div>

              <div className="space-y-2">
                <h3 className="text-lg font-bold text-[var(--ink-primary)]">Historial de actualizaciones</h3>
                <ul className="divide-y divide-[var(--border-hairline)] border-t border-[var(--border-hairline)]">
                  {subject.report.history.map((h, idx) => (
                    <li key={idx} className="py-2.5 space-y-0.5">
                      <p className="text-[var(--ink-secondary)]">
                        {h.status} · {h.actor_role} · {new Date(h.timestamp).toLocaleString('es-EC', { dateStyle: 'short', timeStyle: 'short' })}
                      </p>
                      <p className="text-[var(--ink-primary)]">{h.note}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
          {tab === 'details' && (
            <details>
              <summary className="flex min-h-11 w-fit cursor-pointer items-center font-semibold text-[var(--ink-primary)] underline underline-offset-4">
                Copiar o compartir estos datos
              </summary>
              <div className="flex flex-wrap items-center gap-1.5">
                <button type="button" onClick={() => void copyText('coords', `${lat.toFixed(5)}, ${lng.toFixed(5)}`)} className="nb-btn min-h-11 px-4 text-sm inline-flex items-center gap-1 cursor-pointer">
                  {copiedKey === 'coords' ? <Check className="size-4 text-[var(--accent)]" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                  {copiedKey === 'coords' ? 'Coordenadas copiadas' : 'Coordenadas'}
                </button>
                <button type="button" onClick={() => void copyText('summary', summaryText)} className="nb-btn min-h-11 px-4 text-sm inline-flex items-center gap-1 cursor-pointer">
                  {copiedKey === 'summary' ? <Check className="size-4 text-[var(--accent)]" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                  {copiedKey === 'summary' ? 'Resumen copiado' : 'Resumen'}
                </button>
                <button type="button" onClick={() => void copyText('link', shareUrl)} className="nb-btn min-h-11 px-4 text-sm inline-flex items-center gap-1 cursor-pointer">
                  {copiedKey === 'link' ? <Check className="size-4 text-[var(--accent)]" aria-hidden="true" /> : <Link2 className="size-4" aria-hidden="true" />}
                  {copiedKey === 'link' ? 'Enlace copiado' : 'Enlace'}
                </button>
                <button type="button" onClick={() => void copyText('json', jsonPayload)} className="nb-btn min-h-11 px-4 text-sm inline-flex items-center gap-1 cursor-pointer">
                  {copiedKey === 'json' ? <Check className="size-4 text-[var(--accent)]" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                  {copiedKey === 'json' ? 'JSON copiado' : 'JSON'}
                </button>
              </div>
            </details>
          )}
        </div>
      </div>
    </div>
  );
}
