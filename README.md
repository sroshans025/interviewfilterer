# InterviewFilterer AI

A resume screening workspace. Paste a job description, drop in up to 100 resumes, and every candidate is scored, ranked and broken down by skill gaps in seconds. You can then shortlist, take notes, draft emails and export the results.

**Live:** https://interviewfilterer.vercel.app

![Landing page](docs/screenshots/00-landing.png)

## Pages

| Path | What it is |
|---|---|
| `/` | Public landing page |
| `/login` | Sign in with Google |
| `/app` | The screening workspace (requires sign-in when Google sign-in is configured) |

## Features

- **Bulk screening**: PDF, DOCX and TXT, up to 100 files per batch. Uploads are chunked to stay within serverless request limits, with per-file progress. Duplicates and unreadable files are reported with a reason instead of being dropped silently.
- **Transparent scoring**: every score is broken down into document similarity, keyword coverage and skill requirements (must-haves weighted 80%, nice-to-haves 20%).
- **Skill-gap analysis**: must-have and nice-to-have skills are matched against the full resume text. Terms such as `C++`, `C#` and `Node.js` are handled correctly.
- **Review workflow**: Proceed / Hold / Reject decisions (individually or in bulk), autosaved notes, a highlighted resume view with find-in-text, and interview, hold and rejection email drafts personalised with your signature.
- **Search, filters, sorting and pagination** across score, experience, education, location and match strength.
- **Exports**: CSV (protected against formula injection), Excel and JSON. Workspace backup and restore.
- **Blind review**: hides names, emails and phone numbers to reduce bias. This also applies to exports.
- **Model monitoring**: run history, score trend against a baseline with drift detection, A/B comparison of the two scoring models, and baseline recalibration.
- **Optional Claude-assisted extraction**: set `ANTHROPIC_API_KEY` on the server, or let users enter their own key for the browser session.
- **Optional ATS integration**: "Send to ATS" forwards a reviewed candidate to `ATS_WEBHOOK_URL`.
- Responsive layout (desktop, tablet, mobile), light and dark themes, keyboard navigation in the profile drawer (←/→, Esc).

## Sign in with Google

Sign-in uses Google OpenID Connect (authorization code flow with PKCE, plus state and nonce checks). The session lives in a signed, HttpOnly cookie, so no user database is needed.

1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), create an **OAuth client ID** of type *Web application*.
2. Add the authorized redirect URI `https://interviewfilterer.vercel.app/auth/google/callback`. For local testing, also add `http://127.0.0.1:5000/auth/google/callback`.
3. In Vercel, set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and a long random `SECRET_KEY` (required so sessions stay valid across server instances), then redeploy.
4. Optional: restrict access with `ALLOWED_EMAILS` or `ALLOWED_DOMAINS`.

Until the two Google variables are set, the workspace stays open without sign-in and the login page says so.

## Privacy model

- Resumes are parsed **in memory** and never written to disk or the database.
- The server stores only aggregate run metrics (scores, latency, an anonymous content-hash reference). It never stores names, contact details or resume text.
- Candidates, notes and decisions are stored in the recruiter's browser (IndexedDB).

## Architecture

| Layer | Tech |
|---|---|
| Backend | Flask 3 (`app.py`), scoring and parsing (`ml_engine.py`), run store on PostgreSQL or SQLite (`storage.py`), Google sign-in (`auth.py`) |
| Frontend | React 18 in `src/`, bundled with esbuild, styled with Tailwind CSS, icons from lucide-react |
| Hosting | Vercel (`@vercel/python`, all routes go to `app.py`) |

```
app.py            Flask app factory, API, validation, security headers, rate limiting
ml_engine.py      File parsing (pypdf, python-docx), extraction heuristics, scoring models, Claude extraction
storage.py        SQLite run history, baseline and drift metrics
src/              React app (pages/, components/, lib/, state.jsx)
static/dist/      Built frontend bundle (committed, because Vercel only runs the Python builder)
templates/        HTML shell
tests/            pytest suite and browser end-to-end test (tests/e2e/run.mjs)
```

