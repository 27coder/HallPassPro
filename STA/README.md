# HallPass Pro — STA (Student → Teacher → Admin)

The classic 3-role hall pass workflow:
1. **Student** requests a hall pass (blocked automatically if on an active admin hold or if they already have an open pass).
2. **Teacher** approves, denies, or confirms return for their students (sees live timers, overdue alerts, and admin hold warnings).
3. **Admin** sees every pass across the school, views analytics/insights, **overrides** teacher decisions (approve/deny/recall/force-return), places/lifts **student holds** with reasons & optional expiration, and tracks every action in an audit log.

## Setup

1. `npm install`
2. Copy `.env.example` to `.env.local` and set `DATABASE_URL` and `NEXTAUTH_SECRET`
3. `npx prisma db push`
4. `npm run seed`
5. `npm run dev` (runs on http://localhost:3001)

## Demo Accounts

- **Admin:** `admin@example.com` / `admin123`
- **Teacher (Ms. Rivera, Rm 101):** `teacher@example.com` / `teacher123`
- **Teacher (Mr. Chen, Rm 204):** `teacher2@example.com` / `teacher123`
- **Student (Alex Morgan):** `student@example.com` / `student123`
- **Student on Hold (Jordan Lee):** `jordan@example.com` / `student123`
