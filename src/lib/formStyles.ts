/** Estilos compartidos por los formularios públicos. Controles de 48 px, cómodos en el teléfono. */
export const FIELD = 'nb-input h-12 w-full px-3.5 text-base font-normal';
export const TEXTAREA = 'nb-input w-full px-3.5 py-3 text-base font-normal leading-relaxed';
export const LABEL = 'block space-y-1.5 text-sm font-semibold text-[var(--ink-primary)]';
export const HINT = 'block text-sm font-normal leading-relaxed text-[var(--ink-secondary)]';
/** Opción redonda para un radio o checkbox oculto con `sr-only`. */
export const CHIP =
  'inline-flex min-h-11 cursor-pointer items-center rounded-full bg-[var(--surface-subtle)] px-4 text-sm font-semibold text-[var(--ink-primary)] has-checked:bg-[var(--accent)] has-checked:text-[var(--primary-foreground)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[var(--accent)]';
/** Tarjeta ilustrada para un radio o checkbox oculto. */
export const PICTURE_OPTION =
  'flex h-full cursor-pointer flex-col items-center gap-2.5 rounded-2xl bg-[var(--surface-panel)] px-2 py-4 text-center text-sm font-bold leading-tight text-[var(--ink-primary)] hover:bg-[var(--accent-soft)] has-checked:bg-[var(--task-help)] has-checked:ring-2 has-checked:ring-[var(--accent)] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[var(--accent)]';
