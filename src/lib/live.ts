import type { AlertSeverity, LiveSnapshot, RainForecast, RiverTrend, SeaWeek, WeatherAlert } from '../types/live';
import { normalizeText } from './situation';

const SECTIONS = ['alerts', 'sea', 'rain', 'rivers', 'quakes'] as const;

export function isLiveSnapshot(value: unknown): value is LiveSnapshot {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return SECTIONS.every((key) => typeof record[key] === 'object' && record[key] !== null && 'status' in record[key]);
}

/** Un aviso con zona desconocida se muestra en todas las provincias: es preferible a ocultarlo. */
export function alertsForProvince(alerts: WeatherAlert[], province: string): WeatherAlert[] {
  if (!province) return alerts;
  const key = normalizeText(province);
  return alerts.filter(
    (alert) => alert.provinces.length === 0 || alert.provinces.some((name) => normalizeText(name) === key)
  );
}

export const SEVERITY_LABEL: Record<AlertSeverity, string> = {
  extrema: 'Severidad extrema',
  severa: 'Severidad alta',
  moderada: 'Severidad moderada',
  menor: 'Severidad baja',
  desconocida: 'Severidad sin indicar',
};

const decimal = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 1 });
const DAY_MONTH = new Intl.DateTimeFormat('es-EC', { timeZone: 'UTC', day: 'numeric', month: 'long' });
const DAY_MONTH_SHORT = new Intl.DateTimeFormat('es-EC', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const WEEKDAY = new Intl.DateTimeFormat('es-EC', { timeZone: 'UTC', weekday: 'long' });
const LOCAL_DAY = new Intl.DateTimeFormat('es-EC', { timeZone: 'America/Guayaquil', day: 'numeric', month: 'long' });
const LOCAL_ISO_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' });

export const formatNumber = (value: number) => decimal.format(value);
/** Fechas sin hora (AAAA-MM-DD): se leen y escriben en UTC para que no cambien de día. */
export const formatDay = (date: string) => DAY_MONTH.format(new Date(`${date}T00:00:00Z`));
export const formatShortDay = (date: string) => DAY_MONTH_SHORT.format(new Date(`${date}T00:00:00Z`)).replace('.', '');
export const formatWeekday = (date: string) => WEEKDAY.format(new Date(`${date}T00:00:00Z`));
export const formatLocalDay = (iso: string) => LOCAL_DAY.format(new Date(iso));
export const todayInEcuador = (now = new Date()) => LOCAL_ISO_DAY.format(now);

export function formatAnomaly(value: number): string {
  return `${value > 0 ? '+' : ''}${formatNumber(value)}°`;
}

export function seaHeadline(weeks: SeaWeek[]): string {
  const { anomaly } = weeks[weeks.length - 1];
  if (Math.abs(anomaly) < 0.5) return 'El mar está cerca de su temperatura normal';
  return `El mar está ${formatNumber(Math.abs(anomaly))} °C más ${anomaly > 0 ? 'caliente' : 'frío'} de lo normal`;
}

export function rainHeadline({ days, cities }: RainForecast, today: string): string {
  let peak = { city: '', day: '', amount: 0 };
  for (const city of cities) {
    city.millimeters.forEach((amount, index) => {
      if (amount !== null && amount > peak.amount) peak = { city: city.name, day: days[index], amount };
    });
  }
  if (peak.amount < 1) return 'Casi sin lluvia en los próximos días';
  return `La lluvia más fuerte se espera ${peak.day === today ? 'hoy' : `el ${formatWeekday(peak.day)}`} en ${peak.city}`;
}

/** Cada día frente al promedio de los días ya transcurridos: 100 es lo habitual del último mes. */
export function riverIndex(river: RiverTrend, today: string): { points: { date: string; index: number }[]; todayAt: number } {
  const past = river.days.filter((day) => day.date <= today);
  const mean = past.reduce((sum, day) => sum + day.flow, 0) / (past.length || 1);
  if (!(mean > 0)) return { points: [], todayAt: -1 };
  return {
    points: river.days.map((day) => ({ date: day.date, index: (day.flow / mean) * 100 })),
    todayAt: past.length - 1,
  };
}

export function riverHeadline(river: RiverTrend, today: string): string {
  const { points, todayAt } = riverIndex(river, today);
  if (todayAt < 0 || todayAt >= points.length - 1) return `Río en ${river.name}`;
  const change = points[points.length - 1].index / points[todayAt].index - 1;
  if (change > 0.1) return `El río en ${river.name} subiría en los próximos días`;
  if (change < -0.1) return `El río en ${river.name} bajaría en los próximos días`;
  return `El río en ${river.name} se mantendría estable`;
}
