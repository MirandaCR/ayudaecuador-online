import { Menu, Phone, Search, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NAV_DOORS, type NavItem, type NavSection } from './navigation';

interface TopBarProps {
  activeSection: NavSection['id'];
  menuOpen: boolean;
  onSelect: (item: NavItem) => void;
  onOpenMenu: () => void;
  onOpenSearch: () => void;
  onOpenDisplay: () => void;
}

function BrandMark() {
  return (
    <svg viewBox="0 0 34 34" className="size-9 shrink-0" aria-hidden="true">
      <rect width="34" height="34" rx="10" fill="#2f5d4f" />
      <path d="M17 26C8 20 7 15 9 12c2-3 7-3 8 2 1-5 6-5 8-2 2 3 1 8-8 14z" fill="#f4f1ea" />
      <path d="M7 25c4-3 6 2 10 0s6-3 10 0" stroke="#8cc4d6" strokeWidth="2.6" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export default function TopBar({
  activeSection,
  menuOpen,
  onSelect,
  onOpenMenu,
  onOpenSearch,
  onOpenDisplay,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--surface-panel)] print:hidden">
      <div className="mx-auto flex h-16 max-w-[1380px] items-center gap-1 px-3 sm:gap-2 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => onSelect(NAV_DOORS[0].items[0])}
          className="mr-auto flex min-h-11 min-w-0 cursor-pointer items-center gap-2.5 rounded-lg text-left"
        >
          <BrandMark />
          <span className="truncate text-base font-bold tracking-tight text-[var(--ink-primary)] max-[359px]:sr-only">
            <span className="sm:hidden lg:inline xl:hidden">AyudaEC</span>
            <span className="hidden sm:inline lg:hidden xl:inline">ayudaecuador.online</span>
          </span>
        </button>

        <nav aria-label="Navegación principal" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {NAV_DOORS.map((door) => {
              const Icon = door.icon;
              const active = door.id === activeSection;
              return (
                <li key={door.id}>
                  <button
                    type="button"
                    aria-current={active ? 'true' : undefined}
                    onClick={() => onSelect(door.items[0])}
                    className={`flex min-h-11 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full px-4 text-[0.9375rem] transition-colors ${
                      active
                        ? 'bg-[var(--accent-soft-strong)] font-semibold text-[var(--accent-ink)]'
                        : 'font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    <Icon className="size-[1.125rem]" aria-hidden="true" />
                    {door.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        <Button
          variant="ghost"
          className="size-11 cursor-pointer lg:ml-2"
          aria-label="Buscar centros, provincias y secciones"
          title="Buscar"
          onClick={onOpenSearch}
        >
          <Search className="size-5" aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          className="hidden size-11 cursor-pointer sm:inline-flex"
          aria-label="Personalizar pantalla, colores y accesibilidad"
          title="Pantalla"
          onClick={onOpenDisplay}
        >
          <SlidersHorizontal className="size-5" aria-hidden="true" />
        </Button>
        <Button
          variant="ghost"
          className="size-11 cursor-pointer"
          aria-label="Abrir menú completo"
          title="Menú"
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          onClick={onOpenMenu}
        >
          <Menu className="size-5" aria-hidden="true" />
        </Button>
        <a
          href="tel:911"
          aria-label="Llamar al 911"
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-[var(--alert-red)] px-4 text-[0.9375rem] font-bold text-[var(--surface-elevated)] hover:opacity-90"
        >
          <Phone className="size-4" aria-hidden="true" />
          911
        </a>
      </div>
    </header>
  );
}
