import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, LocateFixed, MapPin, Navigation } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useNearMe } from '../../hooks/useNearMe';
import {
  QUANTITY_MAX,
  SUPPLIES,
  deliveryPoints,
  describeDelivery,
  formatDistance,
  isSupply,
  rememberDonation,
  selectedSupplies,
  supplyNames,
  type SupplyCategory,
} from '../../lib/donation';
import { directionsUrl, isOpenNow } from '../../lib/situation';
import {
  ECUADOR_PROVINCES,
  type DonationLot,
  type DonorActorType,
  type NeedCategory,
  type PreviewCenter,
} from '../../types/sitedeck';
import { FIELD } from '../../lib/formStyles';
import { PAGE_HEADING } from '../shell/PageIntro';
import EcuadorMap from '../home/EcuadorMap';
import Pictogram from '../illustrations/Pictogram';
import QrLabel from './QrLabel';

interface DonatePathProps {
  centers: PreviewCenter[];
  initialProvince: string;
  initialCategory: NeedCategory | '';
  onOpenCenter: (slug: string) => void;
  onVolunteer: () => void;
  onTrack: (folio: string) => void;
}

const STEPS = ['Qué llevas', 'Dónde entregarlo', 'Tu etiqueta QR'];
const POINTS_PREVIEW = 4;

const DONORS: { id: DonorActorType; label: string; nameLabel: string }[] = [
  { id: 'persona', label: 'Persona', nameLabel: 'Tu nombre o apodo' },
  { id: 'empresa', label: 'Empresa', nameLabel: 'Nombre de la empresa' },
  { id: 'organizacion', label: 'Organización', nameLabel: 'Nombre de la organización' },
];


