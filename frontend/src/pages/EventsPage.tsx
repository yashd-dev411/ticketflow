import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import type { EventItem } from "../lib/types";
import { EventCard, EventCardSkeleton } from "../components/EventCard";
import { CATEGORIES } from "../lib/categories";
import { Button, EmptyState, ErrorState, Field, TextInput } from "../components/ui";
import { SearchIcon } from "../components/icons";
import { plural } from "../lib/format";

interface Filters {
  name: string;
  venue: string;
  category: string;
  from: string;
  to: string;
  minPrice: string;
  maxPrice: string;
}

const EMPTY: Filters = { name: "", venue: "", category: "", from: "", to: "", minPrice: "", maxPrice: "" };

export function EventsPage() {
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const requestId = useRef(0);

  const active = useMemo(
    () => Object.values(filters).some((value) => value.trim() !== ""),
    [filters],
  );

  const load = useCallback(
    async (next: Filters) => {
      const id = ++requestId.current;
      setLoading(true);
      setError(null);
      try {
        const hasFilters = Object.values(next).some((value) => value.trim() !== "");
        const res = hasFilters ? await api.search(next) : await api.events();
        if (id !== requestId.current) return;
        setEvents(res.events);
      } catch (err) {
        if (id !== requestId.current) return;
        setError(err instanceof ApiError ? err.message : "Could not load events.");
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void load(filters);
    }, active ? 280 : 0);
    return () => clearTimeout(timer);
  }, [filters, active, load]);

  function update<K extends keyof Filters>(key: K, value: string) {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void load(filters);
  }

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-6 border-b border-line/70 pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-accent">
            What&apos;s on
          </p>
          <h1 className="mt-3 text-[clamp(2rem,4.2vw,3.1rem)]">Find your next night out</h1>
          <p className="mt-3 max-w-xl text-[15px] text-muted">
            Live music, comedy, conferences and workshops — every listing shows the seats the
            database says are actually free.
          </p>
        </div>
        <p className="shrink-0 text-sm text-muted tabular">
          {loading ? "Searching…" : `${events.length} ${plural(events.length, "event")}`}
        </p>
      </header>

      <form onSubmit={onSubmit} className="flex flex-col gap-4" role="search">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <label htmlFor="q" className="sr-only">
              Search events by name
            </label>
            <TextInput
              id="q"
              name="q"
              placeholder="Search by event name"
              className="min-h-11 pl-10"
              value={filters.name}
              onChange={(e) => update("name", e.target.value)}
            />
          </div>
          <div className="flex gap-3">
            <Button
              type="button"
              variant="outline"
              className="sm:w-auto"
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              aria-controls="advanced-filters"
            >
              Filters
              {active ? (
                <span className="ml-1 inline-flex size-5 items-center justify-center rounded-full bg-accent text-[11px] font-semibold text-accent-ink">
                  {Object.values(filters).filter((v) => v.trim()).length}
                </span>
              ) : null}
            </Button>
            <Button type="submit" className="flex-1 sm:flex-none">
              Search
            </Button>
          </div>
        </div>

        {showFilters ? (
          <div
            id="advanced-filters"
            className="rise grid gap-4 rounded-soft border border-line bg-surface/70 p-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <Field label="Venue" htmlFor="venue">
              <TextInput
                id="venue"
                placeholder="Any venue"
                value={filters.venue}
                onChange={(e) => update("venue", e.target.value)}
              />
            </Field>
            <Field label="Category" htmlFor="category">
              <select
                id="category"
                className="field min-h-[42px]"
                value={filters.category}
                onChange={(e) => update("category", e.target.value)}
              >
                <option value="">Any category</option>
                {CATEGORIES.map((category) => (
                  <option key={category.value} value={category.value}>
                    {category.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="From" htmlFor="from">
              <TextInput
                id="from"
                type="date"
                value={filters.from}
                onChange={(e) => update("from", e.target.value)}
              />
            </Field>
            <Field label="To" htmlFor="to">
              <TextInput
                id="to"
                type="date"
                value={filters.to}
                onChange={(e) => update("to", e.target.value)}
              />
            </Field>
            <Field label="Min price" htmlFor="minPrice">
              <TextInput
                id="minPrice"
                type="number"
                min={0}
                inputMode="numeric"
                placeholder="0"
                value={filters.minPrice}
                onChange={(e) => update("minPrice", e.target.value)}
              />
            </Field>
            <Field label="Max price" htmlFor="maxPrice">
              <TextInput
                id="maxPrice"
                type="number"
                min={0}
                inputMode="numeric"
                placeholder="Any"
                value={filters.maxPrice}
                onChange={(e) => update("maxPrice", e.target.value)}
              />
            </Field>
            <div className="flex items-end sm:col-span-2 lg:col-span-4">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setFilters(EMPTY)}
                disabled={!active}
              >
                Clear all filters
              </Button>
            </div>
          </div>
        ) : null}
      </form>

      {error ? (
        <ErrorState message={error} onRetry={() => void load(filters)} />
      ) : loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <EventCardSkeleton key={i} />
          ))}
        </div>
      ) : events.length === 0 ? (
        <EmptyState
          title="No events match that"
          description={
            active
              ? "Try a wider date range, a different venue, or clear the filters to see everything on sale."
              : "Nothing is on sale right now. Check back soon — new listings appear here as venues publish them."
          }
          action={
            active ? (
              <Button variant="outline" onClick={() => setFilters(EMPTY)}>
                Clear filters
              </Button>
            ) : (
              <Button variant="outline" onClick={() => void load(filters)}>
                Refresh
              </Button>
            )
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {events.map((event, index) => (
            <EventCard key={event.id} event={event} index={index} />
          ))}
        </div>
      )}

      <p className="text-[12px] text-muted">
        Looking for the listing tools?{" "}
        <Link to="/admin" className="text-accent underline decoration-accent/40 underline-offset-4">
          Admin console
        </Link>{" "}
        is available to administrators.
      </p>
    </div>
  );
}
