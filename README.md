# FocusFlow

A free productivity dashboard that helps students plan their work, stay focused and track progress.

**[Open the live app](https://abisha-aryal.github.io/FocusFlow/)**

## Contents

- [Overview](#overview)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Design Decisions](#design-decisions)
- [Deployment](#deployment)
- [Limitations](#limitations)
- [Roadmap](#roadmap)
- [Author](#author)

## Overview

FocusFlow brings study planning, deadlines, tasks and focus tracking into one workspace. It works without an account; an optional Node.js server syncs your records between devices (see [SETUP.md](SETUP.md)).

## Features

| Module | Description |
|---|---|
| **Dashboard** | Daily summary of focus time, schedule, tasks and deadlines |
| **Focus Tracker** | 25-minute Pomodoro sessions with daily, weekly, monthly and per-subject totals |
| **Assignments** | Due dates, priorities, status and overdue indicators |
| **Study Planner** | Subjects, topics, notes and learning progress |
| **Calendar** | Day and week views, starting on Sunday |
| **Learning Goals** | Goals beyond coursework, with target dates and progress |
| **Daily To-do** | Today, tomorrow and upcoming tasks |

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React, CSS |
| Build tool | Vite |
| Data persistence | Browser localStorage, synced to PostgreSQL |
| Backend | Node.js, Express |
| CI/CD | GitHub Actions |
| Hosting | GitHub Pages |

## Architecture

FocusFlow is a single-page application that saves to the browser first, then syncs through a small Express API in `server/`.

```mermaid
flowchart LR
    A[index.html] --> B[main.jsx]
    B --> C[App.jsx]
    C --> D[Pages]
    D --> E[Reusable Components]
    C --> F[useTimer]
    D --> G[lib]
    C --> G
    F --> G
    G --> H[(localStorage)]
```

```text
src/
├── main.jsx        # Application entry point
├── App.jsx         # Navigation and shared state
├── styles.css      # Global styles
├── pages/          # One component per module
├── components/     # Reusable UI components
├── hooks/          # Pomodoro timer logic
└── lib/            # Date and storage utilities
```

## Design Decisions

| Decision | Rationale |
|---|---|
| **Local first, then sync** | Stays usable offline and while the free server wakes up |
| **Shared timer state** | The timer keeps running across pages |
| **End-time-based tracking** | The timer stays accurate after a page refresh |
| **Local date handling** | Daily records follow the user's time zone |

## Deployment

Every push to `main` triggers a GitHub Actions workflow that installs dependencies, creates a production build and deploys it to GitHub Pages.

## Limitations

- Reminders and timer alerts need the app to be open.
- One user, protected by one password.
- When two devices edit the same item, the newest edit wins.

## Roadmap

- [x] Timer sound and notifications
- [x] Sync between devices
- [ ] Data export and import
- [ ] Dark mode

## Author

**Abisha Aryal** · [GitHub](https://github.com/abisha-aryal)
