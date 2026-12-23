import type { DonationTrackingStatus, NeedCategory, PreviewCenter } from '../types/sitedeck';
import { normalizeText } from './situation';

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface ListedPoint {
  center: PreviewCenter;
  distanceKm: number | null;
}

/** Los seis insumos que reciben los puntos oficiales. `picture` es el nombre del pictograma. */
export const SUPPLIES = [
  { category: 'agua', label: 'Agua', hint: 'Embotellada y sellada', picture: 'agua' },
  { category: 'alimentos', label: 'Alimentos', hint: 'No perecibles y sin vencer', picture: 'alimentos' },
  { category: 'ropa', label: 'Ropa', hint: 'Botas, ponchos y abrigo limpio', picture: 'ropa' },
  { category: 'saneamiento', label: 'Aseo', hint: 'Jabón, pañales, repelente', picture: 'aseo' },
  { category: 'albergue', label: 'Cobijas', hint: 'Cobijas y colchonetas', picture: 'cobijas' },
  { category: 'medicina', label: 'Medicinas', hint: 'Selladas y sin vencer', picture: 'medicina' },
] as const satisfies readonly { category: NeedCategory; label: string; hint: string; picture: string }[];

export type SupplyCategory = (typeof SUPPLIES)[number]['category'];

export const isSupply = (category: string): category is SupplyCategory =>
  SUPPLIES.some((supply) => supply.category === category);

/** Siempre en el orden de la lista, sin importar en qué orden se tocaron. */
export const selectedSupplies = (chosen: readonly string[]) =>
  SUPPLIES.filter((supply) => chosen.includes(supply.category));

export function supplyNames(chosen: readonly string[]): string {
  const names = selectedSupplies(chosen).map((supply) => supply.label.toLocaleLowerCase('es'));
  return new Intl.ListFormat('es', { type: 'conjunction' }).format(names);
}

export function distanceKm(a: Coordinates, b: Coordinates): number {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.latitude - a.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(((b.longitude - a.longitude) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

export const formatDistance = (km: number) =>
  `${km < 10 ? km.toFixed(1).replace('.', ',') : Math.round(km)} km en línea recta`;

/** Puntos abiertos que reciben todo lo elegido, del más cercano al más lejano si hay ubicación. */
export function deliveryPoints(
  centers: PreviewCenter[],
  chosen: readonly NeedCategory[],
  province: string,
  position: Coordinates | null
): ListedPoint[] {
  const key = normalizeText(province);
  const points = centers.filter(
    (center) =>
      center.operational_status !== 'cerrado_temporal' &&
      chosen.every((category) => center.accepted_types.includes(category)) &&
      (!province || normalizeText(center.province) === key)
  );
  if (!position) return points.map((center) => ({ center, distanceKm: null }));
  return points
    .map((center) => ({ center, distanceKm: distanceKm(position, center) }))
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

export const QUANTITY_MAX = 24;

/** Una entrega es un solo folio aunque lleve varios insumos: el detalle los nombra a todos. */
export function describeDelivery(chosen: readonly string[], quantities: Record<string, string>) {
  const supplies = selectedSupplies(chosen);
  return {
    category: supplies[0].category,
    item_description: supplies.map((s) => `${s.label}: ${(quantities[s.category] ?? '').trim()}`).join(' · '),
    quantity: supplies.length === 1 ? (quantities[supplies[0].category] ?? '').trim() : `${supplies.length} tipos de insumo`,
  };
}

const FOLIO = /DON-EC-\d{8}-[A-F0-9]{4}/i;

/** Acepta el folio escrito a mano o el enlace completo que sale de escanear el QR. */
export function findFolio(text: string): string | null {
  return text.match(FOLIO)?.[0].toUpperCase() ?? null;
}

/** Código de la etiqueta: «#lote-DON-EC-20261222-A1B2.K7QM2P9D», o escrito a mano con o sin guion. */
export function findDeliveryCode(text: string): string | null {
  const inLink = text.match(/DON-EC-\d{8}-[A-F0-9]{4}\.([A-Z0-9]{8})\b/i);
  const clean = inLink?.[1] ?? text.replace(/[\s-]/g, '');
  return /^[A-Z0-9]{8}$/i.test(clean) ? clean.toUpperCase() : null;
}

export const formatDeliveryCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

export const TRACK_STAGES = ['Registrada', 'En camino', 'Recibida', 'Confirmada'] as const;

export const TRACK_STATUS: Record<DonationTrackingStatus, { stage: number; title: string; detail: string }> = {
  comprometido: { stage: 0, title: 'Registrada', detail: 'Falta llevarla al punto de entrega.' },
  almacenado: { stage: 1, title: 'En bodega', detail: 'Está guardada y espera salir hacia su destino.' },
  en_transito: { stage: 1, title: 'En camino', detail: 'Va hacia el punto de entrega.' },
  recibido_en_destino: { stage: 2, title: 'Recibida', detail: 'Ya está en el punto de entrega.' },
  entregado: { stage: 2, title: 'Entregada', detail: 'Se entregó. Falta que alguien confirme la recepción.' },
  verificado: { stage: 3, title: 'Recepción confirmada', detail: 'Quien la recibió confirmó la entrega.' },
};

const SAVED_KEY = 'ayudaec_mis_donaciones';

export interface SavedDonation {
  folio: string;
  code: string;
}

/** Donaciones registradas en este dispositivo, con el código para volver a imprimir su etiqueta. */
export function readMyDonations(): SavedDonation[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(SAVED_KEY) ?? '[]');
    if (!Array.isArray(saved)) return [];
    return saved.filter(
      (item): item is SavedDonation =>
        typeof item?.folio === 'string' && typeof item?.code === 'string' && findFolio(item.folio) === item.folio
    );
  } catch {
    return [];
  }
}

export function rememberDonation(donation: SavedDonation): void {
  try {
    const next = [donation, ...readMyDonations().filter((item) => item.folio !== donation.folio)].slice(0, 10);
    window.localStorage.setItem(SAVED_KEY, JSON.stringify(next));
  } catch {
    // Sin almacenamiento, el folio y el código siguen en pantalla y en la etiqueta.
  }
}
