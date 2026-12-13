import { Package, PanelLeft, Settings, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "../lib/utils";
import { strings } from "../strings";
import { Button } from "./ui/button";

type NavName = "orders" | "settings";

const items: { name: NavName; label: string; icon: LucideIcon }[] = [
  { name: "orders", label: strings.nav.orders, icon: Package },
  { name: "settings", label: strings.nav.settings, icon: Settings },
];

const STORAGE_KEY = "sidebar-open";

// Remembers the choice; on a first visit the sidebar is open only on wide screens.
function initialOpen(): boolean {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved === null ? window.innerWidth >= 768 : saved === "1";
}

// YouTube Studio style: sidebar on the left. The toggle at its top collapses it to an icon rail.
export function AppShell({ active, onNavigate, children }: { active: NavName; onNavigate: (name: NavName) => void; children: ReactNode }) {
  const [open, setOpen] = useState(initialOpen);
  const toggle = () => {
    localStorage.setItem(STORAGE_KEY, open ? "0" : "1");
    setOpen(!open);
  };
  const toggleLabel = open ? strings.nav.hideSidebar : strings.nav.showSidebar;

  return (
    <div className="flex min-h-screen">
      <aside className={cn("sticky top-0 h-screen shrink-0 overflow-hidden border-r border-line bg-sidebar transition-[width] duration-200", open ? "w-60" : "w-16")}>
        <div className={cn("flex h-16 items-center gap-2 px-3", open ? "justify-between" : "justify-center")}>
          {open && (
            <div className="flex min-w-0 items-center gap-2.5 pl-2">
              <img src="/logo.png" alt="" className="size-9 shrink-0 rounded-full" />
              <span className="truncate text-base font-bold">{strings.brandName}</span>
            </div>
          )}
          <Button variant="ghost" size="icon" className="shrink-0" onClick={toggle} aria-label={toggleLabel} title={toggleLabel}>
            <PanelLeft />
          </Button>
        </div>
        <nav className="flex flex-col gap-1 px-3">
          {items.map(({ name, label, icon: Icon }) => (
            <button
              key={name}
              type="button"
              title={label}
              onClick={() => onNavigate(name)}
              aria-current={active === name ? "page" : undefined}
              className={cn(
                "flex h-10 cursor-pointer items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
                active === name ? "bg-brand" : "hover:bg-brand-soft",
              )}
            >
              <Icon className="size-5 shrink-0" />
              {open && <span className="truncate">{label}</span>}
            </button>
          ))}
        </nav>
      </aside>
      <main className="min-w-0 flex-1 px-6 py-6 md:px-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
