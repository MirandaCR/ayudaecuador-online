import type { RefObject } from 'react';
import { NAV_SECTIONS, type NavItem } from './navigation';

interface NavListProps {
  activeKey: string;
  /** Elemento que recibe el foco al abrir el cajón. */
  activeRef?: RefObject<HTMLButtonElement | null>;
  onSelect: (item: NavItem) => void;
}

/** Menú completo: las cuatro puertas con todo su contenido y, al final, el equipo técnico. */
export default function NavList({ activeKey, activeRef, onSelect }: NavListProps) {
  return (
    <div className="space-y-5">
      {NAV_SECTIONS.map((section) => (
        <section
          key={section.id}
          aria-label={section.label}
          className={section.id === 'team' ? 'border-t border-[var(--border-hairline)] pt-5' : ''}
        >
          {section.items.length > 1 && (
            <p className="px-2.5 pb-1.5 text-[0.8125rem] font-semibold text-[var(--ink-muted)]">{section.label}</p>
          )}
          <ul className="space-y-0.5">
            {section.items.map((item) => {
              const Icon = item.icon;
              const active = item.key === activeKey;
              return (
                <li key={item.key}>
                  <button
                    ref={active ? activeRef : undefined}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => onSelect(item)}
                    className={`flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-lg px-2.5 text-left text-[0.9375rem] transition-colors ${
                      active
                        ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-ink)]'
                        : 'font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    <Icon className="size-5 shrink-0" aria-hidden="true" />
                    {item.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
