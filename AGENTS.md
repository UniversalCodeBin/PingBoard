# AGENTS.md

Instructions for AI coding agents working in this project. This is the cross-tool
entry point: Codex, Google Antigravity, OpenCode, and other compatible tools read
`AGENTS.md`, and Claude Code imports it from `CLAUDE.md`.

Do not add AI attribution to commits or pull requests, including AI
`Co-Authored-By` trailers or generated-by signatures. Preserve genuine human
attribution.

## What this is

PingBoard is a self-hosted API uptime monitor. Users register the HTTP endpoints they depend on, a background scheduler checks them on an interval, and the app records status and response time for every check. After 3 consecutive failures it opens an incident automatically and resolves it on recovery. A dashboard shows uptime %, latency and open incidents.

Stack: MongoDB (Mongoose), Express and Node.js for the REST API in `server/`, and React (Vite) in `client/`. The scheduler runs inside the API process.

The app code lives in `server/` and `client/`; create each in its own empty
subfolder (for the client, `npm create vite@latest client`). Never run a framework
scaffolder in the project root.

## Proportional engineering

Build for established requirements, not hypothetical scale, threats, or future
flexibility. Reuse existing code, the standard library, native platform features,
and installed dependencies before adding machinery.

- Unknown scale or extensibility defaults to the smaller reversible design. Do
  not infer enterprise, multi-tenant, hostile-user, or compliance requirements.
- Derive trust and data-integrity boundaries from actual reachability: untrusted
  input, auth/session/ownership, shared persisted data, destructive operations,
  payments, secrets, and sensitive data.
- Ask only when an unknown materially changes behavior, architecture, persisted
  data, interoperability, a real security boundary, or cost. Otherwise choose the
  simplest repository-native implementation.
- Add an abstraction, dependency, service, configuration surface, compatibility
  layer, or security mechanism only for a current requirement.
- Simplicity never removes real trust-boundary validation, data-loss prevention,
  accessibility, explicit security requirements, configured tests, or project rules.
- Stack-specific template standards apply only when the project uses that stack.

## Conventions

- ES modules and modern JavaScript in both `server/` and `client/`; npm is the package manager.
- Server layers: route -> controller -> service -> model, with business rules in plain service functions.
- Validate every request with `express-validator`; every error response is `{ "error": { "message", "details"? } }`.
- Scope every user-owned query by the authenticated user; return 404 for another user's resource.
- Monitor URLs are user-supplied: apply SSRF checks and a timeout on every outbound request.
- Client: functional components and hooks, API calls in `client/src/api/`, plain CSS, status never shown by color alone.
- Keep one active work item at a time; no commented-out code, no unused imports.

## Commands

Run each service from the project root with `--prefix`, or `cd` into the folder.

- API dev server: `npm run dev --prefix server` (http://localhost:5000)
- Client dev server: `npm run dev --prefix client` (http://localhost:5173)
- API production start: `npm start --prefix server`
- Client build: `npm run build --prefix client`
- Lint: `npm run lint --prefix server` and `npm run lint --prefix client`
- Health check: `GET /api/health`

Environment variables are listed in `server/.env.example` and
`client/.env.example`. Never commit a real `.env`.

These scripts do not exist until the server and client are scaffolded in the first
features. The server needs a reachable MongoDB (`MONGODB_URI`).

Testing is opt-in. No unit test runner is installed yet. Run `/tests` to add one
(Jest and Supertest, per the project plan) and update this section with the real
`test` command; declaring it makes tests a gate for logic-bearing steps.

Browser testing is also opt-in. Run `/tests browser` to add a browser harness.
