# PingBoard

Self-hosted API uptime monitor. Register the HTTP endpoints you depend on, check them on a schedule, record status and response time, and get incidents opened and resolved automatically, with a dashboard for uptime, latency and open incidents.

![Dashboard](docs/screenshots/dashboard.png)

## Tech stack

| Layer | Technology |
| --- | --- |
| Database | MongoDB with Mongoose |
| API | Node.js and Express 5, `express-validator`, JWT auth with bcrypt, Helmet, CORS, rate limiting |
| Client | React 19 and Vite, React Router, plain CSS |
| Tests | Jest, Supertest and in-memory MongoDB (server); Vitest, jsdom and Testing Library (client) |

## Features

- **Checks on a schedule.** Each active monitor is requested on its own interval (30 s to 24 h) with a timeout. Every result (status, response time, error) is stored for 30 days.
- **Automatic incidents.** After 3 consecutive failures an incident opens. The next passing check resolves it and records how long it lasted. You can add notes to any incident.
- **Stats.** Uptime %, average and p95 latency per monitor over 24 h, 7 d or 30 d.
- **Dashboard.** Fleet summary, a 3D orbit of your monitors, response-time charts, recent checks and an open-incident banner. It has light and dark themes, and every status shows a glyph and a word, not only a colour.
- **CSV export** of a monitor's check history.
- **Public status page.** You can share a read-only page at `/status/<slug>`, then rotate or turn off its link at any time.
- **QA tracker.** Group saved HTTP test cases into projects, run them manually or together, and have bugs opened for failing cases and resolved when they pass again. Includes analytics and CSV export.
- **Activity feed.** A per-user log of what changed, newest first.
- **Sign out that revokes tokens.** Logging out invalidates every token issued so far.
- **SSRF protection.** Private, loopback and metadata addresses are rejected when a monitor is saved and checked again before every request.

## Screenshots

| Monitors | Monitor detail |
| --- | --- |
| ![Monitors](docs/screenshots/monitors.png) | ![Monitor detail](docs/screenshots/monitor-detail.png) |

| Incidents | Sign in |
| --- | --- |
| ![Incidents](docs/screenshots/incidents.png) | ![Sign in](docs/screenshots/login.png) |

## Architecture

![PingBoard system architecture: React client, Express API, scheduler, MongoDB and monitored endpoints](docs/media/launchcheck_architecture_github.png)

[![PingBoard launch video (50 s). Click to play.](docs/media/pingboard-launch.jpg)](docs/media/pingboard-launch.mp4)

*Launch video, 50 s. Click the image to open the MP4.*

```
React client (Vite)  --/api (JSON, Bearer JWT)-->  Express API  -->  MongoDB
                                                    |
                                                    +-- scheduler (in the API process) --> checks your endpoints
```

- `client/src/`: `pages/` (routes), `components/`, `hooks/` (`useAuth`, `useResource`), `api/` (all HTTP calls, one place).
- `server/src/`: layered as route, controller, service, model. Routes validate input with `express-validator`, controllers stay thin, business rules live in plain service functions in `services/`, and Mongoose models in `models/`.
- The scheduler (`services/schedulerService.js`) runs inside the API process, requests each active monitor on its interval, stores a check, and opens or resolves incidents. Set `SCHEDULER_ENABLED=false` to turn it off.
- Every user-owned query is scoped to the signed-in user, and another user's resource returns 404.
- Auth is a bearer-header JWT (no cookies). Every error response is `{ "error": { "message", "details"? } }`.

## Quick start

Requires Node.js and a reachable MongoDB 7.0 or later (local, Docker/Podman, or an Atlas free cluster).

```bash
# MongoDB in a container, if you don't have one running
docker run -d --name pingboard-mongo -p 27017:27017 mongo:8

cp server/.env.example server/.env   # set JWT_SECRET
cp client/.env.example client/.env
npm install --prefix server
npm install --prefix client
npm run seed --prefix server         # optional demo data
npm run dev                          # API on :5000 and client on :5173; Ctrl+C stops both
```

The seed creates `demo@pingboard.dev` / `pingboard-demo` with six monitors, a week of check history and a few incidents. It replaces that demo user's data each time it runs and leaves other users alone.

## Commands

Run from the project root.

