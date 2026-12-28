# Turning on the backend

Do these once, in this order. No credit card is needed.

## 1. Put the new code on GitHub
Upload everything in this folder to your `FocusFlow` repository, replacing the old files.
GitHub Pages rebuilds your app by itself.

The `.github` folder is hidden and may be skipped by the upload. If so, open `.github/workflows/deploy.yml` on GitHub,
press the pencil, and add these two lines under `- run: npm run build` (indented 8 and 10 spaces):
```
        env:
          VITE_API_URL: ${{ vars.VITE_API_URL }}
```

## 2. Database (Neon)
1. Sign up at https://neon.com and create a project.
2. Click **Connect** and copy the connection string (it starts with `postgresql://`). Keep it private.

## 3. Server (Render)
1. Sign up at https://render.com with your GitHub account.
2. Choose **New > Blueprint** and pick your `FocusFlow` repository.
3. Fill in:
   - `DATABASE_URL`: the string from Neon
   - `APP_PASSWORD`: a long password only you know (at least 8 characters)
4. Deploy, then copy the server address, like `https://focusflow-server.onrender.com`.
5. Open that address with `/health` at the end. You should see `{"ok":true}`.

## 4. Connect the app to the server
1. In your GitHub repository: **Settings > Secrets and variables > Actions > Variables > New repository variable**.
2. Name `VITE_API_URL`, value: your Render address.
3. Go to **Actions > Deploy > Run workflow**.

## 5. Log in
Open https://abisha-aryal.github.io/FocusFlow/ on your laptop, choose **Sync**, and log in.
Do the same on your phone. Records already on either device are kept and combined.

- Phone icon: Android Chrome: menu > **Add to Home screen**. iPhone Safari: Share > **Add to Home Screen**.
- Then press **Turn on** under Notifications.

## Good to know
- Render's free server sleeps after 15 minutes without use, so the first sync can take about a minute.
  The app still works while you wait.
- Reminders and the 25-minute alert need the app to be open. A phone may delay them until you return to it.

## Running it on your own computer
```
cd server && npm install
DATABASE_URL="..." APP_PASSWORD="..." TOKEN_SECRET="any-long-random-text" npm start
# in a second terminal, from the main folder:
npm install && VITE_API_URL=http://localhost:3000 npm run dev
```
