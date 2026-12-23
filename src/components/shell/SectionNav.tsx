import { useEffect, useRef } from 'react';
import type { NavItem, NavSection } from './navigation';

interface SectionNavProps {
  section: NavSection;
  activeKey: string;
  onSelect: (item: NavItem) => void;
}

/** Contenido de la puerta abierta. En pantallas angostas se desliza de lado. */
export default function SectionNav({ section, activeKey, onSelect }: SectionNavProps) {
  const activeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const button = activeRef.current;
    const list = button?.closest('ul');
    if (button && list) list.scrollLeft = button.offsetLeft - (list.clientWidth - button.offsetWidth) / 2;
  }, [activeKey]);

  if (section.items.length < 2) return null;

  return (
    <nav
      aria-label={section.label}
      className="border-b border-[var(--border-hairline)] bg-[var(--surface-panel)] print:hidden"
    >
      <ul className="relative mx-auto flex max-w-[1380px] gap-1 overflow-x-auto [scrollbar-width:none] px-3 sm:px-6 lg:px-8">
        {section.items.map((item) => {
          const Icon = item.icon;
          const active = item.key === activeKey;
          return (
            <li key={item.key} className="shrink-0">
              <button
                ref={active ? activeRef : undefined}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelect(item)}
                className={`flex min-h-12 cursor-pointer items-center gap-2 whitespace-nowrap border-b-2 px-3 text-sm -outline-offset-2 transition-colors ${
                  active
                    ? 'border-[var(--accent)] font-semibold text-[var(--accent-ink)]'
                    : 'border-transparent font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <Icon className="size-4" aria-hidden="true" />
                {item.label}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
