# WorkDesk (BOSS_Bh)

Boss–Business Head work desk. Two roles only: `BOSS` and `BUSINESS_HEAD`.

Repo: [https://github.com/abhi12345lk-svg/BOSS_Bh](https://github.com/abhi12345lk-svg/BOSS_Bh)

## Stack

- Client: React (Vite) + Tailwind CSS in `client/`
- Server: Node.js + Express + Mongoose in `server/`
- Database: MongoDB Atlas (`MONGO_URI`)

## Project layout

```text
BOSS_Bh/
  client/          React app (port 5173)
  server/          Express API (port 5000)
  package.json     Root scripts for install, seed, and dev
```

## Setup

1. Clone the repo and install dependencies:

```bash
git clone https://github.com/abhi12345lk-svg/BOSS_Bh.git
cd BOSS_Bh
npm run install:all
```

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

4. Seed demo users and start both apps:

```bash
npm run seed
```

Then in two terminals:

```bash
npm run dev:server
npm run dev:client
```

Open `http://localhost:5173`. The API runs on `http://localhost:5000`.

## Demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Boss | boss@workdesk.com | Boss@123 |
| Business Head | head@workdesk.com | Head@123 |

## Notes

- `.env` files stay local and are not committed.
- `node_modules` and `client/dist` are ignored; install and build after clone.
- Timestamps are stored in UTC and shown in IST (`Asia/Kolkata`).
- Role checks run on the API, not only in the UI.
