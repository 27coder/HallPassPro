# HallPass Pro — TA (Teacher → Admin)

A streamlined 2-role workflow where **students do not log in or create passes**:
1. **Teacher** selects a student from their roster and issues an active hall pass directly with a configurable time limit (blocked automatically if the student has an active admin hold or an open pass).
2. **Admin** sees every pass across the school, views insights/analytics, **overrides** passes (recall/revoke/force-return/reactivate), manages roster students, places/lifts **student holds**, and reviews the audit log.

## Setup

1. `npm install`
2. Copy `.env.example` to `.env.local` and set `DATABASE_URL` and `NEXTAUTH_SECRET`
3. `npx prisma db push`
4. `npm run seed`
5. `npm run dev` (runs on http://localhost:3002)

## Demo Accounts

- **Admin:** `admin@example.com` / `admin123`
- **Teacher (Ms. Rivera, Rm 101):** `teacher@example.com` / `teacher123`
- **Teacher (Mr. Chen, Rm 204):** `teacher2@example.com` / `teacher123`
