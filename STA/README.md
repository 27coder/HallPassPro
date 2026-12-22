# HallPass Pro — STA (Student → Teacher → Admin)

The classic 3-role hall pass workflow:
1. **Student** requests a hall pass (blocked automatically if on an active admin hold or if they already have an open pass).
2. **Teacher** approves, denies, or confirms return for their students (sees live timers, overdue alerts, and admin hold warnings).
3. **Admin** sees every pass across the school, views analytics/insights, **overrides** teacher decisions (approve/deny/recall/force-return), places/lifts **student holds** with reasons & optional expiration, and tracks every action in an audit log.

## Setup

1. `npm install`
2. Copy `.env.example` to `.env` and set `DATABASE_URL` and `NEXTAUTH_SECRET`. Use a database that only this app uses.
3. `npx prisma migrate deploy`. If the database was set up with `db push` before, start with an empty one.
4. Then one of:
   - **Demo, fake data only:** set `DEMO_MODE`, `ALLOW_DEMO_SEED` and `DEMO_SEED_TARGET` (`user@host/database` from your `DATABASE_URL`), then `npm run seed`.
   - **Real use:** leave those unset and run `node scripts/create-admin.js`.
5. `npm run dev` (runs on http://localhost:3001)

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
- **Teacher (Ms. Rivera, Rm 101):** `teacher@example.com` / `teacher123`
- **Teacher (Mr. Chen, Rm 204):** `teacher2@example.com` / `teacher123`
- **Student (Alex Morgan):** `student@example.com` / `student123`
- **Student on Hold (Jordan Lee):** `jordan@example.com` / `student123`
