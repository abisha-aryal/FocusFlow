# FocusFlow
 
**Plan your study, stay focused and never lose track of a deadline.**
 
[![Deploy](https://github.com/abisha-aryal/FocusFlow/actions/workflows/deploy.yml/badge.svg)](https://github.com/abisha-aryal/FocusFlow/actions/workflows/deploy.yml)
[![License: Custom](https://img.shields.io/badge/License-Custom-orange.svg)](LICENSE)
 
**[Open FocusFlow](https://abisha-aryal.github.io/FocusFlow/)**
 
[Features](#features) · [Getting Started](#getting-started) · [How It Works](#how-it-works) · [Local Development](#local-development) · [Deployment](#deployment) · [License](#license)
 
---
 
## Overview
 
FocusFlow is a study productivity app that keeps tasks, assignments, learning topics and your timetable in one place. It works on phone and laptop, syncs through your account and keeps working offline.
 
## Features
 
| Feature | What you can do |
|---|---|
| **Daily Schedule** | Fit tasks, topics and assignments into your free study hours |
| **Focus Sessions** | Use a 25/5 Pomodoro timer linked to a subject or task |
| **Tasks and Assignments** | Keep a to-do list and track deadlines, priority and status |
| **Study Planner** | Organize subjects, chapters, topics, notes and progress |
| **Calendar** | View day, week and month with English and Bikram Sambat dates |
| **Study Analytics** | Review study time and progress by subject |
| **Cloud Sync** | Use the same data on all your devices |
| **Offline Support** | Keep working without internet and sync later |
| **Data Backup** | Export and restore your data |
| **Notifications** | Get reminders and timer alerts |
 
## Getting Started
 
1. Open the [live application](https://abisha-aryal.github.io/FocusFlow/).
2. Create an account or log in.
3. Add a task, then start a session under **Focus**.
 
To install it on your phone:
 
- **Android:** open in Chrome and choose *Add to Home screen*.
- **iOS:** open in Safari, choose *Share*, then *Add to Home Screen*.
 
## How It Works
 
- The React app saves changes on your device first.
- It sends them to the Express API when you are online, and receives changes from your other devices.
- The API stores data in PostgreSQL. If two devices edit the same item, the later edit wins.
- A service worker caches the app for offline use and shows push notifications.
- Passwords are hashed with `scrypt`, and each account can access only its own data.
 
### Project Structure
 
| Path | Contents |
|---|---|
| `src/` | React pages, components, hooks and app logic |
| `server/` | Express API, sync and push notifications |
| `prisma/` | Database schema and migrations |
| `public/` | Service worker, manifest and icons |
| `e2e/` | Playwright browser tests |
 
## Local Development
 
### Requirements
 
- Node.js 22.9 or later
- PostgreSQL 16 or later
 
### Installation
 
```bash
git clone https://github.com/abisha-aryal/FocusFlow.git
cd FocusFlow
cp .env.example .env
npm install
npm --prefix server install
```
 
In `.env`, set `DATABASE_URL` to your local database, `TOKEN_SECRET` to a long random value and `VITE_API_URL` to `http://localhost:3000`. See [SETUP.md](SETUP.md) for database setup. Never commit `.env`.
 
Run the migrations and generate the Prisma client:
 
```bash
npm run db:migrate
npm run prisma:generate
```
 
Start the server and the app in separate terminals:
 
```bash
npm --prefix server start
```
 
```bash
npm run dev
```
 
Open `http://localhost:5173`.
 
### Testing
 
```bash
npm run build
npm run test:e2e -- --workers=1
npm --prefix server test
```
 
## Deployment
 
| Component | Platform |
|---|---|
| Frontend | GitHub Pages, deployed by GitHub Actions on push to `main` |
| Backend API | Render |
| Database | Neon PostgreSQL |
 
Database migrations are applied manually. See [SETUP.md](SETUP.md) for configuration and deployment steps.
 
## Tech Stack
 
| Area | Technology |
|---|---|
| Frontend | React, Vite |
| Backend | Node.js, Express |
| Database | PostgreSQL, Prisma |
| Other | Web Push, GitHub Actions, Playwright |
 
## License
 
FocusFlow uses a custom non-commercial license. You may use, copy, modify and share it for non-commercial purposes if you keep the copyright notice and credit the author. Commercial use needs written permission. See [LICENSE](LICENSE) for the full terms.
 
## Author
 
**Abisha Aryal** · [GitHub](https://github.com/abisha-aryal)
 
