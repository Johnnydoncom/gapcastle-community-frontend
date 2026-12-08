"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, MapPin, Search, X } from "lucide-react";
import { api } from "@/lib/api";
import type { DeliveryArea } from "@/lib/types";
import { cn } from "@/lib/utils";

type AreasResponse = { data: DeliveryArea[]; available: boolean; message?: string };

/** Areas per state are fetched once per page and shared between pickers. */
const areaCache = new Map<number, Promise<AreasResponse>>();

function loadAreas(stateId: number): Promise<AreasResponse> {
  if (!areaCache.has(stateId)) {
    const request = api.get<AreasResponse>("delivery/areas", { state_id: stateId }).catch(() => {
      areaCache.delete(stateId);
      return { data: [], available: false } as AreasResponse;
    });
    areaCache.set(stateId, request);
  }
  return areaCache.get(stateId)!;
}

/**
 * The courier's delivery areas (Redspeed towns) for a state. `available` is false when
 * the courier list could not be loaded — callers fall back to a free-text city.
 */
export function useDeliveryAreas(stateId: number | null) {
  const [result, setResult] = useState<{ stateId: number | null; areas: DeliveryArea[]; available: boolean }>({ stateId: null, areas: [], available: true });

  useEffect(() => {
    if (!stateId) return;
    let active = true;
    loadAreas(stateId).then((response) => {
      if (active) setResult({ stateId, areas: response.data, available: response.available });
    });
    return () => {
      active = false;
    };
  }, [stateId]);

  const loading = !!stateId && result.stateId !== stateId;
  return { areas: loading ? [] : result.areas, available: loading || result.available, loading };
}

export const areaKey = (area: Pick<DeliveryArea, "city_code" | "id">) => `${area.city_code}:${area.id}`;

/**
 * A type-ahead picker for delivery areas. Works with touch and keyboard: type to filter,
 * arrow keys to move, Enter to choose, Escape to close. Shows the courier city when a
 * state is served by more than one (e.g. Lagos Mainland and Lagos Island).
 */
export function AreaPicker({
  id,
  areas,
  value,
  onChange,
  loading = false,
  invalid = false,
  placeholder = "Search your area, e.g. Yaba",
}: {
  id: string;
  areas: DeliveryArea[];
  value: DeliveryArea | null;
  onChange: (area: DeliveryArea | null) => void;
  loading?: boolean;
  invalid?: boolean;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();
  const showCity = useMemo(() => new Set(areas.map((area) => area.city_code)).size > 1, [areas]);

  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    const filtered = term
      ? areas.filter((area) => area.name.toLowerCase().includes(term) || area.city_name.toLowerCase().includes(term))
      : areas;
    // Names that start with the search come first.
    return [...filtered]
      .sort((a, b) => Number(b.name.toLowerCase().startsWith(term)) - Number(a.name.toLowerCase().startsWith(term)))
      .slice(0, 60);
  }, [areas, query]);

  useEffect(() => {
    function close(event: MouseEvent | TouchEvent) {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", close);
    document.addEventListener("touchstart", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("touchstart", close);
    };
  }, []);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${highlight}"]`)?.scrollIntoView({ block: "nearest" });
  }, [highlight]);

  function choose(area: DeliveryArea) {
    onChange(area);
    setQuery("");
    setOpen(false);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setHighlight((current) => Math.min(current + 1, matches.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlight((current) => Math.max(current - 1, 0));
    } else if (event.key === "Enter" && open && matches[highlight]) {
      event.preventDefault();
      choose(matches[highlight]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  const label = value ? (showCity ? `${value.name} · ${value.city_name}` : value.name) : "";

  return (
    <div ref={wrapperRef} className="relative">
      <div className="relative">
        {open ? (
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        ) : (
          <MapPin className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        )}
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-invalid={invalid}
          autoComplete="off"
          disabled={loading}
          value={open ? query : label}
          placeholder={loading ? "Loading delivery areas…" : value ? label : placeholder}
          onFocus={() => {
            setOpen(true);
            setHighlight(0);
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            setHighlight(0);
          }}
          onKeyDown={onKeyDown}
          className={cn(
            "flex h-12 w-full rounded-xl border border-input bg-background pl-10 pr-10 text-base shadow-xs outline-none transition-[color,box-shadow] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-wait disabled:opacity-60 sm:text-sm",
            invalid && "border-destructive ring-destructive/20",
          )}
        />
        <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground">
          {loading ? <Loader2 className="size-4 animate-spin" /> : <ChevronDown className="size-4" />}
        </span>
        {value && !open && (
          <button
            type="button"
            aria-label="Clear area"
            onClick={() => onChange(null)}
            className="absolute right-9 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      {open && !loading && (
        <ul
          id={listId}
          ref={listRef}
          role="listbox"
          className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-72 overflow-y-auto overscroll-contain rounded-2xl border border-border bg-popover p-1.5 shadow-float"
        >
          {matches.length === 0 ? (
            <li className="px-3 py-3 text-sm text-muted-foreground">No area matches “{query}”. Try a nearby area or your LGA.</li>
          ) : (
            matches.map((area, index) => {
              const selected = value ? areaKey(value) === areaKey(area) : false;
              return (
                <li
                  key={areaKey(area)}
                  role="option"
                  aria-selected={selected}
                  data-index={index}
                  onMouseEnter={() => setHighlight(index)}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(area)}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm",
                    index === highlight && "bg-primary-50",
                    selected && "font-semibold text-primary",
                  )}
                >
                  <span className="min-w-0 truncate">{area.name}</span>
                  <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                    {showCity && area.city_name}
                    {selected && <Check className="size-4 text-primary" />}
                  </span>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
