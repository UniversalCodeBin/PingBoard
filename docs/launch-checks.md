# Launch checks

Results of the pre-launch checklist, run on 2026-12-12 against commit `7d3e95f` (`main`).

| Check | Status | Evidence |
| --- | --- | --- |
| Known limitations | Pass | Added a `## Known limitations` section to the README (see below). Before this, the README had none. |
| Git history | Pass | 14 commits from 2026-12-11 to 2026-12-12, each with a descriptive conventional message (`feat:`, `fix:`, `test:`, `docs:`). |
| No secrets in repository | Pass | Searched the working tree and the full history (`git log --all -p`). Details below. |
| LICENSE | N/A | No `LICENSE` file. No license has been chosen yet, so the code is "all rights reserved" by default. |
| Documentation consistency | Pass | Every README command maps to an existing npm script, and the environment variables match the code. Details below. |
| Clean installation | Pass | A fresh clone from GitHub was installed and started using only the README steps. Details below. |

## No secrets in repository

- The only tracked env files are `server/.env.example` and `client/.env.example`. They hold placeholders such as `JWT_SECRET=change-me-to-a-long-random-string` and a local MongoDB URI with no credentials.
- No real `.env` file has ever been committed. `.gitignore` excludes `.env` and `.env.*` and keeps only `.env.example`.
- The full history contains no MongoDB URIs with credentials, AWS keys (`AKIA…`), GitHub tokens (`ghp_…`), `sk-` keys, private key blocks, Slack tokens, Google API keys or personal email addresses.
- The remaining `JWT_SECRET` value is a fixed test value in `server/tests/helpers.js`, used only by the in-memory test database.
- The seeded demo account (`demo@pingboard.dev` / `pingboard-demo`) is public by design and documented in the README.

## Documentation consistency

- **Scripts:**
  - Root: `npm run dev` exists.
  - Server: `dev`, `start`, `lint`, `test` and `seed` exist.
  - Client: `dev`, `build`, `lint`, `preview` and `test` exist.
- **Environment:** the 9 variables read through `process.env` in `server/src` match the ones listed in `server/.env.example` and the README configuration table. A diff of the two lists was empty.
- **Endpoints:**
  - `GET /api/health` returns `{"status":"ok","db":"up",…}`, as documented.
  - The seeded login works with the documented credentials.
- **Fix made during this check:** the README now says MongoDB 7.0 or later is required. The stats query uses `$percentile`, which older versions do not have.

## Clean installation

The steps below were run in an empty folder, using only the README.

1. Cloned `https://github.com/UniversalCodeBin/PingBoard.git` at `7d3e95f`.
2. Ran `cp server/.env.example server/.env` and `cp client/.env.example client/.env`.
   - Set `JWT_SECRET` to a random value.
   - Pointed `MONGODB_URI` at a throwaway database (dropped afterwards).
3. Ran `npm install --prefix server` and `npm install --prefix client`. Both took about 2 s each, with no errors.
4. Ran `npm run seed --prefix server`. It seeded 6 monitors and 6054 checks.
5. Started the API with `npm start --prefix server`.
   - It logged "MongoDB connected", "API listening" and "Check scheduler started".
   - `GET /api/health` returned 200 with `db: "up"`.
   - `POST /api/auth/login` with the demo account returned 200.
6. Started the client dev server. It served the app with a 200.
7. Ran the remaining checks:

| Command | Result |
| --- | --- |
| `npm test --prefix server` | 175 tests in 9 suites, all passed |
| `npm test --prefix client` | 25 tests in 4 files, all passed |
| `npm run lint --prefix server` | Clean |
| `npm run lint --prefix client` | Clean |
| `npm run build --prefix client` | Built successfully |

**Notes:**

- The API and client were started on spare ports (5055 and 5174), because a development copy was already using 5000 and 5173. The README's defaults are unchanged.
- The server reads `.env` from its own folder, so start it with `--prefix server` or from inside `server/`, as the README says. Starting `node server/src/index.js` from the project root fails with "missing required environment variables".
- Environment: Node.js v24.19.0, npm 12.2.3, local MongoDB on port 27017.

## Not covered

- No browser end-to-end run. The UI was checked through the client unit tests and the build, not by clicking through it.
- The clean install was done on Linux only.
