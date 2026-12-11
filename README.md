# TicketFlow — Event Ticket Booking System

A full-stack event ticketing app built test-first: an Express 5 + SQLite API, and a React 19 single-page
app that makes browsing, booking and cancelling feel like handling a real ticket.

Repository: <https://github.com/yashd-dev411/ticketflow>

The interesting part is not the form — it is that seats are re-checked against the database inside the
same transaction as the booking, so two people racing for the last seat cannot both win.

```
ticketflow/
├── backend/          Express 5 · TypeScript · node:sqlite · JWT
│   ├── src/          app, db, routes, services, middleware
│   ├── tests/        node:test + supertest suites
│   └── dist/         compiled output
├── frontend/         React 19 · React Router 7 · Tailwind CSS 4 · Rollup
│   ├── src/          pages, components, design tokens
│   ├── scripts/      static dev server with /api proxy, static copy
│   └── dist/         built bundle
├── prompts/          full AI chat history for this build (verbatim export)
└── README.md
```

## What it does

**Everyone (signed in)**

- Register and log in with email and password. Passwords are hashed with scrypt, sessions are JWTs.
- Browse every upcoming event as a card with date block, venue, price and live seat count.
- Search and filter by name, venue, category, date range and price range — the filter runs in the API.
- Open an event, pick 1–10 tickets, see the total, confirm. The Book button is disabled when an event is
  sold out or has already started.
- My bookings shows every ticket with its booking id, seat count and total. Cancel is a two-step action,
  and cancelling puts the seats straight back on sale.

**Administrators** (seeded account, see below)

- Create, edit and delete events. Event codes are unique; the API rejects duplicates.
- Add seats to an event (sells out, then the organiser releases more).
- Sell-through stats per listing and across all listings.

## Design direction

Late-night editorial rather than default-dashboard: an ink-dark canvas (`#0b0c10`), one warm amber accent
(`#f2b32b`), Space Grotesk for display type and Inter for text, tabular numerals everywhere a number can
change. Cards carry a perforated seam and punched notches — the ticket motif that gives the product its
name — and the confirmation panel is an actual ticket stub that tears into place when a booking lands.

Everything comes from one token set in `frontend/src/index.css` (`@theme` block): colour, two radii, two
shadows, two font families. No one-off hex values anywhere else.

## Prerequisites

- **Node.js 22.5 or newer** (the API uses the built-in `node:sqlite` module; developed on Node 24)
- npm 10+

## Run it locally

```bash
# 1. install everything (workspaces: backend + frontend)
npm install

# 2. optional — copy the env file and adjust
cp .env.example .env

# 3. run API (http://localhost:3001) and web (http://localhost:3000) together
npm run dev
```

Open **http://localhost:3000**.

The seeded administrator is created on first start:

| Email                  | Password    |
| ---------------------- | ----------- |
| `admin@ticketflow.dev` | `Admin@123` |

The sign-in screen has a "Fill admin credentials" button so you do not have to type them.

The local database file is `backend/ticketflow.sqlite` (git-ignored). It is created and migrated on
start, and currently holds four example listings created through the admin API. Delete the file to start
from an empty app — the empty states are designed too.

### Other scripts

```bash
npm run dev:backend      # API only, with tsc + node watch
npm run dev:frontend     # rebuilds the SPA, serves it on :3000, proxies /api to :3001
npm run build            # compile backend, bundle frontend (JS + Tailwind CSS)
npm start                # run the compiled API on :3001
npm test                 # backend test suite
```

Production shape: `npm run build`, then `npm start` for the API and `node frontend/scripts/serve.mjs` for
the static app (it proxies `/api` to the API, so both run on port 3000 behind one origin).

### Environment

| Variable        | Default                | Purpose                          |
| --------------- | ---------------------- | -------------------------------- |
| `PORT`          | `3001`                 | API port                         |
| `DB_PATH`       | `ticketflow.sqlite`    | SQLite file                      |
| `JWT_SECRET`    | `dev-only-secret-…`    | Token signing key                |
| `ADMIN_EMAIL`   | `admin@ticketflow.dev` | Seeded admin email               |
| `ADMIN_PASSWORD`| `Admin@123`            | Seeded admin password            |

## API

All responses are JSON. Errors are `{ "error": "message" }` with a matching status code.

| Method | Path                          | Auth  | Body / query                                                        |
| ------ | ----------------------------- | ----- | ------------------------------------------------------------------- |
| POST   | `/api/auth/register`          | –     | `{ name, email, password }` → `{ token, user }`                      |
| POST   | `/api/auth/login`             | –     | `{ email, password }` → `{ token, user }`                            |
| GET    | `/api/auth/me`                | user  | → `{ user }`                                                        |
| GET    | `/api/events`                 | user  | → `{ events }` (upcoming)                                            |
| GET    | `/api/events/search`          | user  | `?name=&venue=&category=&from=&to=&minPrice=&maxPrice=`               |
| GET    | `/api/events/:id`             | user  | → `{ event }`                                                       |
| POST   | `/api/events`                 | admin | `{ eventCode, name, venue, category, dateTime, ticketPrice, seatsAvailable }` |
| PUT    | `/api/events/:id`             | admin | any of the fields above                                             |
| DELETE | `/api/events/:id`             | admin | → `{ message }`; 409 if the event already has bookings             |
| PATCH  | `/api/events/:id/seats`       | admin | `{ seatsAvailable }` — set capacity                                 |
| POST   | `/api/events/:id/add-seats`   | admin | `{ seats }` — add to capacity                                       |
| POST   | `/api/events/:id/book`        | user  | `{ tickets }` → `{ booking }`                                       |
| GET    | `/api/bookings/me`            | user  | → `{ bookings }` (also `GET /api/bookings`)                         |
| POST   | `/api/bookings/:id/cancel`    | user  | → `{ booking }` with `status: "cancelled"`                          |

