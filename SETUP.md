# Local setup and deployment notes

## Windows local development (native PostgreSQL)

Prerequisites:

- Windows 10/11.
- Node.js 22.9 or later.
- PostgreSQL 16 or later installed directly on Windows. The installer includes the PostgreSQL service and SQL Shell (`psql`).

### Create a local database and role

Start the PostgreSQL Windows service from **Services** if it is stopped. Open SQL Shell (psql), connect to the local server as the PostgreSQL administrator, then create a dedicated app role and database. Do not drop or reset an existing database.

Run these as separate commands from the PostgreSQL administrator prompt. The password is local and must not be shared:

```sql
CREATE ROLE focusflow_app LOGIN;
\password focusflow_app
CREATE DATABASE focusflow OWNER focusflow_app;
```

If the role or database already exists, do not recreate or overwrite it; verify that it is the intended development database and use its existing credentials. You can also run the commands in pgAdmin's Query Tool while connected as a PostgreSQL administrator.

### Configure and start FocusFlow

From PowerShell in the repository root:

```powershell
Copy-Item .env.example .env
notepad .env
```

Replace the `DATABASE_URL` placeholder with the local role/database connection string:

```text
postgresql://focusflow_app:<URL-encoded-password>@localhost:5432/focusflow?schema=public
```

Percent-encode special characters in the password used in the URL. Keep `.env` local and never commit or share it. The `.env.example` file contains placeholders only.

Set `TOKEN_SECRET` in `.env` to a cryptographically random value generated locally. The server signs an HttpOnly, SameSite=Lax session cookie with this secret. Do not copy it into frontend settings. Existing browser sessions must sign in again after the cookie-authentication update.

Verify database access and review the pending migrations before applying them. Do not apply a migration until it has been explicitly approved; never reset or wipe an existing database. The current optional migration adds only the `topics_user_id_subject_id_idx` index:

```powershell
npm install
cd server
npm install
cd ..
npm run db:status
# Review the pending migration SQL and obtain approval before continuing.
npm run db:migrate
npm run prisma:generate
npm run prisma:validate
```

If `db:status` reports authentication failure, check the role, password, database name, port, and URL encoding in `.env`. Never use a reset command against an existing database.

Optional: set `DEV_SEED_PASSWORD` in `.env` to a unique password with at least 12 characters, then run `npm run db:seed`. The seed intentionally creates no sample records. Do not run it against a production database.

Start the API in one PowerShell window:

```powershell
cd server
npm start
```

Start the frontend from the repository root in another window:

```powershell
npm run dev
```

Visit `http://localhost:5173`. Check the API at `http://localhost:3000/health`. PostgreSQL data is stored in the native PostgreSQL data directory selected during installation.

### Optional Docker alternative

Docker is not required. Developers who already have Docker Desktop may choose to use `docker-compose.yml` as an alternative local PostgreSQL service. Do not run both setups against the same port at the same time.

## SMTP for password reset

Password reset tokens are random, expire after one hour, are stored as hashes, and can be used once. To send reset links, set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, and the public `APP_URL` in the ignored `.env` file. Until those values are configured and SMTP delivery is tested, password reset email delivery is unavailable; the API returns a configuration error rather than claiming an email was sent.

## Test commands

```powershell
npm run build
npm run test:e2e -- --workers=1
cd server
npm test
```

The browser test harness uses PGlite for isolated tests. It is not evidence that native PostgreSQL works. Verify the real database separately with `npm run db:status` and an application database query; migrations must complete against that same native service.

## Current implementation status and limitations

- Application records are stored in normalized, user-owned PostgreSQL tables for subjects, chapters, topics, nested study items, tasks, assignments, calendar events, focus sessions, reminders, habits, and learning goals. A small sync journal stores change identifiers and tombstones, not full application records.
- The additive normalized-storage migration keeps the legacy `items` table and its records. On server startup, unimported legacy records are copied idempotently into normalized tables; the old rows are retained.
- The calendar combines scheduled app items with English/Gregorian and Bikram Sambat date display. Public holiday/festival data is not integrated; no supported Hamro Patro developer API contract has been verified.
- Habit creation, daily completion, weekly targets, and streaks are available and sync through their account-owned normalized table.
- Authentication uses expiring HttpOnly, SameSite=Lax cookies; password salt changes invalidate existing cookies. State-changing API calls check the allowed Origin.
- Password reset is implemented, but actual email delivery remains unverified until SMTP is configured.
- The native PostgreSQL database connection, Prisma query, schema, and migration status were verified locally. Browser flows were also run against the live local API and database.
- `render.yaml` configures one free Render web service to build and serve the React app and API from the same HTTPS origin. GitHub Pages remains frontend-only. The service uses Render's external URL for same-origin requests and secure production cookies.
- iPhone push notification support depends on iOS version and installation as a Home Screen app; it has not been validated on an iPhone.

## Deployment

Create a PostgreSQL project in Neon and provide its connection string as Render's `DATABASE_URL`. Render generates `TOKEN_SECRET`; keep both values in the provider's environment settings, never in Git. For the app hosted on the Render service, leave `VITE_API_URL` unset. GitHub Pages defaults to `https://focusflow-qzsg.onrender.com`; `VITE_API_URL` is an optional GitHub Actions override. Ensure Render's `ALLOWED_ORIGIN` includes `https://abisha-aryal.github.io`. GitHub Pages uses an expiring bearer token for cross-origin API requests; same-origin Render continues to use secure HttpOnly cookies. SMTP settings are optional and are needed only for password-reset email delivery.

The Render Blueprint deliberately does not run database migrations. A new Neon database needs the existing Prisma migrations applied before the API can use its normalized tables. Review and explicitly approve the migration before applying it; never reset the database.
