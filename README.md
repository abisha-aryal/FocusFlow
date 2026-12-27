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

FocusFlow brings study planning, deadlines, tasks and focus tracking into one workspace. It requires no account, and all data stays in the user's browser.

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
| Data persistence | Browser localStorage |
| CI/CD | GitHub Actions |
| Hosting | GitHub Pages |

## Architecture

FocusFlow is a client-side single-page application with no backend or database server.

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
| **localStorage over a database** | No registration or server infrastructure |
| **Shared timer state** | The timer keeps running across pages |
| **End-time-based tracking** | The timer stays accurate after a page refresh |
| **Local date handling** | Daily records follow the user's time zone |

## Deployment

Every push to `main` triggers a GitHub Actions workflow that installs dependencies, creates a production build and deploys it to GitHub Pages.

## Limitations

- Data does not sync across devices or browsers.
- Clearing site data permanently removes saved records.
- The timer provides no sound or browser notification.

## Roadmap

- [ ] Timer sound and notifications
- [ ] Data export and import
- [ ] Automated tests
- [ ] Dark mode

## Author

**Abisha Aryal** · [GitHub](https://github.com/abisha-aryal)
