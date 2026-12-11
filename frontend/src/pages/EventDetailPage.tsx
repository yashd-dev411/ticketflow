import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import type { Booking, EventItem } from "../lib/types";
import { formatDateTime, formatPrice, isPast, parts, plural, relativeDay } from "../lib/format";
import { categoryLabel } from "../lib/categories";
import { Button, ErrorState, Skeleton } from "../components/ui";
import {
  ArrowRightIcon,
  CalendarIcon,
  CheckIcon,
  MinusIcon,
  PinIcon,
  PlusIcon,
  TicketIcon,
  UsersIcon,
} from "../components/icons";

export function EventDetailPage() {
  const { id = "" } = useParams();
  const [event, setEvent] = useState<EventItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tickets, setTickets] = useState(1);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [bookingError, setBookingError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.event(id);
      setEvent(res.event);
      setTickets((current) => Math.min(current, Math.max(1, res.event.seatsAvailable)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load this event.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const maxTickets = Math.max(1, event?.seatsAvailable ?? 0);
  const past = event ? isPast(event.dateTime) : false;

  async function confirm() {
    if (!event) return;
    setSubmitting(true);
    setBookingError("");
    try {
      const res = await api.book(event.id, tickets);
      setBooking(res.booking);
      setEvent((current) =>
        current ? { ...current, seatsAvailable: current.seatsAvailable - tickets } : current,
      );
    } catch (err) {
      const message = err instanceof ApiError ? err.message : "Booking failed. Try again.";
      setBookingError(message);
      void api
        .event(event.id)
        .then((res) => {
          setEvent(res.event);
          setTickets((current) => Math.min(current, Math.max(1, res.event.seatsAvailable)));
        })
        .catch(() => undefined);
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-12 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-40 w-full" />
        </div>
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="flex flex-col gap-6">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-[13px] text-muted transition hover:text-ink"
        >
          <ArrowRightIcon width={15} height={15} className="rotate-180" />
          All events
        </Link>
        <ErrorState
          title="This event is not available"
          message={error ?? "Event unavailable."}
          onRetry={() => void load()}
        />
      </div>
    );
  }

  const date = parts(event.dateTime);
  const total = event.ticketPrice * tickets;

  return (
    <div className="flex flex-col gap-6">
      <Link
        to="/"
        className="inline-flex items-center gap-2 text-[13px] text-muted transition hover:text-ink"
      >
        <ArrowRightIcon width={15} height={15} className="rotate-180" />
        All events
      </Link>

      <div className="grid items-start gap-8 lg:grid-cols-[1fr_380px]">
        <article>
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-accent">
            {categoryLabel(event.category)} · {relativeDay(event.dateTime)}
          </p>
          <h1 className="mt-3 text-[clamp(2rem,4.6vw,3.4rem)]">{event.name}</h1>

          <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-muted">
            <span className="inline-flex items-center gap-2">
              <PinIcon />
              {event.venue}
            </span>
            <span className="inline-flex items-center gap-2 tabular">
              <CalendarIcon />
              {formatDateTime(event.dateTime)}
            </span>
            <span className="inline-flex items-center gap-2 tabular">
              <UsersIcon />
              {event.seatsAvailable} of {event.totalSeats} seats free
            </span>
          </div>

          <div className="seam my-8" />

          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-soft border border-line bg-line sm:grid-cols-4">
            {[
              { label: "Date", value: `${date.weekday} ${date.dayMonth}` },
              { label: "Doors", value: date.time },
              { label: "Price", value: formatPrice(event.ticketPrice) },
              { label: "Event code", value: event.eventCode },
            ].map((fact) => (
              <div key={fact.label} className="bg-surface px-4 py-4">
                <dt className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">
                  {fact.label}
                </dt>
                <dd className="mt-1.5 font-display text-[15px] tabular">{fact.value}</dd>
              </div>
            ))}
          </dl>

          <section className="mt-10" aria-labelledby="how-it-works">
            <h2 id="how-it-works" className="text-xl">
              How booking works here
            </h2>
            <ol className="mt-4 grid gap-4 sm:grid-cols-3">
              {[
                {
                  title: "Pick your seats",
                  body: "Type the number of tickets you need, up to the seats the database reports as free right now.",
                },
                {
                  title: "Confirm in one tap",
                  body: "The API re-checks availability and writes the booking in a single atomic step, so two people cannot take the same seat.",
                },
                {
                  title: "Cancel any time",
                  body: "Every ticket can be released from My bookings — the seats go straight back on sale.",
                },
              ].map((step, index) => (
                <li key={step.title} className="rounded-soft border border-line bg-surface/60 p-4">
                  <span className="font-display text-sm text-accent tabular">0{index + 1}</span>
                  <h3 className="mt-2 text-[15px]">{step.title}</h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{step.body}</p>
                </li>
              ))}
            </ol>
          </section>
        </article>

        <aside className="lg:sticky lg:top-24">
          {booking ? (
            <div className="tear relative overflow-hidden rounded-soft border border-accent/40 bg-surface shadow-lift">
              <div className="flex items-center justify-between gap-3 bg-accent px-5 py-3 text-accent-ink">
                <span className="inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.18em]">
                  <CheckIcon width={15} height={15} /> Booked
                </span>
                <span className="text-[12px] font-medium tabular">#{booking.id}</span>
              </div>

              <div className="p-5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted">
                  Admit {booking.numberOfTickets}
                </p>
                <h2 className="mt-1.5 text-xl leading-tight">{event.name}</h2>
                <p className="mt-1 text-[13px] text-muted">{event.venue}</p>

                <div className="seam relative my-5">
                  <span className="notch -left-[30px] -top-[10px]" aria-hidden="true" />
                  <span className="notch -right-[30px] -top-[10px]" aria-hidden="true" />
                </div>

                <div className="flex items-end justify-between">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.16em] text-muted">Total paid</p>
                    <p className="font-display text-2xl tabular">{formatPrice(booking.totalPrice)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] uppercase tracking-[0.16em] text-muted">When</p>
                    <p className="text-[13px] tabular">{formatDateTime(event.dateTime)}</p>
                  </div>
                </div>

                <p className="mt-5 flex items-start gap-2 rounded-tight bg-raised px-3 py-2.5 text-[12px] text-muted">
                  <TicketIcon width={15} height={15} className="mt-0.5 shrink-0 text-accent" />
                  Show this booking id at the door. {plural(booking.numberOfTickets, "Seat")} released
                  automatically if you cancel.
                </p>
              </div>

              <div className="flex flex-col gap-2 border-t border-line/70 p-4">
                <Link to="/bookings" className="contents">
                  <Button full>
                    View my bookings
                    <ArrowRightIcon width={16} height={16} />
                  </Button>
                </Link>
                <Button
                  variant="ghost"
                  full
                  onClick={() => {
                    setBooking(null);
                    setTickets(1);
                  }}
                >
                  Book more tickets
                </Button>
              </div>
            </div>
          ) : (
            <div className="relative overflow-hidden rounded-soft border border-line bg-surface shadow-card">
              <div className="p-5">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted">
                    Tickets
                  </p>
                  <span className="font-display text-lg tabular">{formatPrice(event.ticketPrice)}<span className="text-[12px] text-muted"> each</span></span>
                </div>

                <div className="seam relative my-5">
                  <span className="notch -left-[30px] -top-[10px]" aria-hidden="true" />
                  <span className="notch -right-[30px] -top-[10px]" aria-hidden="true" />
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p id="qty-label" className="text-[13px] font-medium">
                      Quantity
                    </p>
                    <p className="mt-0.5 text-[12px] text-muted tabular">
                      {event.seatsAvailable > 0
                        ? `${event.seatsAvailable} ${plural(event.seatsAvailable, "seat")} available`
                        : "Sold out"}
                    </p>
                  </div>
                  <div
                    className="flex items-center gap-1 rounded-tight border border-line bg-bg p-1"
                    role="group"
                    aria-labelledby="qty-label"
                  >
                    <button
                      type="button"
                      className="flex size-10 items-center justify-center rounded-[6px] text-muted transition hover:bg-raised hover:text-ink disabled:opacity-35 disabled:hover:bg-transparent"
                      onClick={() => setTickets((n) => Math.max(1, n - 1))}
                      disabled={tickets <= 1 || past}
                      aria-label="Remove one ticket"
                    >
                      <MinusIcon />
                    </button>
                    <input
                      type="number"
                      id="qty"
                      inputMode="numeric"
                      min={1}
                      max={maxTickets}
                      value={tickets}
                      disabled={past || event.seatsAvailable < 1}
                      onChange={(e) => {
                        const next = Math.floor(Number(e.target.value));
                        setTickets(
                          Number.isFinite(next) ? Math.min(Math.max(1, next), maxTickets) : 1,
                        );
                      }}
                      aria-labelledby="qty-label"
                      className="w-12 bg-transparent text-center font-display text-base tabular focus:outline-none [appearance:textfield] disabled:opacity-40 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                    />
                    <button
                      type="button"
                      className="flex size-10 items-center justify-center rounded-[6px] text-muted transition hover:bg-raised hover:text-ink disabled:opacity-35 disabled:hover:bg-transparent"
                      onClick={() => setTickets((n) => Math.min(maxTickets, n + 1))}
                      disabled={tickets >= maxTickets || past}
                      aria-label="Add one ticket"
                    >
                      <PlusIcon />
                    </button>
                  </div>
                </div>

                <dl className="mt-5 space-y-2 text-[13px]">
                  <div className="flex justify-between text-muted">
                    <dt className="tabular">
                      {formatPrice(event.ticketPrice)} × {tickets} {plural(tickets, "ticket")}
                    </dt>
                    <dd className="tabular">{formatPrice(total)}</dd>
                  </div>
                  <div className="flex justify-between border-t border-line pt-2 text-ink">
                    <dt>Total</dt>
                    <dd className="font-display text-lg tabular">{formatPrice(total)}</dd>
                  </div>
                </dl>

                {bookingError ? (
                  <p
                    role="alert"
                    className="mt-4 rounded-tight border border-danger/30 bg-danger/10 px-3 py-2.5 text-[13px] text-danger"
                  >
                    {bookingError}
                  </p>
                ) : null}

                <Button
                  full
                  size="lg"
                  className="mt-5"
                  onClick={() => void confirm()}
                  loading={submitting}
                  disabled={past || event.seatsAvailable <= 0 || maxTickets < 1}
                >
                  {past
                    ? "Event has passed"
                    : event.seatsAvailable <= 0
                      ? "Sold out"
                      : `Confirm booking`}
                </Button>
                <p className="mt-3 text-center text-[11px] text-muted">
                  Seats are held only once the booking is saved.
                </p>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
