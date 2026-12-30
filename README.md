# Inext Software Solutions (BOSS_Bh)

Internal app for **Inext Software Solutions**, Raipur. Two roles only: `BOSS` (Admin) and `BUSINESS_HEAD` (Employee).

Repo: [https://github.com/abhi12345lk-svg/BOSS_Bh](https://github.com/abhi12345lk-svg/BOSS_Bh)  
Live app: [https://boss-bh.vercel.app](https://boss-bh.vercel.app)

## How the stack fits together

```text
Browser
  └─ React (Vite)  →  /api  →  Express API  →  MongoDB Atlas
                         ↑
Local: Vite proxies /api and /uploads to http://localhost:5000
Vercel: same domain serves the React build and /api serverless functions
```

- Client: React (Vite) + Tailwind CSS in `client/`
- Server: Node.js + Express + Mongoose in `server/`
- Database: MongoDB Atlas (`MONGO_URI`) — local and Vercel use this same Atlas database
- Hosting: Vercel project `boss-bh`, production branch `main`
- Files: uploads live in Atlas GridFS, so they work on Vercel

## Project layout

```text
BOSS_Bh/
  api/             Vercel serverless API entry
  client/          React app (port 5173)
  server/          Express API (port 5000 locally)
  vercel.json      Vercel build, Mumbai region, API rewrites, daily cron
  package.json     Root scripts for install, seed, and dev
```

## Local setup

1. Clone the repo and install dependencies:

```bash
git clone https://github.com/abhi12345lk-svg/BOSS_Bh.git
cd BOSS_Bh
npm install
```

Root `npm install` also installs `server/` and `client/` through `postinstall`.

2. Create local env files from the examples:

```bash
copy server\.env.example server\.env
copy client\.env.example client\.env
```

On macOS/Linux:

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

3. Put the MongoDB Atlas URI in `server/.env` as `MONGO_URI`. Keep `JWT_SECRET` and `CRON_SECRET` private.

4. In Atlas, allow your current IP. For Vercel, add `0.0.0.0/0` in Network Access.

5. Start both apps from the repo root:

```bash
npm run dev
```

Open `http://localhost:5173`. The React app calls `/api`, and Vite forwards those requests to `http://localhost:5000`.

`npm run seed` only creates missing demo accounts. It does not reset passwords or change existing employee logins.

### Common local issues

| Problem | Meaning | Fix |
| --- | --- | --- |
| `Missing script: "dev"` at repo root | Root scripts were not installed | From `Boss-Bh`, run `npm install`, then `npm run dev` |
| `Port 5173 is already in use` | The app is already running | Open `http://localhost:5173`. Stop the other process only if you need a restart |
| `npm i` only audits 1 package at root | Dependencies live in `server/` and `client/` | Run `npm install` from the repo root |
| Login works locally but API calls fail | Client is not using `/api` | Keep `VITE_API_URL=/api` in `client/.env` |

## GitHub and Vercel

1. GitHub repo: `abhi12345lk-svg/BOSS_Bh`, default branch `main`.
2. Vercel project `boss-bh` is connected to that repo. A push to `main` deploys production.
3. Keep the Vercel root directory as the repo root. `vercel.json` builds the client and serves `/api`.
4. Set these Vercel Environment Variables for Production and Preview:

| Name | Value |
| --- | --- |
| `MONGO_URI` | Atlas connection string |
| `JWT_SECRET` | Long random secret |
| `CLIENT_URL` | `https://boss-bh.vercel.app` |
| `CRON_SECRET` | Long random secret |
| `VITE_API_URL` | `/api` |

5. After deploy, check `https://boss-bh.vercel.app/api/health`. It should return `status: ok` and `db: connected`.

Hobby Vercel cron can run only once a day. Reminder jobs also run from live API traffic, at most once a minute, so due alerts still fire while the app is in use.

For Atlas, keep Network Access open to `0.0.0.0/0` because Vercel has no fixed IPs. `vercel.json` deploys API functions in **bom1**.

## Sign in

Use the email and password created by Admin. Demo passwords are not stored in this repository.

## Notes

- `.env` files stay local and are not committed.
- `node_modules` and `client/dist` are ignored; install and build after clone.
- Timestamps are stored in UTC and shown in IST (`Asia/Kolkata`).
- Role checks run on the API, not only in the UI.
