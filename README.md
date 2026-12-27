# FocusFlow

A free productivity web app for students to manage study, assignments and daily tasks in one place.

**Live app:** https://abisha-aryal.github.io/FocusFlow/

## Why FocusFlow

Students often juggle a timer in one app, deadlines in another and to-dos somewhere else. FocusFlow brings them together, free to use with no account.

## Features

- **Dashboard:** today's focus time, schedule, tasks and deadlines
- **Focus Tracker:** 25-minute Pomodoro sessions with daily, weekly, monthly and per-subject totals
- **Assignments:** due dates, priorities and overdue highlighting
- **Study Planner:** subjects, topics, notes and progress
- **Calendar:** day and week views, starting on Sunday
- **Learning Goals:** skills beyond coursework, with target dates and progress
- **Daily To-do:** today, tomorrow and upcoming tasks

## Architecture

FocusFlow is a client-only single-page app with no backend.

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

- **Browser storage over a database:** no sign-up or server costs, and each student's data stays on their own device.
- **Timer state in `App`:** the timer keeps running while you move between pages.
- **End time instead of a countdown:** the timer stays accurate after a refresh.
- **Local dates:** daily totals follow the user's time zone.

## Deployment

Each push to `main` runs a GitHub Actions workflow that installs dependencies, builds the app and publishes it to GitHub Pages.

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

Built by Abisha, for fellow students.
