# FocusFlow

> A study productivity app that helps students plan tasks, stay focused, and never miss a deadline.

[![Deploy](https://github.com/abisha-aryal/FocusFlow/actions/workflows/deploy.yml/badge.svg)](https://github.com/abisha-aryal/FocusFlow/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**[Open the live app](https://abisha-aryal.github.io/FocusFlow/)**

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
| **Tasks** | Compulsory and "to consider" lists with start and end times |
| **Activities** | Assignments with due date, priority, and status |
| **Schedule** | Day and week views |
| **History** | Study time by period and subject |
| **Study Planner** | Subjects, topics, notes, and progress |
| **Notifications** | Push reminders and timer alerts |

## Quick Start

1. Open the [live app](https://abisha-aryal.github.io/FocusFlow/). No account is needed.
2. Add a task under **Tasks**.
3. Choose it under **Focus** and press **Start**.

> Without logging in, your data stays in your browser. Sync and closed-app notifications need the server described in [Installation](#installation).

## Installation

**Prerequisites:** Node.js 22 or later, and a PostgreSQL database (local or [Neon](https://neon.com)). The server creates its tables on first start.

```bash
git clone https://github.com/abisha-aryal/FocusFlow.git
cd FocusFlow

# Terminal 1: server
cd server
npm install
DATABASE_URL="..." APP_PASSWORD="..." TOKEN_SECRET="..." npm start

# Terminal 2: app, from the project root
npm install
VITE_API_URL=http://localhost:3000 npm run dev
```

On Windows, run these commands in Git Bash.

## Usage

| Goal | Steps |
|---|---|
| Set a reminder | Add a date and time, then set **Remind me** to **Yes** |
| Work on an assignment | **Activities > Start working** |
| Install on iPhone (iOS 16.4+) | Safari > **Share > Add to Home Screen** |
| Install on Android | Chrome > menu > **Add to Home screen** |
| Turn on notifications | **Settings** > log in > **Turn on** |

## Configuration

| Variable | Used by | Required | Description |
|---|---|---|---|
| `DATABASE_URL` | Server | Yes | PostgreSQL connection string |
| `APP_PASSWORD` | Server | Yes | Login password, at least 8 characters |
| `TOKEN_SECRET` | Server | Yes | Random text used to sign logins |
| `ALLOWED_ORIGIN` | Server | No | Allowed app address. Default: `http://localhost:5173` |
| `PORT` | Server | No | Default: `3000` |
| `VITE_API_URL` | App | For sync | Server address |

## Deployment

- **App:** GitHub Pages, deployed on each push to `main`.
- **Server:** Render, using [render.yaml](render.yaml).
- **Database:** Neon.
- **Scheduler:** call `<server-address>/tick` every minute, for example with cron-job.org.

See [SETUP.md](SETUP.md) for server setup.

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
