"use client";
// Tabs (the ARIA tab pattern): a tablist whose arrows, Home and End move between tabs and wrap around, the open tab marked by aria-selected.
// The panels come rendered from the server; the open one is kept in the URL's query, so a reload or the back button returns to it. Every
// class name is the app's: mark the open tab by more than its colour.
import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";

/** Class names by what they are for; `selected` is the open tab's instead of `tab`. */
export type TabsLook = Partial<Record<"list" | "tab" | "selected" | "panel", string>>;

export type TabsProps = { label: string; tabs: { id: string; label: string; panel: ReactNode }[]; initial: string; param?: string; look?: TabsLook };

export function Tabs({ label, tabs, initial, param = "tab", look = {} }: TabsProps) {
  const [open, setOpen] = useState(tabs.some((t) => t.id === initial) ? initial : tabs[0]?.id);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function choose(id: string, focus = false) {
    setOpen(id);
    const url = new URL(window.location.href);
    url.searchParams.set(param, id);
    window.history.replaceState(null, "", url);
    if (focus) refs.current[tabs.findIndex((t) => t.id === id)]?.focus();
  }

  function onKey(e: KeyboardEvent, i: number) {
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    choose(tabs[(to + tabs.length) % tabs.length]!.id, true);
  }

  return (
    <div>
      <div role="tablist" aria-label={label} className={look.list}>
        {tabs.map((t, i) => {
          const selected = t.id === open;
          return (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={selected}
              aria-controls={`panel-${t.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => choose(t.id)}
              onKeyDown={(e) => onKey(e, i)}
              className={selected ? (look.selected ?? look.tab) : look.tab}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={`panel-${t.id}`} aria-labelledby={`tab-${t.id}`} hidden={t.id !== open} className={look.panel}>
          {t.panel}
        </div>
      ))}
    </div>
  );
}
