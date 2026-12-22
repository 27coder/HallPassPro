# HallPass Pro — STDA (Student → Teacher → Destination → Admin)

A 4-role **chain-of-custody** hall pass workflow that eliminates students wandering between class and their destination:
1. **Student** selects a live destination (showing real-time capacity & open/closed status) and submits a request.
2. **Teacher** approves (student becomes **In Transit Out** — 3-minute transit alert starts automatically!).
3. **Destination Staff** (Nurse, Library, Counselor, Main Office) checks the student **In** on arrival and taps **Send Back** (with optional note) when they leave.
4. **Teacher** confirms **Returned** back in the classroom.
5. **Admin** sees every checkpoint, **3-leg average durations** (Transit Out / Visit / Return), live destination occupancy, transit alerts, overrides, holds, and audit logs.

## Setup

1. `npm install`
2. Copy `.env.example` to `.env` and set `DATABASE_URL` and `NEXTAUTH_SECRET`. Use a database that only this app uses.
3. `npx prisma migrate deploy`. If the database was set up with `db push` before, start with an empty one.
4. Then one of:
   - **Demo, fake data only:** set `DEMO_MODE`, `ALLOW_DEMO_SEED` and `DEMO_SEED_TARGET` (`user@host/database` from your `DATABASE_URL`), then `npm run seed`.
   - **Real use:** leave those unset and run `node scripts/create-admin.js`.
5. `npm run dev` (runs on http://localhost:3003)

## Logins

- Staff passwords need 15 or more characters. The password from `create-admin.js` must be changed at the first login.
- After 5 wrong passwords in a row, that login has to wait: 1 minute, then 2, 4, 8, up to an hour. After 30, an admin unlocks it with
  `node scripts/unlock-login.js someone@school.org`.
- Give each app its own `NEXTAUTH_SECRET`.

## Passes left open

A pass still open from an earlier day stops counting as out, and the student can get a new one. It's shown as "not confirmed", because nobody
confirmed the return. Set `SCHOOL_TIME_ZONE` so the day starts at the right time. The demo passes are from the day you ran the seed.

## Shared files

Some files are the same in all three apps. `scripts/sync-shared.mjs` in the main folder lists them. Edit them in `TA` only, then run
`node scripts/sync-shared.mjs` there.

## Checks

`npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build`. GitHub runs them on every pull request.

## Demo Accounts

These exist only after seeding. The login page lists them only when `DEMO_MODE` is `true`.

- **Admin:** `admin@example.com` / `admin123`
- **Teacher (Ms. Rivera):** `teacher@example.com` / `teacher123`
- **Destination — Nurse:** `nurse@example.com` / `nurse123`
- **Destination — Library:** `library@example.com` / `library123`
- **Student (Alex Morgan):** `student@example.com` / `student123`
- **Student on Hold (Jordan Lee):** `jordan@example.com` / `student123`
