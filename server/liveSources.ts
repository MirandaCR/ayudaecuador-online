import type {
  AlertSeverity,
  LiveSection,
  LiveSnapshot,
  Quake,
  RainForecast,
  RiverTrend,
  SeaWeek,
  WeatherAlert,
} from '../src/types/live.ts';
import { withoutExpired } from '../src/lib/liveAlerts.ts';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const RETRY_AFTER_FAILURE = MINUTE;
const FETCH_TIMEOUT = 8_000;
const MAX_BYTES = 6 * 1024 * 1024;

const WMO_ALERTS_URL = 'https://severeweather.wmo.int/v2/json/wmo_all.json';
const NOAA_SEA_URL = 'https://www.cpc.ncep.noaa.gov/data/indices/wksst9120.for';
const RAIN_URL = 'https://api.open-meteo.com/v1/forecast';
const RIVER_URL = 'https://flood-api.open-meteo.com/v1/flood';
const QUAKES_URL = 'https://earthquake.usgs.gov/fdsnws/event/1/query';

/** Identificador de Ecuador (ISO 3166 numérico) dentro del OID que la OMM asigna a cada aviso. */
const ECUADOR_ALERT_PREFIX = 'urn:oid:2.49.0.1.218.';

const RAIN_CITIES = [
  { name: 'Esmeraldas', latitude: 0.96, longitude: -79.65 },
  { name: 'Portoviejo', latitude: -1.05, longitude: -80.45 },
  { name: 'Santo Domingo', latitude: -0.25, longitude: -79.17 },
  { name: 'Babahoyo', latitude: -1.8, longitude: -79.53 },
  { name: 'Guayaquil', latitude: -2.19, longitude: -79.89 },
  { name: 'Santa Elena', latitude: -2.23, longitude: -80.86 },
  { name: 'Machala', latitude: -3.26, longitude: -79.96 },
  { name: 'Quito', latitude: -0.22, longitude: -78.51 },
  { name: 'Cuenca', latitude: -2.9, longitude: -79.0 },
];

/**
 * Solo ciudades donde la celda del modelo cae sobre el cauce. Esmeraldas y Chone se probaron el
 * 2026-12-22 y devolvían unos 5 m³/s, que no corresponde a esos ríos.
 */
const RIVERS = [
  { id: 'babahoyo', name: 'Babahoyo', latitude: -1.8, longitude: -79.53 },
  { id: 'daule', name: 'Daule', latitude: -1.86, longitude: -79.98 },
  { id: 'portoviejo', name: 'Portoviejo', latitude: -1.05, longitude: -80.45 },
];

const LITORAL = ['Esmeraldas', 'Manabí', 'Santo Domingo de los Tsáchilas', 'Santa Elena', 'Guayas', 'Los Ríos', 'El Oro'];
const FOOTHILLS = ['Pichincha', 'Cotopaxi', 'Bolívar', 'Chimborazo', 'Cañar', 'Azuay'];
const SIERRA = ['Carchi', 'Imbabura', 'Pichincha', 'Cotopaxi', 'Tungurahua', 'Bolívar', 'Chimborazo', 'Cañar', 'Azuay', 'Loja'];
const AMAZON = ['Sucumbíos', 'Napo', 'Orellana', 'Pastaza', 'Morona Santiago', 'Zamora Chinchipe'];
const CONTINENT = [...new Set([...LITORAL, ...SIERRA, ...AMAZON])];

const SEVERITY: AlertSeverity[] = ['desconocida', 'menor', 'moderada', 'severa', 'extrema'];

function plain(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** Traduce la zona escrita por el INAMHI a provincias. Vacío significa «no la reconocemos». */
export function provincesForZone(zone: string): string[] {
  const text = plain(zone);
  if (/ecuador continental|todo el pais|nacional/.test(text)) return CONTINENT;
  const found = new Set<string>();
  const add = (names: string[]) => names.forEach((name) => found.add(name));
  if (/litoral|costa/.test(text)) add(LITORAL);
  if (/estribacion.*occidental/.test(text)) add(FOOTHILLS);
  if (/sierra|interandin/.test(text)) add(SIERRA);
  if (/amazon|oriente/.test(text)) add(AMAZON);
  for (const name of [...CONTINENT, 'Galápagos']) {
    if (new RegExp(`(^|[^a-z])${plain(name)}([^a-z]|$)`).test(text)) found.add(name);
  }
  return [...found];
}

function sentence(value: string): string {
  const text = value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es');
  return text.charAt(0).toLocaleUpperCase('es') + text.slice(1);
}

/** La OMM publica las horas en UTC sin indicarlo: «2026-12-25 21:00:00». */
function utc(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = value.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})$/);
  const time = match ? Date.parse(`${match[1]}T${match[2]}Z`) : Number.NaN;
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

