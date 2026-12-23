import type { ReactNode, Ref } from 'react';
import Pictogram, { type PictogramName } from '../illustrations/Pictogram';

export const PAGE_HEADING =
  'text-balance text-[clamp(1.625rem,1.35rem+1.2vw,2.25rem)] font-extrabold leading-tight tracking-[-0.025em] text-[var(--ink-primary)] outline-none';

interface PageIntroProps {
  id?: string;
  title: string;
  picture?: PictogramName;
  headingRef?: Ref<HTMLHeadingElement>;
  /** Una o dos frases: para qué sirve la pantalla. */
  children?: ReactNode;
  actions?: ReactNode;
}

/** Encabezado común de las pantallas públicas. */
export default function PageIntro({ id, title, picture, headingRef, children, actions }: PageIntroProps) {
  return (
    <header className="flex items-start gap-5 sm:gap-8">
      <div className="min-w-0 flex-1">
        <h2 id={id} ref={headingRef} tabIndex={headingRef ? -1 : undefined} className={PAGE_HEADING}>
          {title}
        </h2>
        {children && (
          <div className="mt-2 max-w-prose text-base leading-relaxed text-[var(--ink-secondary)]">{children}</div>
        )}
        {actions && <div className="mt-5 flex flex-wrap gap-2.5">{actions}</div>}
      </div>
      {picture && <Pictogram name={picture} className="hidden size-28 shrink-0 sm:block lg:size-32" />}
    </header>
  );
}
