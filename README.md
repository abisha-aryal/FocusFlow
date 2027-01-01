# FocusFlow
 
> A study productivity app that helps students plan tasks, stay focused, and never miss a deadline.
 
[![Deploy](https://github.com/abisha-aryal/FocusFlow/actions/workflows/deploy.yml/badge.svg)](https://github.com/abisha-aryal/FocusFlow/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
 
**[Open the live app](https://abisha-aryal.github.io/FocusFlow/)**
 
[Features](#features) · [Quick Start](#quick-start) · [Local Development](#local-development) · [Configuration](#configuration) · [Deployment](#deployment) · [Troubleshooting](#troubleshooting)
 
## Why FocusFlow
 
- Tasks, assignments, and timetable stay in one place.
- A built-in Pomodoro timer records study time by subject.
- Each account has its own private data, synced between phone and laptop.
- Changes made offline are saved on the device and synced later.
 
## Features
 
| Feature | Description |
|---|---|
| **Focus** | 25-minute sessions and 5-minute breaks, linked to a subject or task |
| **Tasks** | Compulsory and "to consider" lists |
| **Assignments** | Due date, priority, status, and optional subject |
| **Calendar** | Day, week, and month views with English and Bikram Sambat dates |
| **Study Planner** | Subjects, chapters, topics, nested checklists, notes, and progress |
| **Habits** | Daily completion, weekly goals, and streaks |
| **History** | Study time by period and subject |
| **Backup** | Export your data as a file and import it again |
| **Account** | Email sign-up, preferences, theme, and timezone |
| **Notifications** | Push reminders and timer alerts |
 
## Quick Start
 
1. Open the [live app](https://abisha-aryal.github.io/FocusFlow/).
2. Create an account, or log in.
3. Add a task, then start a session under **Focus**.
 
To install it on a phone:
 
- **Android:** Chrome > menu > **Add to Home screen**
- **iPhone:** Safari > **Share** > **Add to Home Screen**
 
**Using an older version?** Open it while online, log in, and accept the prompt to move the data on that device into your account.
 
## Local Development
 
**Prerequisites:** Node.js 22.9 or later and PostgreSQL 16 or later.
 
```powershell
git clone https://github.com/abisha-aryal/FocusFlow.git
cd FocusFlow
Copy-Item .env.example .env
npm install
npm --prefix server install
```
 
Create a local database and set `DATABASE_URL` and `TOKEN_SECRET` in `.env`, as described in [SETUP.md](SETUP.md). Then apply the migrations:
 
```powershell
npm run db:migrate
npm run prisma:generate
```
 
Start the server and the app in two terminals:
 
```powershell
npm --prefix server start
```
 
```powershell
npm run dev
```
 
Open `http://localhost:5173`. The API listens on `http://localhost:3000`.
 
### Tests
 
```powershell
npm run build
npm run test:e2e -- --workers=1
npm --prefix server test
```
 
## Configuration
 
| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `TOKEN_SECRET` | Yes | Random secret that signs logins. Changing it logs everyone out |
| `ALLOWED_ORIGIN` | For GitHub Pages | Addresses allowed to call the API |
| `PORT` | No | Server port. Default: `3000` |
| `VITE_API_URL` | No | API address used by the frontend |
| `APP_URL` | Password reset | Frontend address used in reset links |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Password reset | Email provider settings |
 
Never commit `.env`.
 
## Deployment
 
| Part | Host |
|---|---|
| Frontend | GitHub Pages, deployed on each push to `main` |
| API | Render, configured in [render.yaml](render.yaml) |
| Database | Neon PostgreSQL |
 
1. In Render, set `DATABASE_URL` to your Neon connection string and `ALLOWED_ORIGIN` to `https://abisha-aryal.github.io`.
2. In GitHub Actions variables, set `VITE_API_URL` to your Render address.
3. Apply database migrations yourself before using a new database or a changed schema. The Render build does not run them.
 
## Troubleshooting
 
| Problem | Fix |
|---|---|
| First login is slow | The free server may be waking up. Wait about a minute |
| Old design still showing | Close the app fully and reopen it |
| No password reset email | Email delivery needs the SMTP settings |
| No notifications on iPhone | Open from the Home Screen icon, log in, and turn notifications on (iOS 16.4+) |
| No notifications when closed | A scheduler must call `<server-address>/tick` every minute |
 
## Tech Stack
 
React, Vite, Node.js, Express, PostgreSQL, Prisma, Web Push, GitHub Actions
 
## License
 
MIT © 2026 Abisha Aryal. See [LICENSE](LICENSE).
 
## Author
 
**Abisha Aryal** · [GitHub](https://github.com/abisha-aryal)
 
