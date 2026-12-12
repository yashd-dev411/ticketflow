const API_BASE =
  import.meta.env.VITE_API_URL ??
  "https://ticketflowbackend-production.up.railway.app";

import type { Booking, EventInput, EventItem, User } from "./types";


const TOKEN_KEY = "ticketflow.token";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function readToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function writeToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage may be unavailable; the token then lives for this page only */
  }
}

let memoryToken: string | null = null;

function currentToken(): string | null {
  return memoryToken ?? readToken();
}

function setToken(token: string | null) {
  memoryToken = token;
  writeToken(token);
}

// A failed request may mean the stored session is gone. Ask the session endpoint
// directly (not through request(), to avoid looping); a network failure keeps the
// session so the real error reaches the caller.
async function endSessionIfRejected(token: string): Promise<void> {
  let accepted = true;
  try {
    const res = await fetch("/api/auth/me", { headers: { authorization: `Bearer ${token}` } });
    accepted = res.ok;
  } catch {
    accepted = true;
  }
  if (!accepted) {
    setToken(null);
    window.dispatchEvent(new Event("ticketflow:unauthorized"));
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body) headers.set("content-type", "application/json");
  const token = currentToken();
  if (token) headers.set("authorization", `Bearer ${token}`);

  let res: Response;
  try {
    res = await fetch(path, { ...init, headers });
  } catch {
    throw new ApiError(0, "Cannot reach the server. Check that the API is running.");
  }

  const isJson = (res.headers.get("content-type") ?? "").includes("application/json");
  const body = isJson ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    if (token) await endSessionIfRejected(token);
    const message =
      (body && typeof body.error === "string" && body.error) ||
      `Request failed (${res.status})`;
    throw new ApiError(res.status, message);
  }

  return body as T;
}

export interface SearchFilters {
  name?: string;
  venue?: string;
  category?: string;
  from?: string;
  to?: string;
  minPrice?: string;
  maxPrice?: string;
}

function toQuery(filters: SearchFilters): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (typeof value === "string" && value.trim()) params.set(key, value.trim());
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export const api = {
  register(input: { name: string; email: string; password: string }) {
    return request<{ token: string; user: User }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
  login(input: { email: string; password: string }) {
    return request<{ token: string; user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
  me() {
    return request<{ user: User }>("/api/auth/me");
  },
  events() {
    return request<{ events: EventItem[] }>("/api/events");
  },
  search(filters: SearchFilters) {
    return request<{ events: EventItem[] }>(`/api/events/search${toQuery(filters)}`);
  },
  event(id: number | string) {
    return request<{ event: EventItem }>(`/api/events/${id}`);
  },
  createEvent(input: EventInput) {
    return request<{ event: EventItem }>("/api/events", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
  updateEvent(id: number, input: Partial<EventInput>) {
    return request<{ event: EventItem }>(`/api/events/${id}`, {
      method: "PUT",
      body: JSON.stringify(input),
    });
  },
  deleteEvent(id: number) {
    return request<{ message: string }>(`/api/events/${id}`, { method: "DELETE" });
  },
  addSeats(id: number, seats: number) {
    return request<{ event: EventItem }>(`/api/events/${id}/add-seats`, {
      method: "POST",
      body: JSON.stringify({ seats }),
    });
  },
  book(eventId: number, tickets: number) {
    return request<{ booking: Booking }>(`/api/events/${eventId}/book`, {
      method: "POST",
      body: JSON.stringify({ tickets }),
    });
  },
  bookings() {
    return request<{ bookings: Booking[] }>("/api/bookings/me");
  },
  cancelBooking(id: number) {
    return request<{ booking: Booking }>(`/api/bookings/${id}/cancel`, { method: "POST" });
  },
  persistToken(token: string | null) {
    setToken(token);
  },
  token() {
    return currentToken();
  },
};
