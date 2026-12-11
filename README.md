# PingBoard

Self-hosted API uptime monitor. Register the HTTP endpoints you depend on, check them on a schedule, record status and response time, and get incidents opened and resolved automatically, with a dashboard for uptime, latency and open incidents.

Stack: MongoDB (Mongoose), Express and Node.js (`server/`), React with Vite (`client/`).

## Commands

Run from the project root.

- API dev server: `npm run dev --prefix server` (http://localhost:5000)
- Client dev server: `npm run dev --prefix client` (http://localhost:5173)
- API production start: `npm start --prefix server`
- Client build: `npm run build --prefix client`
- Lint: `npm run lint --prefix server` and `npm run lint --prefix client`
- Health check: `GET /api/health`

`client/` is not scaffolded yet, so the client commands do not exist yet.

## Server setup

Requires Node.js and a reachable MongoDB (local, Docker, or an Atlas free cluster).

```bash
cd server
npm install
cp .env.example .env   # set MONGODB_URI and JWT_SECRET
npm run dev
```

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `MONGODB_URI` | yes | | MongoDB connection string |
| `JWT_SECRET` | yes | | Secret used to sign auth tokens |
| `JWT_EXPIRES_IN` | no | `7d` | Token lifetime |
| `PORT` | no | `5000` | API port |
| `CLIENT_ORIGIN` | no | `http://localhost:5173` | Origin allowed by CORS |
| `NODE_ENV` | no | `development` | Runtime environment |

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

- A monitor URL is rejected with 400 (`details[0].field` is `url`) when its host is, or resolves to, a private, loopback, link-local, carrier-grade NAT, multicast or reserved address, or a cloud-metadata address such as `169.254.169.254`. This covers `localhost`, IPv6 (`::1`, `fc00::/7`, `fe80::/10`) and IPv4-mapped IPv6. A hostname is blocked if any of its DNS answers is blocked.
- The check runs on create, and on edit when `url` changes. A hostname that does not resolve is accepted.
- A user can own at most 20 monitors (paused ones count); creating more returns 409.
- Limitation: the check is a snapshot at write time. The check engine must validate again right before each request (DNS can change after creation).

```bash
curl -X POST http://localhost:5000/api/monitors \
  -H 'Authorization: Bearer <token>' -H 'Content-Type: application/json' \
  -d '{"name":"Orders API","url":"https://api.example.com/health"}'
```
