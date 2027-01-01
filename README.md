# FocusFlow

> A study productivity app that helps students plan tasks, stay focused, and never miss a deadline.

[![Deploy](https://github.com/abisha-aryal/FocusFlow/actions/workflows/deploy.yml/badge.svg)](https://github.com/abisha-aryal/FocusFlow/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**[Open the GitHub Pages frontend](https://abisha-aryal.github.io/FocusFlow/)** (a hosted API and PostgreSQL database are still required for online accounts and synchronization)

[Features](#features) · [Quick Start](#quick-start) · [Installation](#installation) · [Configuration](#configuration) · [Troubleshooting](#troubleshooting)

## Why FocusFlow

- Tasks, assignments, and timetable stay in one place.
- A built-in Pomodoro timer records study time by subject.
- Reminders reach your phone even when the app is closed.
- Data syncs between laptop and phone.

## Features

| Feature | Description |
|---|---|
| **Focus** | 25-minute sessions and 5-minute breaks, linked to a subject or task |
| **Tasks** | Compulsory and "to consider" lists stored as user-owned PostgreSQL task rows |
| **Activities** | Assignments with due date, priority, status, and optional subject relation |
| **Calendar** | Create events and view scheduled tasks and deadlines in day, week, or month views; shows English and Bikram Sambat dates |
| **History** | Study time by period and subject |
| **Study Planner** | Normalized subjects, chapters, topics, nested checklist items, notes, and progress |
| **Habits** | Create routines, mark daily completion, and track weekly goals and streaks |
| **Account preferences** | Saved profile name, theme, time format, timezone, and notification preferences |
| **Account security** | Password-hashed email accounts, HttpOnly sessions, and SMTP-based password reset |
| **Notifications** | Push reminders and timer alerts |

## Quick Start
1. Install and start native PostgreSQL on Windows.
2. Create a local database and login role, then set `DATABASE_URL` in `.env`.
3. Install dependencies and apply Prisma migrations.
4. Start the server and frontend.
5. Register a FocusFlow account.

## Installation

**Prerequisites:** Node.js 22.9 or later and PostgreSQL 16 or later installed directly on Windows. Docker is optional.

```bash
git clone https://github.com/abisha-aryal/FocusFlow.git
cd FocusFlow

# From the project root, PowerShell
Copy-Item .env.example .env

# Install dependencies
npm install
cd server
npm install
cd ..

# Create the database/role and set DATABASE_URL in .env as described in SETUP.md.
# Do not run migrations until DATABASE_URL connects to your intended local database.
# Review pending migration files and get approval before applying them.
npm run db:migrate
npm run prisma:generate
# Optional: set DEV_SEED_PASSWORD in .env to a unique 12+ character value, then run:
npm run db:seed

# Terminal 1: backend
cd server
npm install
npm start

# Terminal 2: frontend, from the project root
cd ..
npm run dev
```

Open `http://localhost:5173`. The API listens on `http://localhost:3000`.

The optional seed creates only a local development login and no sample records/statistics. Do not run it against a production database.

## Usage

| Goal | Steps |
|---|---|
| Set a reminder | Add a date and time, then set **Remind me** to **Yes** |
| Work on an assignment | **Activities > Start working** |
| Install on iPhone (iOS 16.4+) | Safari > **Share > Add to Home Screen** |
| Install on Android | Chrome > menu > **Add to Home screen** |
| Turn on notifications | **Settings** > **Device notifications** > **Turn on** |

## Configuration

| Variable | Used by | Required | Description |
|---|---|---|---|
| `DATABASE_URL` | Server/Prisma | Yes | PostgreSQL connection string for the native service |
| `TOKEN_SECRET` | Server | Yes | Random signing secret for the HttpOnly session cookie; changing it signs out all users |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Server | Password reset only | SMTP provider settings; reset email is unavailable until all required values are configured |
| `APP_URL` | Server | Password reset only | Public frontend URL used to build the reset link |
| `ALLOWED_ORIGIN` | Server | No | Allowed app addresses. Includes local development and GitHub Pages by default |
| `PORT` | Server | No | Default: `3000` |
| `VITE_API_URL` | App | No | Optional server override; GitHub Pages defaults to the FocusFlow Render API |

`docker-compose.yml` is an optional alternative for developers who already use Docker. Native PostgreSQL is the documented/default setup.

## Deployment

`render.yaml` defines one free Render Node web service. Its build installs the frontend and server dependencies, builds the React app, and Express serves both the app and API from one HTTPS origin. For that Render-hosted app, leave `VITE_API_URL` unset. GitHub Pages defaults to `https://focusflow-qzsg.onrender.com`; set the optional GitHub Actions repository variable `VITE_API_URL` only to override it. Render's `ALLOWED_ORIGIN` must include `https://abisha-aryal.github.io`. Cross-site login uses an expiring bearer token in the Authorization header; same-origin Render login continues using Secure, HttpOnly cookies.

Create a PostgreSQL database with Neon and set its connection string as the Render service's `DATABASE_URL`. Render generates `TOKEN_SECRET`; keep both values in Render's environment settings, never in Git. The server uses Render's `RENDER_EXTERNAL_URL` for its own allowed origin and password-reset links. GitHub Pages hosts only the static frontend; the API and PostgreSQL database remain on their respective services.

The Render Blueprint does not run database migrations automatically. A new Neon database needs the existing Prisma migrations applied before the API can use its normalized tables. Review and approve that schema change first; do not run `npm run db:migrate` against production without that approval. See [SETUP.md](SETUP.md) for local setup and current limitations.

See [SETUP.md](SETUP.md) for the current local setup notes and known deployment limitations.

## Troubleshooting

| Problem | Fix |
|---|---|
| Old design still showing | Press **Ctrl + F5**, or reopen the app |
| First login is slow | The free server may be waking up. Wait about a minute |
| No notifications on iPhone | Open from the Home Screen icon, log in, and press **Turn on** |
| No notifications when closed | Check that the scheduler is calling `/tick` |

## Tech Stack

React, Vite, Node.js, Express, PostgreSQL, Web Push, GitHub Actions

## Contributing

Bug reports and ideas are welcome through [Issues](https://github.com/abisha-aryal/FocusFlow/issues). Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

## License

MIT © 2026 Abisha Aryal. See [LICENSE](LICENSE).

## Author

**Abisha Aryal** · [GitHub](https://github.com/abisha-aryal)