export function parseWmoAlerts(payload: unknown): WeatherAlert[] {
  const items = (payload as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) throw new Error('Respuesta de la OMM sin lista de avisos');

  const byZone = new Map<string, WeatherAlert>();
  for (const item of items as Record<string, unknown>[]) {
    const id = typeof item?.id === 'string' ? item.id : '';
    if (!id.startsWith(ECUADOR_ALERT_PREFIX)) continue;
    const sentAt = utc(item.sent);
    const expiresAt = utc(item.expires);
    const zone = typeof item.areaDesc === 'string' ? item.areaDesc.trim() : '';
    const title = typeof item.headline === 'string' && item.headline.trim() ? item.headline : item.event;
    if (!sentAt || !expiresAt || !zone || typeof title !== 'string') continue;

    const alert: WeatherAlert = {
      id,
      title: sentence(title),
      zone,
      provinces: provincesForZone(zone),
      severity: SEVERITY[Number(item.s)] ?? 'desconocida',
      sentAt,
      expiresAt,
    };
    // El INAMHI emite un aviso por cada nivel dentro de la misma zona: se muestra el más grave.
    const key = `${plain(zone)}|${plain(alert.title)}`;
    const current = byZone.get(key);
    if (!current || severityRank(alert) > severityRank(current)) byZone.set(key, alert);
  }
  return [...byZone.values()].sort((a, b) => severityRank(b) - severityRank(a) || b.sentAt.localeCompare(a.sentAt));
}

function severityRank(alert: WeatherAlert): number {
  return SEVERITY.indexOf(alert.severity);
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** Tabla de ancho fijo de la NOAA. Niño 1+2 es la primera pareja: temperatura y diferencia. */
export function parseSeaTemperature(text: string): SeaWeek[] {
  const weeks: SeaWeek[] = [];
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*(\d{2})([A-Z]{3})(\d{4})\s+(\d+\.\d)\s*(-?\d+\.\d)/);
    if (!match) continue;
    const month = MONTHS.indexOf(match[2]);
    if (month < 0) continue;
    weeks.push({
      week: `${match[3]}-${String(month + 1).padStart(2, '0')}-${match[1]}`,
      temperature: Number(match[4]),
      anomaly: Number(match[5]),
    });
  }
  if (weeks.length === 0) throw new Error('Tabla de la NOAA sin semanas legibles');
  return weeks.slice(-52);
}

type OpenMeteoItem = { daily?: { time?: string[] } & Record<string, unknown> };

function dailySeries(payload: unknown, count: number, field: string): { time: string[]; values: (number | null)[] }[] {
  const items = (Array.isArray(payload) ? payload : [payload]) as OpenMeteoItem[];
  if (items.length !== count) throw new Error('Open-Meteo devolvió otra cantidad de lugares');
  return items.map((item) => {
    const time = item?.daily?.time;
    const values = item?.daily?.[field];
    if (!Array.isArray(time) || !Array.isArray(values) || time.length !== values.length) {
      throw new Error('Serie diaria de Open-Meteo incompleta');
    }
    return { time, values: values.map((value) => (typeof value === 'number' && Number.isFinite(value) ? value : null)) };
  });
}

export function parseRain(payload: unknown): RainForecast {
  const series = dailySeries(payload, RAIN_CITIES.length, 'precipitation_sum');
  return {
    days: series[0].time,
    cities: series.map(({ values }, index) => ({ name: RAIN_CITIES[index].name, millimeters: values })),
  };
}

export function parseRivers(payload: unknown): RiverTrend[] {
  return dailySeries(payload, RIVERS.length, 'river_discharge').map(({ time, values }, index) => ({
    id: RIVERS[index].id,
    name: RIVERS[index].name,
    days: time.flatMap((date, day) => {
      const flow = values[day];
      return flow === null ? [] : [{ date, flow }];
    }),
  }));
}

const COMPASS: Record<string, string> = { N: 'N', S: 'S', E: 'E', W: 'O' };

/** «110 km E of Gualaquiza, Ecuador» → «110 km al E de Gualaquiza, Ecuador». */
export function translateQuakePlace(place: string): string {
  return place
    .replace(/^(\d+) km ([NSEW]+) of /, (_all, km: string, heading: string) =>
      `${km} km al ${[...heading].map((letter) => COMPASS[letter]).join('')} de `
    )
    .replace(/^near the coast of /i, 'Cerca de la costa de ')
    .replace(/^off the coast of /i, 'Frente a la costa de ')
    .replace(/\bPeru\b/, 'Perú');
}

