# Inext Software Solutions (BOSS_Bh)

Internal app for **Inext Software Solutions**, Raipur. Two roles only: `BOSS` and `BUSINESS_HEAD`.

Repo: [https://github.com/abhi12345lk-svg/BOSS_Bh](https://github.com/abhi12345lk-svg/BOSS_Bh)

## Stack

- Client: React (Vite) + Tailwind CSS in `client/`
- Server: Node.js + Express + Mongoose in `server/`
- Database: MongoDB Atlas (`MONGO_URI`)
- Hosting: Vercel (frontend + serverless API)

## Project layout

```text
BOSS_Bh/
  api/             Vercel serverless API entry
  client/          React app (port 5173)
  server/          Express API (port 5000 locally)
  vercel.json      Vercel build and route config
  package.json     Root scripts for install, seed, and dev
```

## Local setup

1. Clone the repo and install dependencies:

```bash
git clone https://github.com/abhi12345lk-svg/BOSS_Bh.git
cd BOSS_Bh
npm run install
```

After `npm install` at the repo root, `postinstall` also installs dependencies in `server/` and `client/`.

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

3. Put your MongoDB Atlas URI in `server/.env` as `MONGO_URI`. Keep `JWT_SECRET` private.

4. In Atlas, allow your current IP. For Vercel, add `0.0.0.0/0` in Network Access.

5. Seed demo users and start both apps:

```bash
npm run seed
npm run dev
```

`npm run dev` starts the API and the React app together from the repo root. You can also use two terminals with `npm run dev:server` and `npm run dev:client`.

Open `http://localhost:5173`. The API runs on `http://localhost:5000`.

### Common local issues

| Problem | Meaning | Fix |
| --- | --- | --- |
| `Missing script: "dev"` at repo root | Root had no `dev` before; only `dev:server` / `dev:client` existed | From `Boss-Bh`, run `npm run dev` |
| `Port 5173 is already in use` | Vite is already running (another terminal or an old dev server) | Open `http://localhost:5173` — do not start `client` again. To restart, stop the other terminal first. |
| `npm i` only audits 1 package at root | Dependencies live in `server/` and `client/` | Run `npm run install` from the repo root |

## Vercel setup

1. Import this GitHub repo in Vercel.
2. Keep the root directory as the repo root. `vercel.json` already builds the client and serves the API.
3. Add these Environment Variables:

| Name | Value |
| --- | --- |
| `MONGO_URI` | Atlas connection string |
| `JWT_SECRET` | Long random secret |
| `CLIENT_URL` | Your Vercel URL, for example `https://your-app.vercel.app` |
| `CRON_SECRET` | Long random secret |
| `VITE_API_URL` | `/api` |

4. Deploy. The React app and `/api` routes run on the same Vercel domain.

5. For responsive production performance: use a MongoDB Atlas cluster in **Mumbai (ap-south-1)** if possible, keep **Network Access** open to `0.0.0.0/0` (Vercel has no fixed IPs), and confirm `vercel.json` deploys API functions in **bom1** near Atlas. The first request after idle may take a few seconds (serverless cold start); later requests should be much faster.

## Demo accounts

| Role | User ID | Password |
| --- | --- | --- |
| Boss | `boss` | `test` |
| Business Head (BH) | `bh` | `test` |
| Boss (alt) | `test` or `test@test.com` | `test` |
| Boss (legacy) | `boss@workdesk.com` | `Boss@123` |
| Business Head (legacy) | `head@workdesk.com` | `Head@123` |

## Notes

- `.env` files stay local and are not committed.
- Uploaded files are stored in MongoDB Atlas GridFS so they work on Vercel.
- `node_modules` and `client/dist` are ignored; install and build after clone.
- Timestamps are stored in UTC and shown in IST (`Asia/Kolkata`).
- Role checks run on the API, not only in the UI.