export default function DonatePath({
  centers,
  initialProvince,
  initialCategory,
  onOpenCenter,
  onVolunteer,
  onTrack,
}: DonatePathProps) {
  // Quien ya eligió un insumo en la portada empieza por el lugar de entrega.
  const [step, setStep] = useState(isSupply(initialCategory) ? 1 : 0);
  const [chosen, setChosen] = useState<SupplyCategory[]>(isSupply(initialCategory) ? [initialCategory] : []);
  const [province, setProvince] = useState(initialProvince);
  const [showAll, setShowAll] = useState(false);
  const [center, setCenter] = useState<PreviewCenter | null>(null);
  const [donor, setDonor] = useState<DonorActorType>('persona');
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [lot, setLot] = useState<DonationLot | null>(null);
  const [code, setCode] = useState('');

  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  const near = useNearMe(() => {
    setProvince('');
    setShowAll(false);
  });

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, [step, lot]);

  const points = useMemo(
    () => deliveryPoints(centers, chosen, province, near.position),
    [centers, chosen, province, near.position]
  );
  const mapPoints = useMemo(
    () =>
      deliveryPoints(centers, chosen, '', null).map(({ center: c }) => ({
        id: c.slug,
        latitude: c.latitude,
        longitude: c.longitude,
        province: c.province,
      })),
    [centers, chosen]
  );

  const pickProvince = (next: string) => {
    near.reset();
    setShowAll(false);
    setProvince(next);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!center || sending) return;
    setSending(true);
    setError('');
    try {
      const res = await fetch('/api/v1/donations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actor_type: donor,
          donor_name: name.trim(),
          donor_contact: contact.trim(),
          intent: 'donar_bienes',
          ...describeDelivery(chosen, quantities),
          origin_province: province || center.province,
          target_center_slug: center.slug,
        }),
      });
      const body = (await res.json().catch(() => null)) as { donation?: DonationLot; delivery_code?: string; error?: string } | null;
      if (!res.ok || !body?.donation || !body.delivery_code) {
        setError(body?.error || 'No se pudo registrar. Intenta de nuevo en un momento.');
        return;
      }
      rememberDonation({ folio: body.donation.folio, code: body.delivery_code });
      setCode(body.delivery_code);
      setLot(body.donation);
    } catch {
      setError('Sin conexión: no se registró. Tus datos siguen aquí para intentarlo de nuevo.');
    } finally {
      setSending(false);
    }
  };

  const restart = () => {
    setLot(null);
    setChosen([]);
    setQuantities({});
    setCenter(null);
    setStep(0);
  };

  if (lot && center) {
    return (
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-12">
        <div>
          <Pictogram name="donacion" className="size-24" />
          <h2 ref={headingRef} tabIndex={-1} className={`mt-4 ${PAGE_HEADING}`}>
            Listo, tu donación está registrada
          </h2>
          <p className="mt-3 max-w-prose text-base leading-relaxed text-[var(--ink-secondary)]">
            Pega la etiqueta en la caja y llévala a <strong className="text-[var(--ink-primary)]">{center.name}</strong>, en{' '}
            {center.canton}, {center.address_line}. Quien la reciba puede escanear el código para confirmar.
          </p>
          <p className="mt-3 text-base text-[var(--ink-secondary)]">{lot.item_description}</p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <a
              href={directionsUrl(center.latitude, center.longitude)}
              target="_blank"
              rel="noreferrer"
              className={cn(buttonVariants(), 'h-12 px-5 text-[0.9375rem]')}
            >
              <Navigation aria-hidden="true" />
              Cómo llegar
            </a>
            <Button variant="outline" className="h-12 cursor-pointer px-5 text-[0.9375rem]" onClick={() => onTrack(lot.folio)}>
              Seguir mi donación
            </Button>
            <Button variant="ghost" className="h-12 cursor-pointer px-5 text-[0.9375rem]" onClick={restart}>
              Registrar otra
            </Button>
          </div>
        </div>
        <QrLabel folio={lot.folio} code={code} />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <ol className="grid grid-cols-3 gap-2 sm:gap-4" aria-label="Pasos para donar">
        {STEPS.map((label, index) => {
          const reached = index <= step;
          const content = (
            <>
              <span
                className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold ${
                  reached ? 'bg-[var(--accent)] text-[var(--primary-foreground)]' : 'bg-[var(--surface-subtle)] text-[var(--ink-secondary)]'
                }`}
              >
                {index < step ? <Check className="size-4" aria-hidden="true" /> : index + 1}
              </span>
              <span className="text-[0.8125rem] font-semibold leading-tight sm:text-base">{label}</span>
            </>
          );
          const layout = 'flex min-h-12 w-full flex-col items-start gap-1.5 border-t-4 pt-3 text-left sm:flex-row sm:items-center sm:gap-3';
          const tone = reached
            ? 'border-[var(--accent)] text-[var(--ink-primary)]'
            : 'border-[var(--border-hairline)] text-[var(--ink-secondary)]';
          return (
            <li key={label} aria-current={index === step ? 'step' : undefined}>
              {index < step ? (
                <button type="button" onClick={() => setStep(index)} className={`${layout} ${tone} cursor-pointer hover:underline`}>
                  {content}
                  <span className="sr-only"> (cambiar)</span>
                </button>
              ) : (
                <div className={`${layout} ${tone}`}>{content}</div>
              )}
            </li>
          );
        })}
      </ol>

      {step === 0 && (
        <section aria-labelledby="donar-que">
          <h2 id="donar-que" ref={headingRef} tabIndex={-1} className={PAGE_HEADING}>
            ¿Qué quieres donar?
          </h2>
          <p className="mt-2 text-base text-[var(--ink-secondary)]">Puedes elegir varios. Aquí no se recibe dinero.</p>
          <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
            {SUPPLIES.map((supply) => {
              const on = chosen.includes(supply.category);
              return (
                <li key={supply.category}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setChosen((prev) => (on ? prev.filter((item) => item !== supply.category) : [...prev, supply.category]))
                    }
                    className={`relative flex h-full w-full cursor-pointer flex-col items-center gap-3 rounded-2xl px-3 pb-5 pt-6 text-center text-[var(--ink-primary)] transition-colors sm:flex-row sm:gap-5 sm:p-6 sm:text-left ${
                      on
                        ? 'bg-[var(--task-help)] ring-2 ring-[var(--accent)]'
                        : 'bg-[var(--surface-panel)] hover:bg-[var(--accent-soft)]'
                    }`}
                  >
                    <Pictogram name={supply.picture} className="size-18 shrink-0 lg:size-22" />
                    <span>
                      <span className="block text-lg font-bold leading-tight">{supply.label}</span>
                      <span className="mt-1 block text-sm leading-snug text-[var(--ink-secondary)]">{supply.hint}</span>
                    </span>
                    {on && (
                      <span className="absolute right-3 top-3 grid size-7 place-items-center rounded-full bg-[var(--accent)] text-[var(--primary-foreground)]">
                        <Check className="size-4" aria-hidden="true" />
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Button
              className="h-13 cursor-pointer rounded-xl px-6 text-base font-semibold"
              disabled={chosen.length === 0}
              onClick={() => setStep(1)}
            >
              Buscar dónde entregar
              <ArrowRight aria-hidden="true" />
            </Button>
            <Button variant="link" className="h-11 cursor-pointer px-0" onClick={onVolunteer}>
              Ofrezco transporte, equipos o tiempo
            </Button>
          </div>
        </section>
      )}

      {step === 1 && (
        <section aria-labelledby="donar-donde" className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div>
            <h2 id="donar-donde" ref={headingRef} tabIndex={-1} className={PAGE_HEADING}>
              ¿Dónde lo entregas?
            </h2>
            <p className="mt-2 text-base text-[var(--ink-secondary)]">Llevas {supplyNames(chosen)}.</p>

            <div className="mt-5 flex gap-2">
              <label className="relative block min-w-0 flex-1">
                <span className="sr-only">Provincia</span>
                <MapPin className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-[var(--accent)]" aria-hidden="true" />
                <select
                  value={province}
                  onChange={(event) => pickProvince(event.target.value)}
                  className="nb-input h-13 w-full cursor-pointer pl-11 pr-3 text-base font-semibold"
                >
                  <option value="">Elige tu provincia</option>
                  {ECUADOR_PROVINCES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
              <Button className="h-13 cursor-pointer rounded-xl px-4 text-[0.9375rem] font-semibold" disabled={near.locating} onClick={near.locate}>
                <LocateFixed aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">{near.locating ? 'Buscando…' : 'Cerca de mí'}</span>
              </Button>
            </div>
            <p role="status" className={near.error ? 'mt-3 text-sm font-medium text-[var(--alert-orange)]' : 'mt-3 text-sm text-[var(--ink-secondary)]'}>
              {near.error ||
                (near.position
                  ? 'Ordenados del más cercano al más lejano.'
                  : province
                    ? `${points.length} ${points.length === 1 ? 'punto recibe' : 'puntos reciben'} lo que llevas en ${province}.`
                    : 'Tu ubicación se usa solo en este dispositivo.')}
            </p>

            {(province || near.position) && points.length > 0 && (
              <ul className="mt-4 space-y-3">
                {(showAll ? points : points.slice(0, POINTS_PREVIEW)).map(({ center: point, distanceKm }) => {
                  const open = isOpenNow(point.operating_hours);
                  return (
                    <li key={point.slug} className="rounded-2xl bg-[var(--surface-panel)] p-4 sm:p-5">
                      <h3 className="text-base font-bold leading-snug text-[var(--ink-primary)] sm:text-lg">{point.name}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-[var(--ink-secondary)]">
                        {point.canton}, {point.address_line}
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-[var(--ink-secondary)]">
                        {distanceKm !== null && (
                          <strong className="font-semibold text-[var(--ink-primary)]">A {formatDistance(distanceKm)}. </strong>
                        )}
                        {open !== null && (
                          <strong className={open ? 'font-semibold text-[var(--accent-ink)]' : 'font-semibold text-[var(--ink-primary)]'}>
                            {open ? 'Abierto ahora. ' : 'Cerrado ahora. '}
                          </strong>
                        )}
                        {point.operating_hours}
                      </p>
                      <div className="mt-3.5 flex flex-wrap gap-2">
                        <Button
                          className="h-11 cursor-pointer px-4"
                          aria-label={`Entregar en ${point.name}`}
                          onClick={() => {
                            setCenter(point);
                            setStep(2);
                          }}
                        >
                          Entregar aquí
                        </Button>
                        <a
                          href={directionsUrl(point.latitude, point.longitude)}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Cómo llegar a ${point.name} (abre Google Maps)`}
                          className={cn(buttonVariants({ variant: 'outline' }), 'h-11 px-4')}
                        >
                          <Navigation aria-hidden="true" />
                          Cómo llegar
                        </a>
                        <Button
                          variant="ghost"
                          className="h-11 cursor-pointer px-3"
                          aria-label={`Ver ficha de ${point.name}`}
                          onClick={() => onOpenCenter(point.slug)}
                        >
                          Ver ficha
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {(province || near.position) && points.length === 0 && (
              <p className="mt-4 rounded-2xl bg-[var(--surface-panel)] p-5 text-base text-[var(--ink-secondary)]">
                No hay un punto que reciba todo eso aquí. Prueba con una provincia vecina.
              </p>
            )}
            {(province || near.position) && points.length > POINTS_PREVIEW && !showAll && (
              <Button variant="outline" className="mt-4 h-11 cursor-pointer px-4" onClick={() => setShowAll(true)}>
                Ver los {points.length} puntos
              </Button>
            )}
            <p className="mt-5 max-w-prose text-sm leading-relaxed text-[var(--ink-muted)]">
              Las fuentes oficiales publican la misma lista de insumos para todos los puntos. Si llevas mucha cantidad, confirma antes con la institución.
            </p>
          </div>

          <div className="order-first mx-auto hidden w-full max-w-[34rem] lg:sticky lg:top-24 lg:order-none lg:block">
            <EcuadorMap
              points={mapPoints}
              selectedProvince={province}
              onSelectProvince={pickProvince}
              summary={`Mapa con ${mapPoints.length} puntos que reciben ${supplyNames(chosen)}. Usa la lista de provincias para filtrar.`}
            />
          </div>
        </section>
      )}

      {step === 2 && center && (
        <section aria-labelledby="donar-etiqueta" className="grid items-start gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <form onSubmit={submit} className="space-y-6">
            <div>
              <h2 id="donar-etiqueta" ref={headingRef} tabIndex={-1} className={PAGE_HEADING}>
                Crea tu etiqueta QR
              </h2>
              <p className="mt-2 max-w-prose text-base leading-relaxed text-[var(--ink-secondary)]">
                Sirve para saber si tu donación llegó. Es opcional: también puedes ir directo al punto.
              </p>
            </div>

            <fieldset>
              <legend className="text-base font-bold text-[var(--ink-primary)]">¿Cuánto llevas?</legend>
              <div className="mt-3 space-y-2.5">
                {selectedSupplies(chosen).map((supply) => (
                  <label key={supply.category} className="flex items-center gap-3">
                    <Pictogram name={supply.picture} className="size-11 shrink-0" />
                    <span className="w-24 shrink-0 text-sm font-semibold text-[var(--ink-primary)]">{supply.label}</span>
                    <input
                      required
                      maxLength={QUANTITY_MAX}
                      value={quantities[supply.category] ?? ''}
                      onChange={(event) => setQuantities((prev) => ({ ...prev, [supply.category]: event.target.value }))}
                      placeholder="Ej: 3 cajas"
                      className={FIELD}
                    />
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="text-base font-bold text-[var(--ink-primary)]">¿Quién dona?</legend>
              <div className="mt-3 flex flex-wrap gap-2">
                {DONORS.map((item) => (
                  <label
                    key={item.id}
                    className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-[var(--surface-subtle)] px-4 text-sm font-semibold text-[var(--ink-primary)] has-checked:bg-[var(--accent)] has-checked:text-[var(--primary-foreground)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[var(--accent)]"
                  >
                    <input
                      type="radio"
                      name="quien-dona"
                      className="sr-only"
                      checked={donor === item.id}
                      onChange={() => setDonor(item.id)}
                    />
                    {item.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-[var(--ink-primary)]">
                {DONORS.find((item) => item.id === donor)?.nameLabel}
                <input
                  required
                  minLength={3}
                  maxLength={120}
                  autoComplete={donor === 'persona' ? 'nickname' : 'organization'}
                  aria-describedby="donar-nombre-nota"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className={`mt-1.5 font-normal ${FIELD}`}
                />
                <span id="donar-nombre-nota" className="mt-1.5 block font-normal text-[var(--ink-secondary)]">
                  Es público: aparece en el registro de donaciones.
                </span>
              </label>
              <label className="block text-sm font-semibold text-[var(--ink-primary)]">
                Correo o teléfono
                <input
                  required
                  minLength={6}
                  maxLength={140}
                  aria-describedby="donar-contacto-nota"
                  value={contact}
                  onChange={(event) => setContact(event.target.value)}
                  className={`mt-1.5 font-normal ${FIELD}`}
                />
                <span id="donar-contacto-nota" className="mt-1.5 block font-normal text-[var(--ink-secondary)]">
                  Se guarda cifrado y no se publica.
                </span>
              </label>
            </div>

            {error && (
              <p role="alert" className="rounded-xl bg-[var(--alert-red-soft)] px-4 py-3 text-sm font-medium text-[var(--alert-red)]">
                {error}
              </p>
            )}

            <div className="flex flex-wrap gap-2.5">
              <Button type="submit" className="h-13 cursor-pointer rounded-xl px-6 text-base font-semibold" disabled={sending}>
                {sending ? 'Registrando…' : 'Crear etiqueta'}
              </Button>
              <Button type="button" variant="ghost" className="h-13 cursor-pointer px-4 text-[0.9375rem]" onClick={() => setStep(1)}>
                <ArrowLeft aria-hidden="true" />
                Cambiar punto
              </Button>
            </div>
          </form>

          <aside aria-label="Punto elegido" className="rounded-2xl bg-[var(--task-help)] p-5 text-[var(--ink-primary)] sm:p-7">
            <p className="text-sm font-semibold">Lo entregas en</p>
            <h3 className="mt-1 text-xl font-bold leading-tight tracking-tight">{center.name}</h3>
            <p className="mt-3 text-base leading-relaxed">
              {center.canton}, {center.address_line}
            </p>
            <p className="mt-1 text-base leading-relaxed">{center.operating_hours}</p>
            <a
              href={directionsUrl(center.latitude, center.longitude)}
              target="_blank"
              rel="noreferrer"
              className={cn(buttonVariants({ variant: 'outline' }), 'mt-5 h-12 px-5 text-[0.9375rem]')}
            >
              <Navigation aria-hidden="true" />
              Ir sin registrar
            </a>
          </aside>
        </section>
      )}
    </div>
  );
}
