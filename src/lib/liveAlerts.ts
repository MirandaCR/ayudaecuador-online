import type { LiveSection, WeatherAlert } from '../types/live.ts';

/**
 * Quita los avisos vencidos. Si solo hay una copia guardada y todos vencieron, no sabemos si hay
 * avisos nuevos: se responde «sin datos» en lugar de afirmar que no hay ninguno.
 */
export function withoutExpired(
  section: LiveSection<WeatherAlert[]>,
  now = Date.now(),
  isSavedCopy = section.status === 'saved'
): LiveSection<WeatherAlert[]> {
  if (!section.data) return section;
  const data = section.data.filter((alert) => Date.parse(alert.expiresAt) > now);
  if (data.length === 0 && isSavedCopy) return { status: 'unavailable', fetchedAt: null, data: null };
  return { ...section, data };
}
