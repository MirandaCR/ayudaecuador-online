import { NAV_DOORS, type NavItem, type NavSection } from './navigation';

interface MobileTabBarProps {
  activeSection: NavSection['id'];
  onSelect: (item: NavItem) => void;
}

export default function MobileTabBar({ activeSection, onSelect }: MobileTabBarProps) {
  return (
    <nav
      aria-label="Accesos principales"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-hairline)] bg-[var(--surface-panel)] pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
    >
      <ul className="grid grid-cols-4 px-1 py-1">
        {NAV_DOORS.map((door) => {
          const Icon = door.icon;
          const active = door.id === activeSection;
          return (
            <li key={door.id}>
              <button
                type="button"
                aria-current={active ? 'true' : undefined}
                onClick={() => onSelect(door.items[0])}
                className={`flex min-h-14 w-full cursor-pointer flex-col items-center justify-center gap-1 text-[0.8125rem] ${
                  active ? 'font-semibold text-[var(--accent-ink)]' : 'font-medium text-[var(--ink-muted)]'
                }`}
              >
                <span
                  className={`flex h-7 w-14 items-center justify-center rounded-full ${active ? 'bg-[var(--accent-soft-strong)]' : ''}`}
                >
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                {door.shortLabel}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