export function parseQuakes(payload: unknown): Quake[] {
  const features = (payload as { features?: unknown } | null)?.features;
  if (!Array.isArray(features)) throw new Error('Respuesta del USGS sin sismos');
  return features.flatMap((feature) => {
    const { mag, place, time, url } = feature?.properties ?? {};
    if (typeof mag !== 'number' || typeof place !== 'string' || typeof time !== 'number') return [];
    const depth = feature.geometry?.coordinates?.[2];
    return [
      {
        id: String(feature.id),
        magnitude: mag,
        place: translateQuakePlace(place),
        at: new Date(time).toISOString(),
        depthKm: typeof depth === 'number' ? Math.round(depth) : null,
        url: typeof url === 'string' && url.startsWith('https://earthquake.usgs.gov/') ? url : 'https://earthquake.usgs.gov/',
      },
    ];
  });
}

/**
 * Guarda la última copia buena de una fuente. Si la consulta falla devuelve esa copia marcada como
 * guardada, y espera un minuto antes de volver a intentar para no insistir sobre un servicio caído.
 */
export function createLiveSource<T>(load: () => Promise<T>, ttl: number, now: () => number = Date.now) {
  let data: T | null = null;
  let fetchedAt = 0;
  let failedAt = 0;
  let pending: Promise<void> | null = null;

  const refresh = () => {
    pending ??= load()
      .then((value) => {
        data = value;
        fetchedAt = now();
        failedAt = 0;
      })
      .catch(() => {
        failedAt = now();
      })
      .finally(() => {
        pending = null;
      });
    return pending;
  };

  return async (): Promise<LiveSection<T>> => {
    const age = now() - fetchedAt;
    const coolingDown = failedAt > 0 && now() - failedAt < RETRY_AFTER_FAILURE;
    if ((data === null || age > ttl) && !coolingDown) {
      const update = refresh();
      // Con una copia reciente nadie espera: se responde y la nueva queda lista para la próxima visita.
      if (data === null || age > ttl * 3) await update;
    }
    if (data === null) return { status: 'unavailable', fetchedAt: null, data: null };
    return { status: failedAt > 0 ? 'saved' : 'live', fetchedAt: new Date(fetchedAt).toISOString(), data };
  };
}

async function download(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'ayudaecuador.online/1.0 (civic open data viewer)' },
    redirect: 'error',
    signal: AbortSignal.timeout(FETCH_TIMEOUT),
  });
  if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) throw new Error('Respuesta demasiado grande');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

const downloadJson = async (url: string): Promise<unknown> => JSON.parse(await download(url));

function placesQuery(places: { latitude: number; longitude: number }[], extra: Record<string, string>): string {
  const params = new URLSearchParams({
    latitude: places.map((place) => place.latitude).join(','),
    longitude: places.map((place) => place.longitude).join(','),
    ...extra,
  });
  return params.toString();
}

const sources = {
  alerts: createLiveSource(async () => parseWmoAlerts(await downloadJson(WMO_ALERTS_URL)), 15 * MINUTE),
  sea: createLiveSource(async () => parseSeaTemperature(await download(NOAA_SEA_URL)), 6 * 60 * MINUTE),
  rain: createLiveSource(
    async () =>
      parseRain(
        await downloadJson(
          `${RAIN_URL}?${placesQuery(RAIN_CITIES, { daily: 'precipitation_sum', timezone: 'America/Guayaquil', forecast_days: '7' })}`
        )
      ),
    60 * MINUTE
  ),
  rivers: createLiveSource(
    async () =>
      parseRivers(
        await downloadJson(
          `${RIVER_URL}?${placesQuery(RIVERS, { daily: 'river_discharge', past_days: '30', forecast_days: '10' })}`
        )
      ),
    3 * 60 * MINUTE
  ),
  quakes: createLiveSource(async () => {
    const query = new URLSearchParams({
      format: 'geojson',
      minlatitude: '-5.2',
      maxlatitude: '1.6',
      minlongitude: '-92',
      maxlongitude: '-75',
      minmagnitude: '4',
      starttime: new Date(Date.now() - 30 * DAY).toISOString().slice(0, 10),
      orderby: 'time',
      limit: '200',
    });
    return parseQuakes(await downloadJson(`${QUAKES_URL}?${query}`));
  }, 5 * MINUTE),
};

const OFF: LiveSection<never> = { status: 'unavailable', fetchedAt: null, data: null };

export async function getLiveSnapshot(): Promise<LiveSnapshot> {
  if (process.env.LIVE_SOURCES === 'off') {
    return { alerts: OFF, sea: OFF, rain: OFF, rivers: OFF, quakes: OFF };
  }
  const [alerts, sea, rain, rivers, quakes] = await Promise.all([
    sources.alerts(),
    sources.sea(),
    sources.rain(),
    sources.rivers(),
    sources.quakes(),
  ]);
  return { alerts: withoutExpired(alerts), sea, rain, rivers, quakes };
}
