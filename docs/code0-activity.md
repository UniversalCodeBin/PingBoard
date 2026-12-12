# Code0 development activity

This file records the work done on PingBoard with Code0, a VS Code coding agent, on 2026-12-12. It is based on two local Code0 session transcripts. Each transcript holds Code0's own tool calls.

| Session | Start (UTC) | End (UTC) | Start (IST) | End (IST) |
| --- | --- | --- | --- | --- |
| A (`7f16a2bc…`) | 05:46 | 11:32 | 11:16 | 17:02 |
| B (`015a9a3b…`) | 06:18 | 06:26 | 11:48 | 11:56 |

"LaunchCheck" is the title of the audit checklist used in session B. It is not the name of the project.

## Summary

| # | Activity | Time (UTC) | Area | Code changed by Code0 |
| --- | --- | --- | --- | --- |
| 1 | SSRF URL-safety service | 05:50–05:57 | Express, validation, security, Jest | Yes |
| 2 | Check stats: index, time window, p95 tests | 06:00–06:03 | MongoDB/Mongoose, Jest | Yes |
| 3 | Monitor REST API conformance review | 05:46–05:50 | Express REST, error handling | No (read-only) |
| 4 | MERN architecture audit and React check | 06:17–06:26 | React, Express, Mongoose, lint, build | No (read-only) |

Files Code0 created, edited or deleted, taken from its Write and Edit calls:

- **Created:**
  - `server/src/services/urlSafetyService.js`
  - `server/tests/urlSafetyService.test.js`
  - `server/tests/statsService.test.js`
  - a plan file outside the repository (`~/.code0/plans/url-safety-service.md`)
- **Edited:**
  - `server/src/services/monitorService.js`
  - `server/src/services/checkService.js`
  - `server/src/services/statsService.js`
  - `server/src/models/Check.js`
  - `README.md`
- **Deleted:** `server/src/services/ssrfService.js`

Activities 1 and 2 were committed in `1fbffae` (12:59 IST). That commit also contains unrelated work, and it was made outside the Code0 sessions.

## 1. SSRF URL-safety service

**Goal:** make user-supplied monitor URLs safe against server-side request forgery.

**Requirements given in the prompt:**

- WHATWG URL parsing
- http and https only
- no credentials in the URL
- ports below 1024 rejected, except 80 and 443
- `dns.lookup` with `{ all: true }`
- blocked ranges, including IPv4-mapped IPv6
- decimal, hex, octal and short-form IPs
- a re-check helper against DNS rebinding
- a note about redirects
- Jest tests with mocked DNS

**Process:**

1. Code0 found that the stub the prompt described did not exist. The existing implementation was `ssrfService.js`.
2. It asked two design questions. The developer chose "Replace ssrfService" and put the tests in `server/tests/urlSafetyService.test.js`.
3. Code0 wrote a plan, and the developer approved it with "Run all".
4. Code0 implemented the plan.

**Implementation:**

- Range checks use Node's `net.BlockList`.
- An `embeddedV4` helper unwraps IPv4-mapped, NAT64, SIIT and 6to4 addresses.
- `dns.lookup` runs with `{ all: true }` and a 4 s timeout.
- Names that cannot be resolved are accepted when a monitor is saved.
- At connect time, `safeLookup` pins the resolved address, so a DNS rebind cannot swap in a different address.
- Redirects are not followed.
- Errors are `400 Validation failed` with `[{ field: "url", message }]`. The messages do not reveal internal addresses.
- `monitorService` validates the URL when a monitor is created and whenever its URL changes.

**Testing:** Code0 ran lint and `npm test --prefix server` at 05:54 and again at 05:56. The new test file has 110 tests and mocks `dns.lookup` with `jest.spyOn`.

## 2. Check statistics: index, time window and p95 tests

**Goal:** for one monitor over a time range, return the total checks, uptime %, average latency and p95 latency, along with the indexes the query needs and a 30-day TTL.

**Process:** Code0 found that the aggregation pipeline and the TTL index already existed. They came from commit `0bb2f3c`, made before the session started. It proposed three additions, and the developer agreed ("yes sure").

**Changes:**

