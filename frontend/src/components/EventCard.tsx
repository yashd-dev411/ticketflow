import { Link } from "react-router-dom";
import type { EventItem } from "../lib/types";
import { formatPrice, isPast, parts, relativeDay } from "../lib/format";
import { categoryLabel } from "../lib/categories";
import { PinIcon, UsersIcon } from "./icons";
import { Badge } from "./ui";

export function EventCard({ event, index = 0 }: { event: EventItem; index?: number }) {
  const date = parts(event.dateTime);
  const soldOut = event.seatsAvailable <= 0;
  const past = isPast(event.dateTime);
  const low = !soldOut && event.seatsAvailable <= 10;
  const bookable = !soldOut && !past;
  const href = `/events/${event.id}`;

  return (
    <article
      style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
      className="rise group relative flex flex-col overflow-hidden rounded-soft border border-line bg-surface transition-[border-color,transform] duration-200 ease-out hover:-translate-y-0.5 hover:border-line-strong focus-within:-translate-y-0.5"
    >
      <div className="flex items-start gap-4 p-5 pb-4">
        <div className="flex w-14 shrink-0 flex-col items-center rounded-tight border border-line bg-bg py-2">
          <span className="font-display text-xl leading-none tracking-tight tabular">{date.day}</span>
          <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-accent">
            {date.month}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            <Badge>{categoryLabel(event.category)}</Badge>
            {past ? (
              <Badge>Past</Badge>
            ) : soldOut ? (
              <Badge tone="danger">Sold out</Badge>
            ) : low ? (
              <Badge tone="accent">{event.seatsAvailable} left</Badge>
            ) : null}
          </div>
          <h3 className="line-clamp-2 text-[17px] leading-snug text-ink decoration-1 underline-offset-4 group-hover:underline">
            <Link to={href} className="after:absolute after:inset-0 after:content-['']">
              {event.name}
            </Link>
          </h3>
        </div>
      </div>

      <div className="seam mx-5" />

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-4 text-[13px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <PinIcon width={15} height={15} />
          <span className="truncate">{event.venue}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 tabular">
          <UsersIcon width={15} height={15} />
          {soldOut ? "No seats" : `${event.seatsAvailable} seats`}
        </span>
      </div>

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-line/70 bg-raised/40 px-5 py-3.5">
        <div>
          <span className="font-display text-base tabular">{formatPrice(event.ticketPrice)}</span>
          <span className="ml-2 text-[12px] text-muted">{relativeDay(event.dateTime)}</span>
        </div>
        {bookable ? (
          <Link
            to={href}
            className="relative z-10 inline-flex min-h-9 items-center justify-center rounded-tight border border-accent bg-accent px-3.5 text-[13px] font-medium text-accent-ink transition-colors duration-150 hover:bg-[#ffc347] active:translate-y-px"
          >
            Book
          </Link>
        ) : (
          <button
            type="button"
            disabled
            className="relative z-10 inline-flex min-h-9 cursor-not-allowed items-center justify-center rounded-tight border border-line px-3.5 text-[13px] text-muted/70"
          >
            {past ? "Ended" : "Sold out"}
          </button>
        )}
      </div>
    </article>
  );
}

export function EventCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-soft border border-line bg-surface">
      <div className="flex gap-4 p-5">
        <div className="skeleton h-16 w-14 shrink-0" />
        <div className="flex-1 space-y-2.5 pt-1">
          <div className="skeleton h-3 w-20" />
          <div className="skeleton h-4 w-full" />
          <div className="skeleton h-4 w-2/3" />
        </div>
      </div>
      <div className="seam mx-5" />
      <div className="flex justify-between px-5 py-4">
        <div className="skeleton h-3 w-28" />
        <div className="skeleton h-9 w-16" />
      </div>
    </div>
  );
}
