# Putting an app online (Firebase App Hosting)

For whoever runs the hosting. `TA`, `STA` and `STDA` are three separate apps, and a school needs only one of them. The examples are for `TA`. For another
app, change `TA` and `hallpass-ta` everywhere.

Use **App Hosting**, not the older "Firebase Hosting". The settings are in each app's `apphosting.yaml`.

## Before you start

- A Firebase project on the pay-as-you-go plan (Blaze), owned by the school. Set a budget alert.
- An empty PostgreSQL database, only for this app, for example in Neon. Choose a region close to the app: `us-east4` (Virginia) goes with Neon's `us-east-1`.
- Its **direct** address, not the "pooled" one, with `connection_limit=10` added to the end:
  `postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require&connection_limit=10`
- Node.js, and this repository with `npm ci` done in the `TA` folder.

Never put the real address or secret in a file, a chat or a commit. The commands below are for Windows PowerShell, in the `TA` folder. Replace `PROJECT` with
the ID of the Firebase project.

## The first time

**1. Log in.**

```powershell
npx -y firebase-tools@latest login
```

**2. Make the backend.** Choose region `us-east4`, the name `hallpass-ta`, the root directory `TA`, this repository and the branch `main`. When it asks to
deploy now, say **no**. It shows the address of the app. Keep that for step 4.

```powershell
npx -y firebase-tools@latest apphosting:backends:create --project PROJECT
```

**3. Save the two secrets.** Each command asks for the value, and then who may read it: choose `hallpass-ta`. Don't let it change `apphosting.yaml`, the names
are already there.

```powershell
npx -y firebase-tools@latest apphosting:secrets:set TA_DATABASE_URL --project PROJECT
```

For the second one, first make a random value. Every app needs its own:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

```powershell
npx -y firebase-tools@latest apphosting:secrets:set TA_NEXTAUTH_SECRET --project PROJECT
```

**4. Settings in the Firebase console**, under App Hosting, `hallpass-ta`, Settings:

- **Environment:** add `NEXTAUTH_URL`, the full address of the app with `https://` and no `/` at the end. Logins don't work without it.
- **Deployment:** turn automatic rollouts **off**. Otherwise every merge into `main` goes online at once, before its database is ready.
- Only for a demo with made-up data: add `DEMO_MODE` with the value `true`. Never do this on a site with real people.

If the school isn't on US Eastern time, change `SCHOOL_TIME_ZONE` in `apphosting.yaml`.

**5. Set up the database.** Open a new PowerShell window in the `TA` folder. This asks for the address and keeps it only in that window:

```powershell
$env:DATABASE_URL = Read-Host "Database address"
```

```powershell
npx prisma migrate deploy
```

Look at the `Datasource` line: it must show the new database. Then make the first admin, and close the window:

```powershell
node scripts/create-admin.js
```

**6. Put it online.**

```powershell
npx -y firebase-tools@latest apphosting:rollouts:create hallpass-ta --git-branch main --project PROJECT
```

**7. Check it.** Log in, open every tab, make and close a pass, and log out. Then, on a shared computer:

```powershell
npx -y firebase-tools@latest logout
```

## Every update after that

1. Merge into `main`, and get the new code with `git pull` and `npm ci`.
2. Do step 5 again, without the admin. It does nothing when there is no change to the database.
3. Do step 6 again.

Something wrong? The Firebase console can go back to an earlier rollout. That doesn't change the database back.

## Good to know

- **The first visit is slow** after a quiet time, because the app sleeps. `minInstances: 1` in `apphosting.yaml` keeps it awake and costs more.
- **Connections:** 5 copies of the app with 10 connections each make 50 at most. If you raise `maxInstances`, check how many the database allows.
- **Another hosting:** set `CLIENT_IP_HEADER` to the header in which that company always writes the visitor's address itself. If there is none, leave it out.
- **Own address**, such as `passes.school.org`: add it in the console, change `NEXTAUTH_URL`, and do step 6 again.
