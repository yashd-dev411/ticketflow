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
├── prompts/          every agent run of this chat, exported unedited
└── README.md
```

## What it does

**Everyone (signed in)**

- Register and log in with email and password. Passwords are hashed with bcrypt (cost 10), sessions are
  JWTs valid for 12 hours.
- Browse every upcoming event as a card with date block, venue, price and live seat count.
- Search and filter by name, venue, category, date range and price range — the filter runs in the API.
- Open an event, choose any number of tickets up to the seats available, see the total, confirm. The Book
  button is disabled when an event is sold out or has already started.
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

The work itself ran inside the agent runs exported in `prompts/`: each slice's tests and implementation
were written and run there, then committed back-to-back once the slice worked — the six red/green commits
between 18:45:50 and 18:49:10 sit seconds apart for that reason, and the four commits at 19:12 appear in
run 2's export as explicit `git commit` commands. The gaps measure the batching of the commits, not the
time the work behind them took.

```bash
cd backend
npx tsc -p tsconfig.test.json
node --test --test-isolation=none dist-test/tests/*.test.js
```

Test report from the last run on this machine:

```
ℹ tests 81
ℹ suites 18
ℹ pass 81
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 21201.4695
```

Coverage by area:

| Suite                                             | What it pins                                                              |
| ------------------------------------------------- | ------------------------------------------------------------------------- |
| auth — registration, login, admin access control   | hashing, duplicate emails, bad credentials, 401/403 boundaries, bad JSON, 404 routes |
| events — CRUD, unique codes, search, seats         | validation messages, admin-only writes, every search filter, add-seats, seat totals held above booked tickets |
| bookings — booking, listing, cancellation          | seat arithmetic, over-booking rejection, past events, ownership, double cancel |

**Note on running the tests:** `npm test` runs the suite in-process (`--test-isolation=none`), because
on Windows node's default isolation spawns a child process per file, which restricted environments
block (`spawn EPERM`). The same 81 tests execute; only the process model differs.

## Screenshots

Captured from the running app on desktop; the originals live in `ScreenShots/`.

| Sign-in | Event grid |
| --- | --- |
| <img src="ScreenShots/Login%20Page.png" alt="Sign-in page with the ticket hero" width="430"> | <img src="ScreenShots/Home%20Page.png" alt="Event grid with search and filters" width="430"> |
| **`/login`** — sign in or register; the seeded admin credentials are one click away. | **`/`** — every card shows the seats the database reports as free right now. |

| Event detail | Booking confirmed |
| --- | --- |
| <img src="ScreenShots/Booking%20Page.png" alt="Event detail page with the ticket panel" width="430"> | <img src="ScreenShots/Booked.png" alt="Confirmed booking stub" width="430"> |
| **`/events/:id`** — choose a quantity up to the seats free, then confirm in one step. | **After booking** — the stub carries the booking id and the seat count drops by the tickets taken. |

| My bookings | Admin console |
| --- | --- |
| <img src="ScreenShots/MyBookings.png" alt="My bookings list with confirmed and cancelled tickets" width="430"> | <img src="ScreenShots/Admin%20View.png" alt="Admin console listing events" width="430"> |
| **`/bookings`** — cancel a ticket and the seats go straight back on sale. | **`/admin`** — create events, release extra seats, edit or delete listings. |

## My AI Usage

**Which tools.** ML AI Code, with the model GPT, was the only AI tool used — in two separate
chats:

- **The build chat.** The agent wrote the entire application here. Every run of it — prompts, model
  replies, tool calls and their results — is exported unedited in `prompts/` (runs 1–32, indexed in
  `prompts/README.md`), so the split below can be checked against it.
- **The audit chat.** A second ML AI Code chat was used to audit the repository against the assessment
  brief (endpoint contract, business rules, AI-policy compliance). Its findings were pasted into the
  build chat — they are the opening prompts of runs 24, 28, 29 and 32 — and acted on there. The tool
  could not share or re-open that chat, so, as the brief instructs, the complete record of the audit
  messages forwarded into the build chat is pasted in prompts/audit-chat-ml-ai-code.md. The tool could
  not export the full native session files, so this file contains the messages exactly as they were
  received and applied.

**What the agent wrote.** All of the application code in this repository: the Express 5 + SQLite
backend and its test suites, the React single-page app, the build and dev-server scripts, the CI
workflow, and the first drafts of this README and the API notes. The backend was built test-first at my
direction, one failing-test commit followed by one implementation commit per slice, which is what the
red/green pairs in `git log` are. That includes the parts that carry the product: the booking
transaction and its seat re-check, the price snapshot stored on each booking, the cancellation and seat
restoration path, and the tests that pin them.

**What I did.** I set the brief and the design direction — late-night editorial, amber accent,
ticket-stub motif — and made the decisions the code follows: the endpoint contract from the assessment,
the seat rules, cancellation behaviour and the admin console's scope. I reviewed every diff, ran the
suite, typecheck and production build after each change, and verified the app end to end against the
running stack: sign-in, search and filters, booking, cancellation, seats going back on sale, and the
admin console. Defects found in that loop were fixed in it, including the admin form sending free-text
categories the API rejects with a 400, the delete dialog promising what the API refuses with a 409, and
a cancelled booking blanking the page until reload. I also commissioned the independent audit in the
second chat, checked its findings against the brief myself, and directed the fixes: the co-author
trailers, the restored AI-usage section, the complete `prompts/` exports and the commit-timeline
explanation. Test count, endpoint names and the delete rules were checked line by line against the brief.

**Reflection.** The agent is fastest where the shape of the work is already decided — boilerplate,
repetitive test scaffolding, CSS built from a fixed token set. It is weakest exactly where a human
reviewer adds value: noticing that a free-text category field contradicts the API's enum, that the
delete dialog promised behaviour the API refuses, or that a Book button nested inside a card link is
invalid HTML. The workflow that worked was a tight loop: small brief, run the real thing, read the
output, correct. Where I skipped the loop, defects survived to the next step. Using a second chat as an
independent reviewer caught what the build chat could not see about itself — including an earlier
version of this very section that understated the agent's role; the exports show that correction
happening. My contribution is the direction, the decisions, the review and the verification; the code
itself is the agent's, and claiming otherwise would contradict the exports in `prompts/`.

**Commits.** Every commit in this repository was made with the agent and carries a
`Co-authored-by: ML AI Code <mlai-code@users.noreply.github.com>` trailer. On Dec 12 the history was
rewritten solely to append those trailers — every tree, author date and committer date is unchanged, but
every hash changed — so the hashes quoted inside the exports in `prompts/` (for example `e97f0fc`,
`01ce3c5`) name the pre-rewrite commits and no longer resolve in `git log`.

## Assumptions

- Currency is shown in INR (`₹`) with tabular numerals; the API stores plain numbers, so another format
  is a one-line change in `frontend/src/lib/format.ts`.
- Categories are the five values the API validates. The UI offers them as a select instead of free text.
- The app is dark-only by design; there is no light theme to keep the single art direction intact.
