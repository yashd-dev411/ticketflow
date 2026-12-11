import type { ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { LogoutIcon, TicketIcon } from "./icons";

function navClass({ isActive }: { isActive: boolean }) {
  return [
    "relative inline-flex min-h-11 items-center rounded-tight px-3 text-sm transition-colors duration-150",
    isActive ? "text-ink" : "text-muted hover:text-ink",
    isActive ? "after:absolute after:inset-x-3 after:-bottom-px after:h-[2px] after:bg-accent" : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function Layout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="flex min-h-full flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-tight focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-ink"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-30 border-b border-line/80 bg-bg/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:px-6 lg:px-8">
          <NavLink to="/" className="flex items-center gap-2.5" aria-label="TicketFlow home">
            <span className="flex size-9 items-center justify-center rounded-tight bg-accent text-accent-ink">
              <TicketIcon width={20} height={20} strokeWidth={1.8} />
            </span>
            <span className="font-display text-[17px] font-semibold tracking-tight">
              Ticket<span className="text-accent">Flow</span>
            </span>
          </NavLink>

          <nav className="order-3 flex w-full items-center gap-1 sm:order-none sm:w-auto" aria-label="Main">
            <NavLink to="/" end className={navClass}>
              Browse
            </NavLink>
            <NavLink to="/bookings" className={navClass}>
              My bookings
            </NavLink>
            {user?.role === "admin" ? (
              <NavLink to="/admin" className={navClass}>
                Admin
              </NavLink>
            ) : null}
          </nav>

          <div className="ml-auto flex items-center gap-3">
            {user ? (
              <>
                <span className="hidden text-right text-[13px] leading-tight sm:block">
                  <span className="block text-ink">{user.name}</span>
                  <span className="block text-muted">{user.role === "admin" ? "Administrator" : "Member"}</span>
                </span>
                <span
                  className="flex size-9 items-center justify-center rounded-full border border-line bg-raised font-display text-sm text-accent sm:hidden"
                  aria-hidden="true"
                >
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    navigate("/login");
                  }}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-tight px-2 text-sm text-muted transition hover:text-ink"
                  aria-label="Sign out"
                >
                  <LogoutIcon />
                  <span className="hidden sm:inline">Sign out</span>
                </button>
              </>
            ) : null}
          </div>
        </div>
      </header>

      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-8 sm:px-6 lg:px-8">
        {children}
      </main>

      <footer className="border-t border-line/70 py-6">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 text-[12px] text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>TicketFlow — event ticketing built test-first with Express, SQLite and React.</p>
          <p className="tabular">Prices include all fees</p>
        </div>
      </footer>
    </div>
  );
}
