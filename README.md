# HallPass Pro — Three Workflow Versions

This repository is split into **three standalone Next.js apps**, each with its own schema, seed data, API routes, theme, and dev port:

| Folder | Workflow | Roles | Dev Port | Highlights |
| --- | --- | --- | --- | --- |
| [`./STA`](./STA) | **Student → Teacher → Admin** | Student, Teacher, Admin | `3001` | Student-requested passes to the teacher they're with, teacher approve/deny/return, whole-school search, admin insights, overrides, holds, and audit log (Indigo theme). |
| [`./TA`](./TA) | **Teacher → Admin** | Teacher, Admin (Students on roster only) | `3002` | No student logins — any teacher issues active passes directly with time limits; admin insights, overrides, holds, and audit log (Emerald theme). |
| [`./STDA`](./STDA) | **Student → Teacher → Destination → Admin** | Student, Teacher, Destination Staff, Admin | `3003` | Chain-of-custody two-point verification with live destination capacity, Open/Closed desk toggles, 3-leg timing analytics (Transit Out, Visit, Return), >3 min transit alerts, overrides, and holds (Violet theme). |

## Quick Start (any version)

```bash
cd STA   # or TA, or STDA
npm ci
cp .env.example .env         # fill DATABASE_URL & NEXTAUTH_SECRET
npx prisma migrate deploy
npm run seed                 # demo only: see the folder's README first
npm run dev
```

See each folder's `README.md` for its demo accounts.

In all three, admins manage staff, students (one by one or from a CSV file), destinations and holds in the app.

## Guides and documents

- One page each: [admins](docs/guides/admin.md) · TA: [teachers](docs/guides/ta-teacher.md) · STA: [teachers](docs/guides/sta-teacher.md),
  [students](docs/guides/sta-student.md) · STDA: [teachers](docs/guides/stda-teacher.md), [students](docs/guides/stda-student.md),
  [desk staff](docs/guides/stda-desk.md)
- [What is stored, and who sees it](docs/privacy.md)
- [Security](SECURITY.md)
- [Putting an app online](docs/deploy.md), with Firebase App Hosting and a Cloud SQL database
