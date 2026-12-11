import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import type { Booking } from "../lib/types";
import { formatDateTime, formatPrice, isPast, parts, plural } from "../lib/format";
import { Badge, Button, EmptyState, ErrorState, Skeleton } from "../components/ui";
import { CalendarIcon, PinIcon, TicketIcon } from "../components/icons";

function BookingSkeleton() {
  return (
    <div className="flex items-center gap-4 rounded-soft border border-line bg-surface p-5">
      <Skeleton className="h-16 w-14" />
      <div className="flex-1 space-y-2.5">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3 w-1/3" />
      </div>
      <Skeleton className="h-9 w-24" />
    </div>
  );
}

export function MyBookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [cancelling, setCancelling] = useState<number | null>(null);
  const [actionError, setActionError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.bookings();
      setBookings(res.bookings);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load your bookings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function cancel(id: number) {
    setCancelling(id);
    setActionError("");
    try {
      const res = await api.cancelBooking(id);
      setBookings((current) => current.map((b) => (b.id === id ? res.booking : b)));
      setConfirming(null);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Could not cancel that booking.");
    } finally {
      setCancelling(null);
    }
  }

  const sorted = useMemo(
    () =>
      [...bookings].sort((a, b) => {
        const aPast = isPast(a.event.dateTime) || a.status === "cancelled";
        const bPast = isPast(b.event.dateTime) || b.status === "cancelled";
        if (aPast !== bPast) return aPast ? 1 : -1;
        return new Date(a.event.dateTime).getTime() - new Date(b.event.dateTime).getTime();
      }),
    [bookings],
  );

  const upcoming = sorted.filter((b) => b.status === "confirmed" && !isPast(b.event.dateTime));
  const ticketsHeld = upcoming.reduce((sum, b) => sum + b.numberOfTickets, 0);

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-4 border-b border-line/70 pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-accent">
            Your tickets
          </p>
          <h1 className="mt-3 text-[clamp(2rem,4.2vw,3rem)]">My bookings</h1>
          <p className="mt-3 text-[15px] text-muted">
            Cancel here and the seats go back on sale immediately — no email, no phone call.
          </p>
        </div>
        {!loading && !error ? (
          <div className="flex gap-6 text-sm">
            <div>
              <p className="font-display text-2xl tabular">{upcoming.length}</p>
              <p className="text-[12px] text-muted">{plural(upcoming.length, "booking")} ahead</p>
            </div>
            <div>
              <p className="font-display text-2xl tabular">{ticketsHeld}</p>
              <p className="text-[12px] text-muted">{plural(ticketsHeld, "seat")} held</p>
            </div>
          </div>
        ) : null}
      </header>

      {actionError ? (
        <p
          role="alert"
          className="rounded-tight border border-danger/30 bg-danger/10 px-3 py-2.5 text-[13px] text-danger"
        >
          {actionError}
        </p>
      ) : null}

      {error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : loading ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <BookingSkeleton key={i} />
          ))}
        </div>
      ) : sorted.length === 0 ? (
        <EmptyState
          title="No tickets yet"
          description="When you book an event it lands here with the booking id, seat count and total — ready to show at the door."
          action={
            <Link to="/">
              <Button>
                <TicketIcon width={16} height={16} />
                Browse events
              </Button>
            </Link>
          }
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {sorted.map((booking) => {
            const date = parts(booking.event.dateTime);
            const cancelled = booking.status === "cancelled";
            const past = isPast(booking.event.dateTime);
            return (
              <li
                key={booking.id}
                className={`relative overflow-hidden rounded-soft border bg-surface transition-colors ${
                  cancelled ? "border-line/60 opacity-70" : "border-line hover:border-line-strong"
                }`}
              >
                <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
                  <div className="flex w-14 shrink-0 flex-col items-center rounded-tight border border-line bg-bg py-2">
                    <span className="font-display text-xl leading-none tabular">{date.day}</span>
                    <span className="mt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-accent">
                      {date.month}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <Badge tone={cancelled ? "neutral" : past ? "neutral" : "ok"}>
                        {cancelled ? "Cancelled" : past ? "Past" : "Confirmed"}
                      </Badge>
                      <span className="text-[11px] uppercase tracking-[0.14em] text-muted tabular">
                        Booking #{booking.id}
                      </span>
                    </div>
                    <h2 className={`text-[17px] leading-snug ${cancelled ? "text-muted line-through" : ""}`}>
                      <Link to={`/events/${booking.event.id}`} className="hover:underline underline-offset-4">
                        {booking.event.name}
                      </Link>
                    </h2>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
                      <span className="inline-flex items-center gap-1.5">
                        <PinIcon width={14} height={14} />
                        {booking.event.venue}
                      </span>
                      <span className="inline-flex items-center gap-1.5 tabular">
                        <CalendarIcon width={14} height={14} />
                        {formatDateTime(booking.event.dateTime)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-end justify-between gap-4 sm:flex-col sm:items-end sm:gap-1">
                    <p className="font-display text-lg tabular">{formatPrice(booking.totalPrice)}</p>
                    <p className="text-[12px] text-muted tabular">
                      {booking.numberOfTickets} {plural(booking.numberOfTickets, "ticket")}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 sm:shrink-0">
                    {cancelled || past ? (
                      <Link to={`/events/${booking.event.id}`}>
                        <Button variant="ghost" size="sm">
                          View event
                        </Button>
                      </Link>
                    ) : confirming === booking.id ? (
                      <>
                        <Button
                          variant="danger"
                          size="sm"
                          loading={cancelling === booking.id}
                          onClick={() => void cancel(booking.id)}
                        >
                          Confirm cancel
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setConfirming(null)}>
                          Keep
                        </Button>
                      </>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setConfirming(booking.id);
                          setActionError("");
                        }}
                      >
                        Cancel booking
                      </Button>
                    )}
                  </div>
                </div>

                {confirming === booking.id ? (
                  <p className="rise border-t border-line/70 bg-raised/50 px-5 py-2.5 text-[12px] text-muted">
                    Cancelling releases {booking.numberOfTickets}{" "}
                    {plural(booking.numberOfTickets, "seat")} back to the event straight away.
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
