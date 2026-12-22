# HallPass Pro — Three Workflow Versions

This repository is split into **three standalone Next.js apps**, each with its own schema, seed data, API routes, theme, and dev port:

| Folder | Workflow | Roles | Dev Port | Highlights |
| --- | --- | --- | --- | --- |
| [`./STA`](./STA) | **Student → Teacher → Admin** | Student, Teacher, Admin | `3001` | Classic student-requested passes, teacher approve/deny/return, admin insights, overrides, holds, and audit log (Indigo theme). |
| [`./TA`](./TA) | **Teacher → Admin** | Teacher, Admin (Students on roster only) | `3002` | No student logins — teachers issue active passes directly with time limits; admin oversight, roster management, insights, overrides, holds, and audit log (Emerald theme). |
| [`./STDA`](./STDA) | **Student → Teacher → Destination → Admin** | Student, Teacher, Destination Staff, Admin | `3003` | Chain-of-custody two-point verification with live destination capacity, Open/Closed desk toggles, 3-leg timing analytics (Transit Out, Visit, Return), >3 min transit alerts, overrides, and holds (Violet theme). |

## Quick Start (any version)

```bash
cd STA   # or TA, or STDA
npm install
cp .env.example .env         # fill DATABASE_URL & NEXTAUTH_SECRET
npx prisma migrate deploy
npm run seed                 # demo only: see the folder's README first
npm run dev
```

See each folder's `README.md` for its demo accounts.