`category` is one of `concert`, `conference`, `sports`, `theatre`, `other`.

### Business rules enforced by the API

- **Unique event code** — creating or updating with a taken code is rejected.
- **Ticket count** — whole number, at least 1, never more than the seats available. A rejected booking
  leaves the seat count untouched.
- **No past events** — an event that has started cannot be booked.
- **Booking record** — user, event, ticket count, total price (unit price at booking time × tickets),
  booking timestamp and status are all stored. Later price changes never rewrite history.
- **Cancellation** — only the owner, only before the event starts, only once. Seats return immediately.

## Tests

The backend is developed test-first; commit history alternates red (`test: …`) and green (`feat: …`)
commits for each slice: auth, events, bookings.

```bash
cd backend
npx tsc -p tsconfig.test.json
node --test --test-isolation=none dist-test/tests/*.test.js
```

Test report from the last run on this machine:

```
ℹ tests 78
ℹ suites 17
ℹ pass 78
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 47494.9745
```

Coverage by area:

| Suite                                             | What it pins                                                              |
| ------------------------------------------------- | ------------------------------------------------------------------------- |
| auth — registration, login, admin access control   | hashing, duplicate emails, bad credentials, 401/403 boundaries             |
| events — CRUD, unique codes, search, seats         | validation messages, admin-only writes, every search filter, add-seats     |
| bookings — booking, listing, cancellation          | seat arithmetic, over-booking rejection, past events, ownership, double cancel |

**Note on running the tests:** plain `npm test` uses node's default test isolation, which spawns a child
process per file. In this Windows environment that spawn is blocked (`spawn EPERM`), so the suite is run
in-process with `--test-isolation=none` as above. Both invocations execute the same tests.

## Screenshots

Not captured in this environment — no browser automation was available in this session. The app is
running and verified through the API; to capture the gallery, start both servers and save screenshots of
these five screens to `docs/`:

1. `/login` — sign-in with the ticket hero (1440×900)
2. `/` — event grid with filters open
3. `/events/:id` — booking stub, then the same panel after booking
4. `/bookings` — bookings list with the cancel confirmation open
5. `/admin` — listings table with the "New event" dialog

Capture at 1440 wide and again at 390 wide for the responsive view.

## My AI Usage

**Which tools.** ML AI Code, used as a pair-programming agent with the model GPT 6.1R Sol for this
entire build. No other AI tool was used.

**How I used it.**

- *Test-first backend.* I gave the agent the assessment brief and had it write the failing test suite
  for each slice before implementation, then implement until green, one commit per half of the cycle. The
  red/green commit pairs in `git log` are that workflow, not a reconstruction.
- *Contract work.* When the brief's endpoint names were compared against the first implementation, the
  agent found `POST /api/events/:id/book` and `POST /api/events/:id/add-seats` were missing and added
  them with tests in the same style.
- *Frontend.* I set the design direction (late-night editorial, amber accent, ticket-stub motif) and the
  agent built the tokens, components and pages against it. A smoke test through the running stack found
  one real bug in the process: the admin form sent free-text categories while the API only accepts the
  five-value enum, so creation failed with a 400. That was fixed in the client.
- *Review.* I ran the suite, the typecheck and the production build myself after every change, and drove
  the API end-to-end through the browser-facing origin to check the proxy, login, booking, cancellation
  and seat restoration.

**Reflection.** AI is fastest where the shape of the work is already decided — boilerplate, repetitive
test scaffolding, CSS scaffolding from a fixed token set. It is weakest exactly where a human reviewer
adds value: knowing that a free-text category field contradicts the API contract, or that a Book button
nested inside a card link is invalid HTML. The workflow that worked was tight loops: small brief, run the
real thing, read the output, correct. Where I skipped the loop, defects survived to the next step. I also
kept the agent away from the parts I wanted to be able to defend in an interview: the transaction and
seat-check design, the booking record's price snapshot, and the test cases that pin them.

Every commit made with the agent carries a `Co-authored-by:` trailer.

## Assumptions

- Currency is shown in INR (`₹`) with tabular numerals; the API stores plain numbers, so another format
  is a one-line change in `frontend/src/lib/format.ts`.
- Categories are the five values the API validates. The UI offers them as a select instead of free text.
- The app is dark-only by design; there is no light theme to keep the single art direction intact.
