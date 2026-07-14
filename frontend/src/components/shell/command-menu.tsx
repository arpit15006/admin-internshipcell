"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Search, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { NAV_ITEMS } from "./nav-config";

/**
 * Self-contained command palette (Ctrl/⌘+K). Built without `cmdk` — a plain
 * overlay + filtered, keyboard-navigable list — so it doesn't depend on a
 * third-party store that conflicts with our dialog primitives.
 */

interface CommandAction {
  label: string;
  icon: LucideIcon;
  group: string;
  run: (router: ReturnType<typeof useRouter>) => void;
}

export function CommandMenu() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  const actions: CommandAction[] = useMemo(
    () => [
      ...NAV_ITEMS.map((item) => ({
        label: item.label,
        icon: item.icon,
        group: "Navigation",
        run: (r: ReturnType<typeof useRouter>) => r.push(item.href),
      })),
      {
        label: "Create user",
        icon: Plus,
        group: "Actions",
        run: (r: ReturnType<typeof useRouter>) => r.push("/users?create=1"),
      },
    ],
    [],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter((a) => a.label.toLowerCase().includes(q));
  }, [actions, query]);

  // Reset highlight when the result set changes.
  useEffect(() => setActive(0), [query]);

  // Global open shortcut.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  // Focus the input + reset state when opened.
  useEffect(() => {
    if (open) {
      setQuery("");
      setActive(0);
      // focus after paint
      const t = setTimeout(() => inputRef.current?.focus(), 30);
      return () => clearTimeout(t);
    }
  }, [open]);

  const select = (action?: CommandAction) => {
    if (!action) return;
    setOpen(false);
    action.run(router);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      select(filtered[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  // Group the filtered results in order, preserving group headings.
  const groups = useMemo(() => {
    const map = new Map<string, { action: CommandAction; index: number }[]>();
    filtered.forEach((action, index) => {
      const list = map.get(action.group) ?? [];
      list.push({ action, index });
      map.set(action.group, list);
    });
    return [...map.entries()];
  }, [filtered]);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex h-9 w-full max-w-xs cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm text-muted-foreground transition-colors hover:bg-muted"
        aria-label="Open command menu"
      >
        <Search className="h-4 w-4" aria-hidden="true" />
        <span className="flex-1 text-left">Search…</span>
        <kbd className="pointer-events-none hidden rounded border border-border bg-muted px-1.5 font-mono text-[10px] sm:inline-block">
          ⌘K
        </kbd>
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh]"
          role="dialog"
          aria-modal="true"
          aria-label="Command menu"
        >
          {/* backdrop */}
          <div
            className="absolute inset-0 bg-foreground/20 backdrop-blur-[1px] animate-in fade-in-0"
            onClick={() => setOpen(false)}
          />
          {/* palette */}
          <div className="relative w-full max-w-lg overflow-hidden rounded-xl border border-border bg-popover shadow-2xl animate-in fade-in-0 zoom-in-95">
            <div className="flex items-center gap-2 border-b border-border px-3">
              <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder="Search pages and actions…"
                className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                aria-label="Search pages and actions"
              />
            </div>

            <div className="max-h-80 overflow-y-auto p-1.5">
              {filtered.length === 0 ? (
                <p className="px-3 py-8 text-center text-sm text-muted-foreground">
                  No results found.
                </p>
              ) : (
                groups.map(([group, items]) => (
                  <div key={group} className="mb-1">
                    <p className="px-2 py-1.5 text-xs font-medium text-muted-foreground">{group}</p>
                    {items.map(({ action, index }) => {
                      const Icon = action.icon;
                      return (
                        <button
                          key={action.label}
                          onMouseEnter={() => setActive(index)}
                          onClick={() => select(action)}
                          className={cn(
                            "flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2 py-2 text-left text-sm transition-colors",
                            index === active
                              ? "bg-accent text-accent-foreground"
                              : "text-foreground hover:bg-muted",
                          )}
                        >
                          <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                          {action.label}
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
