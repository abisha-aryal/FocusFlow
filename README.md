# FocusFlow

A free productivity dashboard that helps students plan their work, stay focused and track progress on both laptop and phone.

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

FocusFlow brings study planning, deadlines, tasks and focus tracking into one workspace. It works in the browser without an account. An optional Node.js server syncs records between devices. Setup instructions are in [SETUP.md](SETUP.md).

## Features

| Module | Description |
|---|---|
| **Dashboard** | Daily summary of focus time, schedule, tasks and deadlines |
| **Focus Tracker** | 25-minute Pomodoro sessions with daily, weekly, monthly and per-subject totals |
| **Assignments** | Due dates, priorities, status and overdue indicators |
| **Study Planner** | Subjects, topics, notes and learning progress |
| **Calendar** | Day and week views, with weeks starting on Sunday |
| **Learning Goals** | Goals beyond coursework, with target dates and progress |
| **Daily To-do** | Tasks for today, tomorrow and upcoming days |
| **Sync and Reminders** | Password-protected sync between devices, with notifications |

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React, CSS |
| Build tool | Vite |
| Local storage | Browser localStorage |
| Backend | Node.js, Express |
| Database | PostgreSQL (Neon) |
| CI/CD | GitHub Actions |
| Hosting | GitHub Pages (app), Render (server) |

## Architecture

FocusFlow is a single-page application that saves to the browser first, then syncs through a small Express API.

```mermaid
flowchart LR
    A[React app on GitHub Pages] <--> B[(localStorage)]
    A <--> C[Express API on Render]
    C <--> D[(PostgreSQL on Neon)]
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
server/             # Express API for sync
```

## Design Decisions

| Decision | Rationale |
|---|---|
| **Local first, then sync** | The app stays usable offline and while the server wakes up |
| **Shared timer state** | The timer keeps running across pages |
| **End-time-based tracking** | The timer stays accurate after a page refresh |
| **Local date handling** | Daily records follow the user's time zone |

## Deployment

Every push to `main` triggers a GitHub Actions workflow that installs dependencies, creates a production build and deploys it to GitHub Pages. The server is deployed on Render using [render.yaml](render.yaml).

## Limitations

- Reminders and timer alerts require the app to be open.
- The app supports one user, protected by one password.
- When two devices edit the same item, the newest edit wins.
- The free server sleeps after 15 minutes without use, so the first sync can take about a minute

## Author

**Abisha Aryal** · [GitHub](https://github.com/abisha-aryal)
