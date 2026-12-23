import { formatDay, formatNumber, formatWeekday } from '../../lib/live';
import type { RainForecast } from '../../types/live';

/** Desde aquí el color ya no se intensifica: es lluvia muy fuerte para un solo día. */
const FULL_COLOR_MM = 50;

export default function RainTable({ forecast }: { forecast: RainForecast }) {
  return (
    <table className="w-full table-fixed border-separate border-spacing-0.5 text-sm sm:border-spacing-1">
      <caption className="sr-only">Lluvia prevista por ciudad y día, en milímetros</caption>
      <thead>
        <tr>
          <th scope="col" className="w-[30%] text-left text-[0.8125rem] font-semibold text-[var(--ink-muted)] sm:w-[24%]">
            Ciudad
          </th>
          {forecast.days.map((day) => (
            <th key={day} scope="col" className="pb-1 text-center text-[0.8125rem] font-semibold leading-tight text-[var(--ink-muted)]">
              <span aria-hidden="true">
                {formatWeekday(day).slice(0, 2)}
                <br />
                {Number(day.slice(8))}
              </span>
              <span className="sr-only">{`${formatWeekday(day)} ${formatDay(day)}`}</span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {forecast.cities.map((city) => (
          <tr key={city.name}>
            <th scope="row" className="text-left text-[0.8125rem] font-semibold leading-tight text-[var(--ink-primary)] sm:text-sm">
              {city.name}
            </th>
            {city.millimeters.map((amount, index) => {
              if (amount === null) {
                return (
                  <td key={forecast.days[index]} className="h-9 text-center text-[var(--ink-muted)]">
                    –<span className="sr-only"> sin dato</span>
                  </td>
                );
              }
              const strength = Math.min(1, amount / FULL_COLOR_MM);
              return (
                <td
                  key={forecast.days[index]}
                  title={`${city.name}, ${formatDay(forecast.days[index])}: ${formatNumber(amount)} mm`}
                  className="h-9 rounded-md text-center font-semibold tabular-nums text-[var(--ink-primary)]"
                  style={{
                    backgroundColor: `color-mix(in oklab, var(--water) calc(var(--heat-max) * ${(0.08 + strength * 0.92).toFixed(2)}), var(--surface-panel))`,
                  }}
                >
                  {Math.round(amount)}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