- `models/Check.js` gained an index `{ owner: 1, createdAt: -1 }`.
- `statsService.js` gained an optional `{ from, to }` window: `monitorStats(monitorId, rangeKey, { from, to })`. Existing callers behave as before.
- The pipeline is:
  1. `$match` on `createdAt` in `[since, until)`.
  2. `$facet` with two branches, one for the summary and one for a `$dateTrunc` series.
  3. In each branch, `$group` with `$sum`, `$avg` and `$percentile` (`p: [0.95]`, approximate).
- `$percentile` needs MongoDB 7.0 or later.

**Tests:** five new tests in `server/tests/statsService.test.js`:

- p95 ignores a single slow outlier: 99 checks at 100 ms plus 1 at 5000 ms give an average of 149 and a p95 of 100.
- An even spread gives a p95 between 940 and 960.
- The window includes `from` and excludes `to`.
- Only the requested monitor is counted.
- An empty window returns nulls.

## 3. Monitor REST API conformance review

**Request:** create the Monitor REST API to a detailed spec, layered as route, controller, service and model.

**What happened:**

- The first attempt returned a model-selection error. The developer then asked Code0 to "try again" and later to "now check it".
- The API already existed, so Code0 reviewed it instead of creating it.
- It ran lint and the tests (16 passing at the time) and changed no files.

**Matched the spec:**

- the route, controller, service and model layering
- `requireAuth`
- owner scoping, with 404 for other users' monitors
- the global error format
- the `toJSON` allowlist

**Deviations reported:**

- `PATCH /:id` plus `POST` pause/resume, where the spec asked for `PUT` and `PATCH`
- `intervalSeconds` has no `MIN_INTERVAL_SEC` setting
- the cap is hardcoded at 20, where the spec asked for an environment value defaulting to 10
- the name limit is 100, where the spec said 80
- a race condition on the cap check

No decision about aligning the API with the spec is recorded.

## 4. MERN architecture audit and React verification

**Request:** answer architecture questions and the pasted LaunchCheck audit checklist with evidence. The questions were:

- Node.js runtime
- Express routes
- MongoDB storage
- schemas and models
- client and server separation
- whether the frontend is real React rather than static HTML

**Findings:**

- Code0 read the server routes, models and config, and the client `package.json`, `index.html`, `main.jsx`, `App.jsx`, `useResource.js`, `api/client.js` and `vite.config.js`.
- It confirmed Node, Express and Mongoose, and the four models (User, Monitor, Check and Incident).
- It found a clean split between client and server.
- It marked six package, install, dev-script and build checks as passing.
- It ran `npm install`, started and stopped the dev servers, and ran lint, build and tests: 131 server tests passed in 5 suites, and the client build succeeded.
- It hit a port conflict (`EADDRINUSE`), identified an instance that was already running, and restarted the servers.
- It left "Application renders" as not verified, because no browser was run.
- It made no file changes.

## Developer involvement

**Recorded in the transcripts:**

- approved the SSRF plan
- answered two design questions
- agreed to the three stats additions
- asked follow-up verification questions

**Not recorded:**

- manual curl runs
- browser testing
- database inspection
- the developer reading or editing the generated code

## Test evidence

| Run | Result |
| --- | --- |
| Session A, 05:49, before changes | Lint clean, 16 tests in 3 suites |
| Session A, 05:54–06:03, after changes | Lint and full server suite run, including the new tests |
| Session B, 06:20 | 131 tests in 5 suites |
| Re-run on 2026-12-12 | Server: 175 tests in 9 suites. Client: 25 tests in 4 files. Server lint clean. |

## Limitations

- **Small scope.** Only two Code0 sessions exist, both on 2026-12-12. The Monitor API, authentication and incident code were not written in Code0.
- **Other tool excluded.** Work done in the Claude desktop app is out of scope here. That covers `39da2e0`, `fe06d50`, `35f87a2`, `f360265` and `ce23576`.
- **Bundled commit.** `1fbffae` mixes Code0 work with other changes, so the commit alone does not isolate Code0's contribution.
- **No AI attribution in git.** The project's agent instructions forbid AI trailers, so only the transcripts link code to Code0.
- **Unknown author of the stats pipeline.** The transcripts do not record who wrote the original pipeline.
- **No browser testing.** Code0 did not check any UI behavior in a browser.
- **Transcripts are local files.** They are not tamper-proof.
- **Timezones.** Transcripts use UTC and git uses +05:30.
