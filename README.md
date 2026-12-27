# FocusFlow

**A free productivity dashboard for students: focus, plan and track work in one place.**

[Open FocusFlow](https://abisha-aryal.github.io/FocusFlow/)

## Contents

- [Overview](#overview)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Design Decisions](#design-decisions)
- [Deployment](#deployment)
- [Limitations](#limitations)
- [Roadmap](#roadmap)

## Overview

Students often keep their timer, deadlines and to-dos in separate apps. FocusFlow brings them into a single workspace that is free to use and needs no account.

## Features

| Module | Capabilities |
|---|---|
| Dashboard | Daily summary of focus time, schedule, tasks and deadlines |
| Focus Tracker | 25-minute Pomodoro sessions with daily, weekly, monthly and per-subject totals |
| Assignments | Due dates, priorities, status and overdue highlighting |
| Study Planner | Subjects, topics, notes and completion progress |
| Calendar | Day and week views, starting on Sunday |
| Learning Goals | Skills beyond coursework, with target dates and progress |
| Daily To-do | Today, tomorrow and upcoming tasks |

## Tech Stack

| Layer | Technology |
|---|---|
| Interface | React, CSS |
| Build tool | Vite |
| Storage | Browser localStorage |
| CI/CD | GitHub Actions |
| Hosting | GitHub Pages |

## Architecture

FocusFlow is a client-side single-page application with no backend.

```mermaid
flowchart LR
    A[index.html] --> B[main.jsx]
    B --> C[App.jsx]
    C --> D[pages]
    D --> E[components]
    C --> F[useTimer]
    D --> G[lib]
    C --> G
    F --> G
    G --> H[(localStorage)]
```

```text
src/
├── main.jsx        Entry point
├── App.jsx         Navigation and shared state
├── styles.css      Styling
├── pages/          One component per module
├── components/     Reusable add, edit and delete list
├── hooks/          Pomodoro timer logic
└── lib/            Date and storage helpers
```

## Design Decisions

- **Local storage over a database:** avoids sign-up and server costs, and keeps data on the user's device.
- **Shared timer state:** the timer keeps running while users move between pages.
- **End-time tracking:** the timer stays accurate after a refresh.
- **Local dates:** daily totals follow the user's time zone.

## Deployment

Every push to `main` triggers a GitHub Actions workflow that installs dependencies, builds the app and publishes it to GitHub Pages.

## Limitations

- Data does not sync across devices.
- Clearing browser data removes all records.
- The timer has no sound or notification.

## Roadmap

- [ ] Timer alerts
- [ ] Data export and import
- [ ] Automated tests
- [ ] Dark mode

## Author

Built by [Abisha](https://github.com/abisha-aryal),
