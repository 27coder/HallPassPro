# HallPass Pro — STDA (Student → Teacher → Destination → Admin)

A 4-role **chain-of-custody** hall pass workflow that eliminates students wandering between class and their destination:
1. **Student** selects a live destination (showing real-time capacity & open/closed status) and submits a request.
2. **Teacher** approves (student becomes **In Transit Out** — 3-minute transit alert starts automatically!).
3. **Destination Staff** (Nurse, Library, Counselor, Main Office) checks the student **In** on arrival and taps **Send Back** (with optional note) when they leave.
4. **Teacher** confirms **Returned** back in the classroom.
5. **Admin** sees every checkpoint, **3-leg average durations** (Transit Out / Visit / Return), live destination occupancy, transit alerts, overrides, holds, and audit logs.

## Setup

1. `npm install`
2. Copy `.env.example` to `.env.local` and set `DATABASE_URL` and `NEXTAUTH_SECRET`
3. `npx prisma db push`
4. `npm run seed`
5. `npm run dev` (runs on http://localhost:3003)

## Demo Accounts

- **Admin:** `admin@example.com` / `admin123`
- **Teacher (Ms. Rivera):** `teacher@example.com` / `teacher123`
- **Destination — Nurse:** `nurse@example.com` / `nurse123`
- **Destination — Library:** `library@example.com` / `library123`
- **Student (Alex Morgan):** `student@example.com` / `student123`
- **Student on Hold (Jordan Lee):** `jordan@example.com` / `student123`