| Command | What it does |
| --- | --- |
| `npm run dev` | API and client together; Ctrl+C stops both |
| `npm run dev --prefix server` | API with reload on save (http://localhost:5000) |
| `npm start --prefix server` | API for production |
| `npm run seed --prefix server` | Load the demo account and history |
| `npm test --prefix server` | Jest and Supertest against an in-memory MongoDB |
| `npm test --prefix client` | Vitest component, form and API-client tests |
| `npm run dev --prefix client` | Client dev server (http://localhost:5173), proxies `/api` to the API |
| `npm run build --prefix client` | Production build into `client/dist` |
| `npm run lint --prefix server`, `npm run lint --prefix client` | Lint |

`GET /api/health` returns 200 `{ status: "ok", db: "up" }`, or 503 when MongoDB is unreachable.

## Configuration

`server/.env`:

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `MONGODB_URI` | yes | | MongoDB connection string |
| `JWT_SECRET` | yes | | Secret used to sign auth tokens (32+ random characters) |
| `JWT_EXPIRES_IN` | no | `7d` | Token lifetime |
| `PORT` | no | `5000` | API port |
| `CLIENT_ORIGIN` | no | `http://localhost:5173` | Origin allowed by CORS |
| `NODE_ENV` | no | `development` | Runtime environment |
| `TRUST_PROXY` | no | `0` | Number of reverse proxies in front of the API (1 behind a single nginx, Caddy or load balancer). Rate limits use the client IP, so set this when deploying behind a proxy. Setting it higher than your real number of proxies lets clients spoof their IP |
| `CHECK_FAILURE_THRESHOLD` | no | `3` | Consecutive failures before an incident opens (1 to 20) |
| `SCHEDULER_ENABLED` | no | `true` | Set to `false` to run the API without background checks |

`client/.env`:

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | `/api` | API base URL; set a full URL when the API is served from another origin |

## Rate limits

| Scope | Limit |
| --- | --- |
| `/api/auth/*` | 20 requests per 15 minutes |
| Other authenticated routes | 300 per minute |
| `POST /api/monitors/:id/check` | 10 per minute |
| `/api/public/status/:slug` | 60 per minute |

Going over a limit returns 429 with the standard error shape.

## Auth API

Errors use `{ "error": { "message": "...", "details": [...] } }`. Passwords must be 8 to 72 bytes.

```bash
# Register (201 -> { token, user }); duplicate email returns 409
curl -X POST http://localhost:5000/api/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"email":"you@example.com","password":"password123"}'

# Login (200 -> { token, user }); bad credentials return 401
curl -X POST http://localhost:5000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"you@example.com","password":"password123"}'

# Sign out (204); revokes every token issued so far
curl -X POST http://localhost:5000/api/auth/logout -H 'Authorization: Bearer <token>'

# Current user (200 -> { user }); missing or invalid token returns 401
curl http://localhost:5000/api/auth/me -H 'Authorization: Bearer <token>'
```

## Monitors API

All routes require `Authorization: Bearer <token>` and only ever touch the caller's own monitors. A monitor owned by someone else, a missing id and a malformed id all return the same 404.

| Route | Success | Errors |
| --- | --- | --- |
| `POST /api/monitors` | 201 `{ monitor }` | 400, 401 |
| `GET /api/monitors` | 200 `{ monitors }`, newest first | 401 |
| `GET /api/monitors/:id` | 200 `{ monitor }` | 401, 404 |
| `PATCH /api/monitors/:id` | 200 `{ monitor }`; at least one editable field required | 400, 401, 404 |
| `DELETE /api/monitors/:id` | 204 | 401, 404 |
| `POST /api/monitors/:id/pause` | 200 `{ monitor }` with `active: false` | 401, 404 |
| `POST /api/monitors/:id/resume` | 200 `{ monitor }` with `active: true` | 401, 404 |

Fields (numbers must be JSON integers, not strings):

| Field | Rule | Default |
| --- | --- | --- |
| `name` | required, 1 to 100 characters | |
| `url` | required, `http` or `https` URL, at most 2048 characters | |
| `method` | `GET`, `HEAD` or `POST` | `GET` |
| `expectedStatus` | 100 to 599 | `200` |
| `intervalSeconds` | 30 to 86400 | `60` |
| `timeoutMs` | 1000 to 30000 | `10000` |

`active`, `consecutiveFailures`, `lastCheckedAt` and `owner` are server-controlled and ignored if sent.

### URL safety and limits

- A monitor URL is rejected with 400 (`details[0].field` is `url`) when its host is, or resolves to, a private, loopback, link-local, carrier-grade NAT, multicast or reserved address, or a cloud-metadata address such as `169.254.169.254`. This covers `localhost`, `*.localhost`, `*.internal`, IPv6 (`::1`, `fc00::/7`, `fe80::/10`), IPv4-mapped IPv6 and encoded IPv4 forms such as `http://2130706433` or `http://127.1`. A hostname is blocked if any of its DNS answers is blocked. URLs with credentials (`user:pass@host`) and non-standard ports below 1024 (anything except 80 and 443) are rejected too.
- The check runs on create, and on edit when `url` changes. A hostname that does not resolve is accepted.
- A user can own at most 20 monitors (paused ones count); creating more returns 409.
- The check engine validates the resolved address again right before every request, so a DNS change after creation cannot reach a blocked address.

```bash
curl -X POST http://localhost:5000/api/monitors \
  -H 'Authorization: Bearer <token>' -H 'Content-Type: application/json' \
  -d '{"name":"Orders API","url":"https://api.example.com/health"}'
```

Monitor extras:

| Route | Success | Notes |
| --- | --- | --- |
| `POST /api/monitors/:id/check` | 200 `{ result, monitor }` | Runs a check now |
| `GET /api/monitors/:id/stats?range=24h\|7d\|30d` | 200 `{ stats }` | Uptime %, average and p95 latency, response-time series |
| `GET /api/monitors/:id/checks?limit=&before=` | 200 `{ checks }` | Newest first; `limit` 1 to 500, `before` an ISO date for paging |
| `GET /api/monitors/:id/checks.csv` | 200 `text/csv` | Full retained history as a download |

## Incidents API

Requires auth; scoped to the caller's monitors.

| Route | Success | Notes |
| --- | --- | --- |
| `GET /api/incidents?status=&monitor=&limit=` | 200 `{ incidents }` | `status` is `ongoing` or `resolved`; `monitor` is a monitor id |
| `GET /api/incidents/:id` | 200 `{ incident }` | 404 for another user's incident |
| `POST /api/incidents/:id/notes` | 201 `{ incident }` | Body `{ "text": "..." }`, 1 to 1000 characters |

## Dashboard and status page API

| Route | Auth | Success |
| --- | --- | --- |
| `GET /api/dashboard` | yes | 200 fleet summary: counts by state, open incidents, per-monitor 24 h uptime |
| `GET /api/status-page` | yes | 200 `{ statusPage }` (`enabled`, `slug`) |
| `PUT /api/status-page` | yes | 200 enables the page; `{ "rotate": true }` issues a new slug |
| `DELETE /api/status-page` | yes | 200 turns the page off |
| `GET /api/public/status/:slug` | no | 200 `{ status }`: active monitors' names, state and 24 h uptime, plus open incidents; never URLs; 404 when unknown or turned off |

## Activity API

| Route | Success | Notes |
| --- | --- | --- |
| `GET /api/activity?limit=&before=` | 200 `{ activity }` | Newest first; `limit` 1 to 200, `before` an ISO date for paging |

## QA API

All routes are under `/api/projects`, require auth, and are scoped to the caller's projects.

| Route | Purpose |
| --- | --- |
| `POST /`, `GET /`, `GET /:id`, `PATCH /:id`, `DELETE /:id` | Projects |
| `POST/GET /:id/test-cases`, `PATCH/DELETE /:id/test-cases/:caseId` | Saved HTTP test cases |
| `POST/GET /:id/runs`, `GET /:id/runs/:runId` | Start and read runs |
| `PATCH /:id/runs/:runId/results/:caseId` | Record `passed`, `failed` or `blocked` for a case in a manual run |
| `POST /:id/runs/:runId/complete` | Finish a run; failing cases open bugs, passing cases resolve them |
| `GET/POST /:id/bugs?status=`, `PATCH/DELETE /:id/bugs/:bugId` | Bugs |
| `GET /analytics`, `GET /:id/analytics?from=&to=` | Fleet-wide and per-project analytics |
| `GET /:id/export?type=cases\|runs\|bugs` | CSV download |

## Testing

`npm test --prefix server` and `npm test --prefix client` need no database or running servers; the server tests start their own in-memory MongoDB.

## Known limitations

- **One API instance.** The scheduler runs inside the API process. Running more than one API instance checks every monitor once per instance.
- **MongoDB 7.0 or later.** The stats query uses `$percentile` for p95 latency.
- **No redirects.** Checks do not follow redirects, so a monitor that answers with a 3xx is recorded with that status. This is deliberate: it stops a public URL from bouncing the checker to a private address.
- **Unresolvable hostnames accepted on save.** A hostname that does not resolve when a monitor is saved is accepted. It is checked again on every request, and private addresses are always refused at connect time.
- **Fixed per-user cap.** Each user can create at most 20 monitors. The limit is not configurable, and two simultaneous create requests can both pass the cap check.
- **API shape.** Monitors are updated with `PATCH /:id`, and paused or resumed with `POST /:id/pause` and `/resume`. There is no `PUT`.
- **No browser end-to-end tests.** The client is covered by unit tests and the build only.
- **No license yet.** See [Launch checks](docs/launch-checks.md).

More detail: [launch checks](docs/launch-checks.md) and the [Code0 activity log](docs/code0-activity.md).

## Deployment notes

- Build the client with `npm run build --prefix client` and serve `client/dist` from any static host, with a fallback to `index.html` so routes like `/monitors` and `/status/<slug>` load.
- Set `VITE_API_URL` at build time if the API is on another origin, and `CLIENT_ORIGIN` on the API to match.
- Terminate HTTPS at your reverse proxy and set `TRUST_PROXY` to the number of proxies in front of the API.