### API

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Liveness check |
| GET | `/api/me` | Current session (`auth_enabled`, `authenticated`, `user`) |
| GET | `/auth/google`, `/auth/google/callback` | Google sign-in flow |
| POST | `/auth/logout` | Sign out |
| GET | `/api/config` | Models, upload limits, feature flags, skill catalogue |
| POST | `/api/process` | Multipart: `jd`, `resumes[]`, `must_have_skills`, `nice_to_have_skills`, `model_version`, optional `run_id`, `known_hashes`, `api_key` |
| GET | `/api/runs?page=&per_page=&model=&drift=` | Paginated run history |
| GET | `/api/runs/<run_id>` | Run detail with per-resume metrics |
| DELETE | `/api/runs` | Clear history (needs `X-Admin-Token` if `ADMIN_TOKEN` is set) |
| GET | `/api/metrics` | Totals, trend, per-model comparison |
| POST | `/api/retrain` | Recalibrate the drift baseline (admin-protected when configured) |
| POST | `/api/webhook` | Forward a candidate to the configured ATS |
| GET | `/api/logs` | Legacy run log (kept for compatibility) |
| POST | `/api/score` | Legacy single-call scoring: `resumes[]` + `job_description`, returns `{results, run_log}` |

Errors always return `{"error": "...", "code": "..."}` with an appropriate status code.

## Local development

```bash
# Backend
python -m pip install -r requirements-dev.txt
python app.py                      # http://127.0.0.1:5000

# Frontend (only needed when you change files in src/)
npm install
npm run build                      # or: npm run watch
```

Configuration is read from environment variables. See [`.env.example`](.env.example).

## Tests

```bash
python -m pytest                                   # backend: parser, scoring, storage, every endpoint
BASE_URL=http://127.0.0.1:5000 npm run test:e2e    # full user journey in headless Chrome or Edge
```

The end-to-end test fails on any browser console error. It saves screenshots to `tests/e2e/output/` (or to the folder passed with `--screenshots`).

## Deployment (Vercel)

Pushing to `main` triggers the existing Vercel GitHub integration. Before you push frontend changes, run `npm run build` and commit `static/dist/`.

Recommended Vercel environment variables:

- `SECRET_KEY` (random string; required for sign-in)
- `DATABASE_URL` (PostgreSQL, for permanent run history)
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (enables Google sign-in)
- `ADMIN_TOKEN` (protects baseline recalibration and history clearing)
- Optional: `ANTHROPIC_API_KEY`, `ATS_WEBHOOK_URL`, `ATS_WEBHOOK_TOKEN`

### Durable run history (PostgreSQL)

Without a database URL, run history uses SQLite in `/tmp` on Vercel, which is temporary and separate for each server instance. To keep it permanently:

1. Create a free PostgreSQL database, for example at [neon.tech](https://neon.tech) or through **Vercel → Storage → Neon**.
2. Copy its connection string (`postgresql://…?sslmode=require`) into the Vercel environment variable `DATABASE_URL` and redeploy. Tables are created automatically.
3. Check `/api/health`: it reports `"storage": "postgres", "history_persistent": true`.

To run the storage tests against that database: `TEST_DATABASE_URL=<url> python -m pytest tests/test_storage.py`. The tests clear the run tables, so use a separate test database or branch.

## Future enhancements

- AI interview question generator
- Automated interview scheduling
- Multi-language resume support
- Shared team workspaces backed by a hosted database

## License

This project is developed for educational, research and recruitment automation purposes. Feel free to modify and extend it for your organization's requirements.

## Screenshots

| | |
|---|---|
| ![Sign in](docs/screenshots/00-login.png) | ![Candidate drawer](docs/screenshots/05-candidate-drawer.png) |
| ![Overview](docs/screenshots/01-overview-empty.png) | ![Screening](docs/screenshots/03-screen-results.png) |
| ![Dashboard](docs/screenshots/07-overview-dashboard.png) | ![Monitoring](docs/screenshots/06-monitoring.png) |
| ![Candidates (dark)](docs/screenshots/09-candidates-dark.png) | ![Mobile](docs/screenshots/12-mobile-candidates.png) |
