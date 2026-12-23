import { CircleAlert, CircleCheck, Info } from 'lucide-react';
import type { ReactNode } from 'react';

const TONES = {
  ok: { icon: CircleCheck, color: 'text-[var(--accent-ink)]' },
  info: { icon: Info, color: 'text-[var(--ink-secondary)]' },
  error: { icon: CircleAlert, color: 'text-[var(--alert-red)]' },
} as const;

export type NoticeTone = keyof typeof TONES;

/** Resultado de una acción. Se anuncia a los lectores de pantalla. */
export default function Notice({ tone, children }: { tone: NoticeTone; children: ReactNode }) {
  const { icon: Icon, color } = TONES[tone];
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className="flex items-start gap-3 rounded-2xl bg-[var(--surface-panel)] p-4 text-base leading-relaxed text-[var(--ink-primary)]"
    >
      <Icon className={`mt-0.5 size-5 shrink-0 ${color}`} aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
