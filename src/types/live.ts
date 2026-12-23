/** Severidad del protocolo de alertas CAP, tal como la publica el INAMHI a través de la OMM. */
export type AlertSeverity = 'extrema' | 'severa' | 'moderada' | 'menor' | 'desconocida';

export interface WeatherAlert {
  id: string;
  title: string;
  zone: string;
  /** Provincias de la zona; vacío cuando el aviso abarca un área que no reconocemos. */
  provinces: string[];
  severity: AlertSeverity;
  sentAt: string;
  expiresAt: string;
}

export interface SeaWeek {
  /** Miércoles central de la semana, AAAA-MM-DD. */
  week: string;
  temperature: number;
  anomaly: number;
}

export interface RainForecast {
  days: string[];
  cities: { name: string; millimeters: (number | null)[] }[];
}

export interface RiverTrend {
  id: string;
  name: string;
  days: { date: string; flow: number }[];
}

export interface Quake {
  id: string;
  magnitude: number;
  place: string;
  at: string;
  depthKm: number | null;
  url: string;
}

export interface LiveSection<T> {
  /** `saved`: la fuente falló y se muestra la última copia. `unavailable`: nunca respondió. */
  status: 'live' | 'saved' | 'unavailable';
  /** Momento en que nuestro servidor obtuvo estos datos. */
  fetchedAt: string | null;
  data: T | null;
}

export interface LiveSnapshot {
  alerts: LiveSection<WeatherAlert[]>;
  sea: LiveSection<SeaWeek[]>;
  rain: LiveSection<RainForecast>;
  rivers: LiveSection<RiverTrend[]>;
  quakes: LiveSection<Quake[]>;
}
