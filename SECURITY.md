# Security

## Reporting a problem

Please **don't open a public issue**. Use **Report a vulnerability** on the Security tab of this repository. If the button isn't there, ask the owner of the
repository for a private way to send it, and give no details in public. Say which app it is (`TA`, `STA` or `STDA`) and what you saw. Please test only on your
own copy, with made-up data.

Only the newest version on `main` gets fixes.

## How the apps protect data

- **Every request is checked on the server.** The role comes from the database each time, so a changed role or a deactivated person counts from the next request.
- **Passwords** are stored as bcrypt hashes. Staff need 15 or more characters, students 8, and common ones are refused. New people get a one-time password that they
  must change. It stops working after 7 days, or 90 for students. The 10,000 most common passwords are refused.
- **Wrong passwords** make a login wait, longer each time. After 30 in a row, an admin unlocks it. The answer is the same for an email that doesn't exist.
  A browser where someone has logged in before has its own count, so nobody can lock a teacher out by guessing from another computer.
- **Logins** end after 12 hours for staff, and after 7 days for students, who can only ask for a pass. They end at once after Logout or a password change, also
  for a copy of the cookie. A login for one app never works in another.
- **Requests from other websites** are refused, and a content security policy blocks scripts that aren't ours.
- **Rules for passes** are in one file per app, `lib/pass-rules.ts`, and tested for every role, action and status. The database itself allows only one open pass
  per student. In `TA`, nobody can give out more than 40 passes in ten minutes.
- **The audit log** is written together with every change. If one fails, neither is saved. Admins can read all of it. The database user of the running app can add to it, but
  not change or erase it.
- **Input** is checked on the server for type and length, and shown as plain text.
- **No default accounts.** The demo accounts exist only after someone runs the seed, and it refuses a database with real users. Without `DEMO_MODE` they can't log in.
- **Unsafe settings** stop the app when it starts: a short secret, or an address without encryption.
- **Big requests** are refused, and passwords are checked one after the other, so that a few people can't slow the app down for everybody.

## For whoever runs it

- Give each app its own database and its own `NEXTAUTH_SECRET`, and never commit `.env`.
- Never set `DEMO_MODE` or run the seed on a real site.
- Make the first admin with `node scripts/create-admin.js`. Have at least two admins.
- Turn on two-step login for GitHub, the hosting and the database.
- Turn on backups for the database, and try to restore one.
- Let as few people as possible connect to the database, and take the right away when they leave the team.
- When someone leaves the school, deactivate them.
- Ask staff to lock their computer when they walk away. Whoever sits down at an open one acts in their name.
- Update packages when GitHub reports a known problem. The checks also run every week. GitHub stops that after 60 days without any
  change in the repository, so turn on Dependabot alerts too.

## Known limits

- There is no two-step login and no login with Google or Microsoft yet.
- An admin can see and change everything, so give that role to few people. What they do through the app is in the audit log.
- Anyone with the owner's access to the database can change it, the audit log too.
- Someone who logs in on a new browser can still be made to wait by wrong passwords that others type for their email. A browser remembers the last 8 people.
- Very many logins at once from many places can keep new browsers out for a while. Known ones have their own line.
