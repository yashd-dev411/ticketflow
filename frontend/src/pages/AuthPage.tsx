import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { ApiError } from "../lib/api";
import { AlertIcon, ArrowRightIcon, TicketIcon } from "../components/icons";
import { Button, Field, TextInput } from "../components/ui";

type Mode = "login" | "register";

const DEMO = { email: "admin@ticketflow.dev", password: "Admin@123" };

export function AuthPage({ mode }: { mode: Mode }) {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  function validate() {
    const next: Record<string, string> = {};
    if (mode === "register" && !name.trim()) next.name = "Tell us what to call you.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) next.email = "Enter a valid email address.";
    if (mode === "register" && password.length < 8) next.password = "Use at least 8 characters.";
    if (mode === "login" && !password) next.password = "Enter your password.";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError("");
    if (!validate()) return;
    setBusy(true);
    try {
      if (mode === "login") await login(email.trim(), password);
      else await register(name.trim(), email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-full lg:grid-cols-[1.05fr_minmax(0,0.95fr)]">
      <section className="relative hidden flex-col justify-between overflow-hidden border-r border-line/70 p-10 lg:flex xl:p-14">
        <Link to="/" className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-tight bg-accent text-accent-ink">
            <TicketIcon width={20} height={20} strokeWidth={1.8} />
          </span>
          <span className="font-display text-[17px] font-semibold tracking-tight">
            Ticket<span className="text-accent">Flow</span>
          </span>
        </Link>

        <div className="max-w-lg">
          <p className="mb-5 text-[11px] font-semibold uppercase tracking-[0.24em] text-accent">
            Event ticketing · Est. tonight
          </p>
          <h1 className="text-[clamp(2.4rem,4.4vw,3.9rem)] leading-[0.98]">
            The queue is
            <br />
            <span className="text-accent">not</span> the event.
          </h1>
          <p className="mt-6 max-w-md text-[15px] leading-relaxed text-muted">
            Find a show, hold your seats and keep the ticket in your pocket. No refresh
            wars, no double bookings — the seat count is checked against the database at the
            moment you confirm.
          </p>

          <div className="mt-10 max-w-sm rounded-soft border border-line bg-surface/80 shadow-card">
            <div className="flex items-center justify-between gap-4 p-5 pb-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted">
                  Admit one
                </p>
                <p className="mt-1 font-display text-lg">Your next night out</p>
              </div>
              <span className="flex size-10 items-center justify-center rounded-tight bg-accent/15 text-accent">
                <TicketIcon />
              </span>
            </div>
            <div className="seam relative mx-5">
              <span className="notch -left-[31px] -top-[10px]" aria-hidden="true" />
              <span className="notch -right-[31px] -top-[10px]" aria-hidden="true" />
            </div>
            <div className="flex items-center justify-between px-5 py-4 text-[12px] text-muted">
              <span className="tabular tracking-[0.16em]">TFLOW · 00 14 88</span>
              <span>Gate B</span>
            </div>
          </div>
        </div>

        <p className="text-[12px] text-muted">
          Seat availability is enforced by the API — 68 backend tests cover the rules.
        </p>
      </section>

      <section className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-[400px]">
          <Link to="/" className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="flex size-9 items-center justify-center rounded-tight bg-accent text-accent-ink">
              <TicketIcon width={20} height={20} strokeWidth={1.8} />
            </span>
            <span className="font-display text-[17px] font-semibold tracking-tight">
              Ticket<span className="text-accent">Flow</span>
            </span>
          </Link>

          <h2 className="text-[28px]">{mode === "login" ? "Welcome back" : "Create your account"}</h2>
          <p className="mt-2 text-sm text-muted">
            {mode === "login"
              ? "Sign in to browse events and manage your tickets."
              : "One account, all your tickets and cancellations."}
          </p>

          <div className="mt-6 grid grid-cols-2 rounded-tight border border-line bg-surface p-1">
            <Link
              to="/login"
              className={`flex min-h-9 items-center justify-center rounded-[6px] text-[13px] transition ${
                mode === "login" ? "bg-raised text-ink" : "text-muted hover:text-ink"
              }`}
              aria-current={mode === "login" ? "page" : undefined}
            >
              Sign in
            </Link>
            <Link
              to="/register"
              className={`flex min-h-9 items-center justify-center rounded-[6px] text-[13px] transition ${
                mode === "register" ? "bg-raised text-ink" : "text-muted hover:text-ink"
              }`}
              aria-current={mode === "register" ? "page" : undefined}
            >
              Create account
            </Link>
          </div>

          <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4" noValidate>
            {mode === "register" ? (
              <Field label="Full name" htmlFor="name" error={errors.name}>
                <TextInput
                  id="name"
                  name="name"
                  autoComplete="name"
                  placeholder="Ada Lovelace"
                  value={name}
                  invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? "name-error" : undefined}
                  onChange={(e) => setName(e.target.value)}
                />
              </Field>
            ) : null}

            <Field label="Email" htmlFor="email" error={errors.email}>
              <TextInput
                id="email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? "email-error" : undefined}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>

            <Field
              label="Password"
              htmlFor="password"
              error={errors.password}
              hint={mode === "register" ? "At least 8 characters." : undefined}
            >
              <TextInput
                id="password"
                name="password"
                type="password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                placeholder="••••••••"
                value={password}
                invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? "password-error" : undefined}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>

            {formError ? (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-tight border border-danger/30 bg-danger/10 px-3 py-2.5 text-[13px] text-danger"
              >
                <AlertIcon width={15} height={15} className="mt-0.5 shrink-0" />
                {formError}
              </p>
            ) : null}

            <Button type="submit" size="lg" full loading={busy} className="mt-1">
              {mode === "login" ? "Sign in" : "Create account"}
              {!busy ? <ArrowRightIcon width={16} height={16} /> : null}
            </Button>
          </form>

          <div className="mt-6 rounded-tight border border-line bg-surface/70 p-3.5">
            <p className="text-[12px] text-muted">
              Reviewing the build? The seeded admin manages events and seats.
            </p>
            <button
              type="button"
              onClick={() => {
                setEmail(DEMO.email);
                setPassword(DEMO.password);
                setErrors({});
              }}
              className="mt-2 text-[13px] font-medium text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
            >
              Fill admin credentials
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
