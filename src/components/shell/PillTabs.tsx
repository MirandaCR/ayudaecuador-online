interface PillTabsProps<Id extends string> {
  label: string;
  tabs: { id: Id; label: string }[];
  active: Id;
  onSelect: (id: Id) => void;
}

/** Cambia entre las partes de una misma pantalla. */
export default function PillTabs<Id extends string>({ label, tabs, active, onSelect }: PillTabsProps<Id>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          aria-pressed={tab.id === active}
          onClick={() => onSelect(tab.id)}
          className={`min-h-11 cursor-pointer rounded-full px-5 text-sm font-semibold ${
            tab.id === active
              ? 'bg-[var(--accent)] text-[var(--primary-foreground)]'
              : 'bg-[var(--surface-panel)] text-[var(--ink-primary)] hover:bg-[var(--accent-soft)]'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
