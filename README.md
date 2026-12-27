# FocusFlow

A personal productivity web app that keeps study, plans and daily tasks in one place.

**Live app:** https://abisha-aryal.github.io/FocusFlow/

## Motivation

I wanted a free app with both a to-do list and a Pomodoro timer, and I couldn't find one that matched how I study. So I built my own.

## Features

- **Dashboard:** today's focus time, schedule, tasks and deadlines
- **Focus Tracker:** 25-minute Pomodoro sessions with daily, weekly, monthly and per-subject totals
- **Assignments:** due dates, priorities and overdue highlighting
- **Study Planner:** subjects, topics, notes and progress
- **Calendar:** day and week views, starting on Sunday
- **Learning Goals:** side learning with target dates and progress
- **Daily To-do:** today, tomorrow and upcoming tasks

## Architecture

FocusFlow is a client-only single-page app. There is no backend.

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

## Project Structure

```text
src/
├── main.jsx        Entry point
├── App.jsx         Navigation and shared state
├── styles.css      Styling
├── pages/          One component per section
├── components/     Reusable add, edit and delete list
├── hooks/          Pomodoro timer logic
└── lib/            Date and storage helpers
```

## Design Decisions

- **localStorage over a database:** the app has a single user, so a server would add cost and upkeep.
- **Timer state in `App`:** the timer keeps running while you move between pages.
- **End time instead of a countdown:** the timer stays accurate after a refresh or in a background tab.
- **Local dates:** daily totals follow the user's time zone, not UTC.

## Deployment

A push to `main` triggers GitHub Actions:

1. Install dependencies with `npm ci`
2. Build with `npm run build`
3. Publish `dist/` to GitHub Pages

## Limitations

- Data stays in one browser and does not sync across devices.
- Clearing browser data removes all records.
- The timer has no sound or notification.

## Roadmap

- [ ] Timer alerts
- [ ] Data export and import
- [ ] Automated tests
- [ ] Dark mode

## Author

Abisha, Software Engineering student
