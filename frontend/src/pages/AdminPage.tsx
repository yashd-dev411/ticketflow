import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import type { EventInput, EventItem } from "../lib/types";
import { formatDateTime, formatPrice, isPast, plural, toLocalInput } from "../lib/format";
import { CATEGORIES, categoryLabel } from "../lib/categories";
import { Badge, Button, Dialog, EmptyState, ErrorState, Field, Skeleton, TextInput } from "../components/ui";
import { AlertIcon, PencilIcon, PlusIcon, TrashIcon } from "../components/icons";

type FormState = {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: string;
  ticketPrice: string;
  seatsAvailable: string;
};

const BLANK: FormState = {
  eventCode: "",
  name: "",
  venue: "",
  category: "",
  dateTime: "",
  ticketPrice: "",
  seatsAvailable: "",
};

function toForm(event: EventItem): FormState {
  return {
    eventCode: event.eventCode,
    name: event.name,
    venue: event.venue,
    category: event.category,
    dateTime: toLocalInput(event.dateTime),
    ticketPrice: String(event.ticketPrice),
    seatsAvailable: String(event.totalSeats),
  };
}

export function AdminPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editing, setEditing] = useState<EventItem | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(BLANK);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const [seatTarget, setSeatTarget] = useState<EventItem | null>(null);
  const [seatCount, setSeatCount] = useState("10");
  const [seatError, setSeatError] = useState("");
  const [seatSaving, setSeatSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<EventItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.events();
      setEvents(res.events);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load events.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openCreate() {
    setEditing(null);
    setForm(BLANK);
    setFormErrors({});
    setFormError("");
    setFormOpen(true);
  }

  function openEdit(event: EventItem) {
    setEditing(event);
    setForm(toForm(event));
    setFormErrors({});
    setFormError("");
    setFormOpen(true);
  }

  function validateForm() {
    const next: Record<string, string> = {};
    if (!form.eventCode.trim()) next.eventCode = "A unique event code is required.";
    if (!form.name.trim()) next.name = "Give the event a name.";
    if (!form.venue.trim()) next.venue = "Where is it happening?";
    if (!form.category) next.category = "Choose a category.";
    if (!form.dateTime) next.dateTime = "Pick a date and time.";
    else if (!editing && new Date(form.dateTime).getTime() < Date.now())
      next.dateTime = "New events must be in the future.";
    const price = Number(form.ticketPrice);
    if (form.ticketPrice === "" || !Number.isFinite(price) || price < 0)
      next.ticketPrice = "Enter a price of 0 or more.";
    if (!editing) {
      const seats = Number(form.seatsAvailable);
      if (!Number.isInteger(seats) || seats < 1) next.seatsAvailable = "At least one seat.";
    }
    setFormErrors(next);
    return Object.keys(next).length === 0;
  }

  async function submitForm(submit: FormEvent) {
    submit.preventDefault();
    setFormError("");
    if (!validateForm()) return;
    setSaving(true);
    const payload: EventInput = {
      eventCode: form.eventCode.trim().toUpperCase(),
      name: form.name.trim(),
      venue: form.venue.trim(),
      category: form.category,
      dateTime: new Date(form.dateTime).toISOString(),
      ticketPrice: Number(form.ticketPrice),
      seatsAvailable: Number(form.seatsAvailable),
    };
    try {
      if (editing) {
        const { seatsAvailable: _ignored, ...rest } = payload;
        await api.updateEvent(editing.id, rest);
      } else {
        await api.createEvent(payload);
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Could not save this event.");
    } finally {
      setSaving(false);
    }
  }

  async function submitSeats(submit: FormEvent) {
    submit.preventDefault();
    if (!seatTarget) return;
    const extra = Number(seatCount);
    if (!Number.isInteger(extra) || extra < 1) {
      setSeatError("Enter a whole number of seats to add.");
      return;
    }
    setSeatSaving(true);
    setSeatError("");
    try {
      await api.addSeats(seatTarget.id, extra);
      setSeatTarget(null);
      setSeatCount("10");
      await load();
    } catch (err) {
      setSeatError(err instanceof ApiError ? err.message : "Could not add seats.");
    } finally {
      setSeatSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteEvent(deleteTarget.id);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not delete the event.");
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const totals = events.reduce(
    (acc, event) => {
      acc.capacity += event.totalSeats;
      acc.free += event.seatsAvailable;
      return acc;
    },
    { capacity: 0, free: 0 },
  );
  const booked = totals.capacity - totals.free;
  const sellThrough = totals.capacity ? Math.round((booked / totals.capacity) * 100) : 0;

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-5 border-b border-line/70 pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-accent">
            Admin console
          </p>
          <h1 className="mt-3 text-[clamp(2rem,4.2vw,3rem)]">Run the listings</h1>
          <p className="mt-3 max-w-xl text-[15px] text-muted">
            Create events, release extra seats when a show sells out, and retire listings that
            are no longer happening.
          </p>
        </div>
        <Button onClick={openCreate} className="shrink-0">
          <PlusIcon width={16} height={16} />
          New event
        </Button>
      </header>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-soft border border-line bg-line sm:grid-cols-4">
        {[
          { label: "Live events", value: String(events.length) },
          { label: "Total seats", value: String(totals.capacity) },
          { label: "Seats booked", value: String(booked) },
          { label: "Sell-through", value: `${sellThrough}%` },
        ].map((stat) => (
          <div key={stat.label} className="bg-surface px-4 py-4">
            <dt className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
              {stat.label}
            </dt>
            <dd className="mt-1 font-display text-2xl tabular">{stat.value}</dd>
          </div>
        ))}
      </dl>

      {error ? (
        <ErrorState message={error} onRetry={() => void load()} />
      ) : loading ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : events.length === 0 ? (
        <EmptyState
          title="No events listed"
          description="Publish the first event and it appears to everyone browsing for something to do."
          action={
            <Button onClick={openCreate}>
              <PlusIcon width={16} height={16} />
              Create an event
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-soft border border-line">
          <div className="hidden bg-raised/60 px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted md:grid md:grid-cols-[minmax(0,2.4fr)_1.15fr_0.9fr_1fr_auto] md:gap-4">
            <span>Event</span>
            <span>When</span>
            <span>Price</span>
            <span>Seats</span>
            <span className="sr-only">Actions</span>
          </div>
          <ul className="divide-y divide-line bg-surface">
            {events.map((event) => {
              const past = isPast(event.dateTime);
              const sold = event.totalSeats - event.seatsAvailable;
              const pct = event.totalSeats ? Math.min(100, Math.round((sold / event.totalSeats) * 100)) : 0;
              return (
                <li
                  key={event.id}
                  className="grid gap-3 px-4 py-4 transition-colors hover:bg-raised/30 md:grid-cols-[minmax(0,2.4fr)_1.15fr_0.9fr_1fr_auto] md:items-center md:gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] uppercase tracking-[0.14em] text-muted tabular">
                        {event.eventCode}
                      </span>
                      <Badge>{categoryLabel(event.category)}</Badge>
                      {past ? <Badge tone="neutral">Past</Badge> : null}
                    </div>
                    <p className="mt-1 truncate font-medium">{event.name}</p>
                    <p className="truncate text-[12px] text-muted">{event.venue}</p>
                  </div>

                  <p className="text-[13px] text-muted tabular">
                    <span className="mr-1 md:hidden">When: </span>
                    {formatDateTime(event.dateTime)}
                  </p>

                  <p className="text-[13px] tabular">
                    <span className="mr-1 text-muted md:hidden">Price: </span>
                    {formatPrice(event.ticketPrice)}
                  </p>

                  <div>
                    <p className="text-[13px] tabular">
                      <span className="text-muted">{event.seatsAvailable} free</span>
                      <span className="text-muted"> / {event.totalSeats}</span>
                    </p>
                    <div
                      className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-line"
                      role="img"
                      aria-label={`${pct}% sold — ${sold} of ${event.totalSeats} seats booked`}
                    >
                      <div
                        className={`h-full rounded-full ${pct >= 90 ? "bg-danger" : "bg-accent"}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1 md:justify-end">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSeatTarget(event);
                        setSeatCount("10");
                        setSeatError("");
                      }}
                      aria-label={`Add seats to ${event.name}`}
                    >
                      <PlusIcon width={15} height={15} />
                      Seats
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openEdit(event)}
                      aria-label={`Edit ${event.name}`}
                    >
                      <PencilIcon width={15} height={15} />
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteTarget(event)}
                      aria-label={`Delete ${event.name}`}
                      className="text-danger hover:bg-danger/10 hover:text-danger"
                    >
                      <TrashIcon width={15} height={15} />
                      Delete
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <p className="text-[12px] text-muted">
        Need the attendee view?{" "}
        <Link to="/" className="text-accent underline decoration-accent/40 underline-offset-4">
          Browse events
        </Link>{" "}
        as a customer would.
      </p>

      <Dialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Edit event" : "New event"}
        description={
          editing
            ? "Changes go live immediately. Seat capacity is adjusted with the Seats action."
            : "Every field is validated by the API too — the same rules as the tests."
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setFormOpen(false)} type="button">
              Cancel
            </Button>
            <Button type="submit" form="event-form" loading={saving}>
              {editing ? "Save changes" : "Publish event"}
            </Button>
          </>
        }
      >
        <form id="event-form" onSubmit={submitForm} className="flex flex-col gap-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Event name" htmlFor="f-name" error={formErrors.name}>
              <TextInput
                id="f-name"
                value={form.name}
                invalid={Boolean(formErrors.name)}
                placeholder="Midnight Jazz at the Blue Room"
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </Field>
            <Field label="Event code" htmlFor="f-code" error={formErrors.eventCode} hint="Unique, e.g. JAZZ-014">
              <TextInput
                id="f-code"
                value={form.eventCode}
                invalid={Boolean(formErrors.eventCode)}
                placeholder="JAZZ-014"
                onChange={(e) => setForm({ ...form, eventCode: e.target.value })}
              />
            </Field>
            <Field label="Venue" htmlFor="f-venue" error={formErrors.venue}>
              <TextInput
                id="f-venue"
                value={form.venue}
                invalid={Boolean(formErrors.venue)}
                placeholder="Blue Room, Bandra"
                onChange={(e) => setForm({ ...form, venue: e.target.value })}
              />
            </Field>
            <Field label="Category" htmlFor="f-category" error={formErrors.category}>
              <select
                id="f-category"
                className="field"
                value={form.category}
                aria-invalid={Boolean(formErrors.category) || undefined}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                <option value="">Choose a category</option>
                {CATEGORIES.map((category) => (
                  <option key={category.value} value={category.value}>
                    {category.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Date and time" htmlFor="f-when" error={formErrors.dateTime}>
              <TextInput
                id="f-when"
                type="datetime-local"
                value={form.dateTime}
                invalid={Boolean(formErrors.dateTime)}
                onChange={(e) => setForm({ ...form, dateTime: e.target.value })}
              />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Price (₹)" htmlFor="f-price" error={formErrors.ticketPrice}>
                <TextInput
                  id="f-price"
                  type="number"
                  min={0}
                  step="0.01"
                  value={form.ticketPrice}
                  invalid={Boolean(formErrors.ticketPrice)}
                  placeholder="499"
                  onChange={(e) => setForm({ ...form, ticketPrice: e.target.value })}
                />
              </Field>
              <Field
                label="Seats"
                htmlFor="f-seats"
                error={formErrors.seatsAvailable}
                hint={editing ? "Use Seats to change" : undefined}
              >
                <TextInput
                  id="f-seats"
                  type="number"
                  min={1}
                  value={form.seatsAvailable}
                  disabled={Boolean(editing)}
                  invalid={Boolean(formErrors.seatsAvailable)}
                  placeholder="120"
                  onChange={(e) => setForm({ ...form, seatsAvailable: e.target.value })}
                />
              </Field>
            </div>
          </div>

          {formError ? (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-tight border border-danger/30 bg-danger/10 px-3 py-2.5 text-[13px] text-danger"
            >
              <AlertIcon width={15} height={15} className="mt-0.5 shrink-0" />
              {formError}
            </p>
          ) : null}
        </form>
      </Dialog>

      <Dialog
        open={Boolean(seatTarget)}
        onClose={() => setSeatTarget(null)}
        title="Add seats"
        description={
          seatTarget
            ? `${seatTarget.name} currently seats ${seatTarget.totalSeats}. Extra seats go on sale immediately.`
            : undefined
        }
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setSeatTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" form="seat-form" loading={seatSaving}>
              Add seats
            </Button>
          </>
        }
      >
        <form id="seat-form" onSubmit={submitSeats} className="flex flex-col gap-4" noValidate>
          <Field label="Seats to add" htmlFor="seat-count" error={seatError}>
            <TextInput
              id="seat-count"
              type="number"
              min={1}
              value={seatCount}
              invalid={Boolean(seatError)}
              onChange={(e) => setSeatCount(e.target.value)}
            />
          </Field>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete this event?"
        description={
          deleteTarget
            ? `${deleteTarget.name} and its ${plural(deleteTarget.totalSeats, "seat")} will disappear from the listings. This cannot be undone.`
            : undefined
        }
        footer={
          <>
            <Button variant="ghost" type="button" onClick={() => setDeleteTarget(null)}>
              Keep event
            </Button>
            <Button variant="danger" loading={deleting} onClick={() => void confirmDelete()}>
              <TrashIcon width={16} height={16} />
              Delete event
            </Button>
          </>
        }
      >
        <p className="text-[13px] text-muted">
          An event can only be deleted while no tickets have been sold. Once it has a booking the API
          refuses the delete, so the listing and its booking records stay intact.
        </p>
      </Dialog>
    </div>
  );
}
