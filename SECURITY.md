# Security

## Reporting a problem

Please **don't open a public issue**. Use **Report a vulnerability** on the Security tab of this repository. If the button isn't there, ask the owner of the
repository for a private way to send it, and give no details in public. Say which app it is (`TA`, `STA` or `STDA`) and what you saw. Please test only on your
own copy, with made-up data.

Only the newest version on `main` gets fixes.

## How the apps protect data

- **Every request is checked on the server.** The role comes from the database each time, so a changed role or a deactivated person counts from the next request.
- **Passwords** are stored as bcrypt hashes. Staff need 15 or more characters, students 8, and common ones are refused. New people get a one-time password that they
  must change.
- **Wrong passwords** make a login wait, longer each time. After 30 in a row, an admin unlocks it. The answer is the same for an email that doesn't exist.
- **Logins** end after 12 hours, and at once after a password change. A login for one app never works in another.
- **Requests from other websites** are refused, and a content security policy blocks scripts that aren't ours.
- **Rules for passes** are in one file per app, `lib/pass-rules.ts`, and tested for every role, action and status. The database itself allows only one open pass
  per student.
- **The audit log** is written together with every change. If one fails, neither is saved.
- **Input** is checked on the server for type and length, and shown as plain text.
- **No default accounts.** The demo accounts exist only after someone runs the seed, and it refuses a database with real users.

## For whoever runs it

- Give each app its own database and its own `NEXTAUTH_SECRET`, and never commit `.env`.
- Never set `DEMO_MODE` or run the seed on a real site.
- Make the first admin with `node scripts/create-admin.js`. Have at least two admins.
- Turn on two-step login for GitHub, the hosting and the database.
- Turn on backups for the database, and try to restore one.
- Let as few people as possible connect to the database, and take the right away when they leave the team.
- When someone leaves the school, deactivate them.
- Update packages when GitHub's checks report a known problem.

## Known limits

- There is no two-step login and no login with Google or Microsoft yet.
- An admin can see and change everything, so give that role to few people. What they do through the app is in the audit log.
- Anyone with direct access to the database can change it, the audit log too.
