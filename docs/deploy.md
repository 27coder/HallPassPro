# Putting an app online (Firebase)

For the **owner** of the Firebase project, the person who pays and has all rights. The app and its database are both in that project:

- **Firebase App Hosting** runs the app. Not the older "Firebase Hosting".
- **Cloud SQL for PostgreSQL** is the database. It's the same product that Firebase SQL Connect uses, in the same project and on the same bill.

`TA`, `STA` and `STDA` are three separate apps, and a school needs only one of them. The examples are for `TA`. For another app, change `TA`, `hallpass-ta` and
`hallpass_ta` everywhere.

**Not Firestore.** The apps need PostgreSQL. Don't run `firebase init dataconnect` or `firebase deploy --only dataconnect` for these databases: it can change or drop tables.

## Before you start

- A Firebase project on the pay-as-you-go plan (Blaze), with a budget alert. An alert only sends an email. It doesn't stop the costs. Firebase also has a
  spend cap for App Hosting, but when it's reached the app is offline until you raise it.
- Two-step login on every Google account that can open the project. Nobody shares a login: invite each person with their own account.
- **What it costs:** the smallest database (`db-f1-micro`) is about 10 US dollars a month in Virginia, and App Hosting comes on top. Look at Google's price page for
  today's prices. The database costs money all the time, also when nobody uses the app.
- **Before real students:** the school agrees in writing, or owns the project itself. See [privacy.md](privacy.md).

All commands are for **Cloud Shell**, a terminal in the browser with everything installed. Open https://shell.cloud.google.com and log in as the owner. When it asks
to authorize, say yes. Replace `PROJECT` with the ID of the Firebase project:

```bash
gcloud config set project PROJECT
```

```bash
git clone https://github.com/27coder/HallPassPro.git && cd HallPassPro/TA && npm ci
```

Is Cloud Shell closed and opened again? Then do `gcloud config set project PROJECT` and `cd HallPassPro/TA` again.

## The first time

**1. Log in to Firebase.** It shows a link and asks for the code from it.

```bash
npx -y firebase-tools@16.0.1 login --no-localhost
```

**2. Make the backend.** First an account that only this app runs as. Without it, all apps in the project share one, and each could read the passwords of the others.

```bash
gcloud services enable iam.googleapis.com && gcloud iam service-accounts create hallpass-ta-run
```

```bash
for ROLE in firebaseapphosting.computeRunner developerconnect.readTokenAccessor storage.objectViewer cloudsql.client; do
  gcloud projects add-iam-policy-binding PROJECT --condition=None --role=roles/$ROLE \
    --member=serviceAccount:hallpass-ta-run@PROJECT.iam.gserviceaccount.com
done
```

Does it say that the account doesn't exist? Wait a minute and run it again. Then the backend. Choose region `us-east4`, the name `hallpass-ta`, the root directory
`TA`, this repository and the branch `main`. For the runtime choose `nodejs24`, not the one without a number, because only that one gets security updates by itself.
When it asks to deploy now, say **no**. It shows the address of the app. Keep that for step 7.

```bash
npx -y firebase-tools@16.0.1 apphosting:backends:create --project PROJECT --service-account hallpass-ta-run@PROJECT.iam.gserviceaccount.com
```

**3. Make the database server.** Once for all apps. It takes about 10 minutes.

```bash
gcloud services enable sqladmin.googleapis.com secretmanager.googleapis.com
```

```bash
gcloud sql instances create hallpass \
  --database-version=POSTGRES_17 --edition=enterprise --tier=db-f1-micro --region=us-east4 \
  --storage-type=SSD --storage-size=10 --storage-auto-increase \
  --assign-ip --connector-enforcement=REQUIRED --ssl-mode=ENCRYPTED_ONLY \
  --backup --backup-start-time=07:00 --retained-backups-count=14 --enable-point-in-time-recovery \
  --deletion-protection
```

Nobody can connect to it directly. Only accounts that you allow get in, through Google's own connector.

**4. Check that only the right accounts can reach it.** The list has the accounts from step 2 of your apps, and the people you allowed. Nobody else.

```bash
gcloud projects get-iam-policy PROJECT --flatten=bindings --filter=bindings.role:roles/cloudsql.client --format='value(bindings.members)'
```

**5. Make the database of this app.** Every app has its own database, users and passwords. There are two users: the **owner** only changes the tables, and the app itself
gets one with fewer rights. If somebody ever breaks into the app, they still can't erase the audit log. The passwords are made here and go straight into Google's safe
place for secrets, so nobody has to see or copy them. Run these in the same window:

```bash
gcloud sql databases create hallpass_ta --instance=hallpass
```

```bash
OWNER_PASSWORD=$(openssl rand -hex 24)
```

```bash
gcloud sql users create hallpass_ta_owner --instance=hallpass --password="$OWNER_PASSWORD"
```

```bash
printf 'postgresql://hallpass_ta_owner:%s@localhost/hallpass_ta' "$OWNER_PASSWORD" |
  gcloud secrets create TA_OWNER_DATABASE_URL --replication-policy=automatic --data-file=-
```

```bash
printf 'postgresql://hallpass_ta:%s@localhost/hallpass_ta' "$(openssl rand -hex 24)" |
  gcloud secrets create TA_DATABASE_URL --replication-policy=automatic --data-file=-
```

`gcloud` keeps a log of its commands, with the password. Remove it:

```bash
rm -rf "$(gcloud info --format='value(logs.logs_dir)')"; unset OWNER_PASSWORD
```

The host is really `localhost`. The app finds the server with the connection name in step 7.

**6. Make the secret that signs the logins,** and let the app read what it needs. **Not** `TA_OWNER_DATABASE_URL`. Don't let it change `apphosting.yaml`, the names are already there.

```bash
openssl rand -base64 32 | tr -d '\n' | gcloud secrets create TA_NEXTAUTH_SECRET --replication-policy=automatic --data-file=-
```

```bash
npx -y firebase-tools@16.0.1 apphosting:secrets:grantaccess TA_DATABASE_URL,TA_NEXTAUTH_SECRET --backend hallpass-ta --project PROJECT
```

**7. Settings in the Firebase console**, under App Hosting, `hallpass-ta`, Settings:

- **Environment:** add `INSTANCE_CONNECTION_NAME`. This command shows the value, which looks like `project:us-east4:hallpass`:

  ```bash
  gcloud sql instances describe hallpass --format='value(connectionName)'
  ```

- **Environment:** add `NEXTAUTH_URL`, the full address of the app with `https://` and no `/` at the end. The app doesn't start without it.
- **Deployment:** turn automatic rollouts **off**. Otherwise every merge into `main` goes online at once, before its database is ready.
- Only for a demo with made-up data: add `DEMO_MODE` with the value `true`. Never do this on a site with real people.

If the school isn't on US Eastern time, change `SCHOOL_TIME_ZONE` in `apphosting.yaml`.

**8. Set up the tables, and the user of the app.** First tell this window which database to use, as its owner:

```bash
export INSTANCE_CONNECTION_NAME=$(gcloud sql instances describe hallpass --format='value(connectionName)')
```

```bash
export DATABASE_URL=$(gcloud secrets versions access latest --secret=TA_OWNER_DATABASE_URL)
```

```bash
node scripts/prisma.js migrate deploy
```

It shows the database and asks before it does anything. Check that it's the right one. Then make the user of the app, with the password from step 5:

```bash
APP_DB_USER=hallpass_ta \
  APP_DB_PASSWORD=$(gcloud secrets versions access latest --secret=TA_DATABASE_URL | sed 's/.*:\([^:@]*\)@.*/\1/') \
  node scripts/app-user.js
```

Then **one** of these:

- **Real use:** make the first admin.

  ```bash
  node scripts/create-admin.js
  ```

- **A demo, with made-up data only.** Never use this database for real people later.

  ```bash
  DEMO_MODE=true ALLOW_DEMO_SEED=true DEMO_SEED_TARGET="hallpass_ta_owner@$INSTANCE_CONNECTION_NAME/hallpass_ta" npm run seed
  ```

**9. Put it online.** First forget the database again, because the next command doesn't need it:

```bash
unset DATABASE_URL
```

```bash
npx -y firebase-tools@16.0.1 apphosting:rollouts:create hallpass-ta --git-branch main --project PROJECT
```

**10. Check it.** Log in, open every tab, make and close a pass, and log out. Then check that visitors can't fake their internet address. Do the two `export` commands
of step 8 again, and:

```bash
node scripts/check-client-ip.js https://ADDRESS-OF-THE-APP
```

The app can also have a second address, directly at Google. Look for `url`, and if there is one, check it in the same way:

```bash
gcloud run services describe hallpass-ta --region=us-east4 --format='value(status.url)'
```

**11. Get a message when something is wrong.** The app writes a line in its log when someone guesses passwords. In the Google Cloud console, open **Logging**, then **Logs
Explorer**. Search for the text below, choose **Create alert**, and let it send you an email:

```
textPayload:"wrong passwords"
```

Do the same for this one, which means that the app or its database has a problem:

```
textPayload:("failed: the database" OR "did not start" OR "No connection to Cloud SQL")
```

Admin logins are in the log as `Login alert: admin`.

## Every update after that

1. Merge into `main`. In Cloud Shell, get the new code with `git pull` and `npm ci`.
2. Do step 8 again, both commands, but without the admin or the demo data. It does nothing when there is no change to the database.
3. Do step 9 again.

Something wrong? The Firebase console can go back to an earlier rollout. That doesn't change the database back.

## Letting someone else update the database

The owner allows that person's Google account, here `person@example.com`, to connect and to read the two secrets of this app. Someone who is an **Owner** of the project
can do that already, and doesn't need this part.

```bash
gcloud projects add-iam-policy-binding PROJECT --role=roles/cloudsql.client --condition=None --member=user:person@example.com
```

```bash
gcloud secrets add-iam-policy-binding TA_OWNER_DATABASE_URL --role=roles/secretmanager.secretAccessor --member=user:person@example.com
```

```bash
gcloud secrets add-iam-policy-binding TA_DATABASE_URL --role=roles/secretmanager.secretAccessor --member=user:person@example.com
```

They can use Cloud Shell and step 8. In step 8 they type the connection name themselves, because they can't look it up:
`export INSTANCE_CONNECTION_NAME=PROJECT:us-east4:hallpass`. To take it away again, run the commands with `remove-iam-policy-binding`.

On their own Windows computer it also works. Install Google's `gcloud`, then in PowerShell, in the `TA` folder:

```powershell
gcloud auth application-default login
```

```powershell
$env:INSTANCE_CONNECTION_NAME = "PROJECT:us-east4:hallpass"
```

```powershell
$env:DATABASE_URL = gcloud secrets versions access latest --secret=TA_OWNER_DATABASE_URL --project=PROJECT
```

```powershell
node scripts/prisma.js migrate deploy
```

```powershell
$env:APP_DB_USER = "hallpass_ta"
```

```powershell
$env:APP_DB_PASSWORD = ([uri](gcloud secrets versions access latest --secret=TA_DATABASE_URL --project=PROJECT)).UserInfo.Split(":")[1]
```

```powershell
node scripts/app-user.js
```

Close the window afterwards. It forgets the passwords then.

`gcloud` keeps the login on that computer. On a shared one, use Cloud Shell, or log out at the end with `gcloud auth application-default revoke` and `gcloud auth revoke`.

## A new password or secret

When someone with access leaves, or if a secret may have been seen:

- **The logins:** put a new value in `TA_NEXTAUTH_SECRET`, then do step 9. Everybody has to log in again.

  ```bash
  openssl rand -base64 32 | tr -d '\n' | gcloud secrets versions add TA_NEXTAUTH_SECRET --data-file=-
  ```

- **The user of the app:** add a new version of `TA_DATABASE_URL` in the same way, with the text from step 5. Then do step 8 (it sets the new password) and step 9 right after
  it, because in between the app can't reach its database.
- **The owner:** `gcloud sql users set-password hallpass_ta_owner --instance=hallpass --prompt-for-password`, and a new version of `TA_OWNER_DATABASE_URL`.

## GitHub

Whoever can change `main` can change the app. In the settings of the repository, under **Rules** and **Code security**:

- Protect `main`: only pull requests, and only when the checks are green.
- Turn on Dependabot alerts and security updates, secret scanning with push protection, and private vulnerability reporting.
- Two-step login for everyone who can write to it.
- Look at the security news of Next.js (https://nextjs.org/blog) once in a while. The weekly check with `npm audit` doesn't know every problem right away.

## The size of the database

Every size allows a fixed number of connections, for all apps on it together. Some of them are for Google itself. Every app opens up to
`maxInstances` x 4, which is 8 now. During a rollout, that app opens up to twice as many, because the old and the new version run at the same time:

| Size | Connections | Good for |
| --- | --- | --- |
| `db-f1-micro` | 25 | A demo, or a first try with one app |
| `db-g1-small` | 50 | All three apps at once in a demo |
| 1 processor, 3.75 GB | 100 | Real use with a whole school |

- Google doesn't recommend the first two for real use, and promises no uptime for them. The third costs about 55 US dollars a month. To change the size, which restarts
  the database: `gcloud sql instances patch hallpass --tier=db-g1-small`, or `--cpu=1 --memory=3840MiB` for the third.
- `maxInstances` in `apphosting.yaml` is 2. To use more connections per copy, add `?connection_limit=8` to the end of the address in the secret.

## When something goes wrong

| What you see | Likely cause |
| --- | --- |
| The rollout fails, and the log says `Cloud SQL ... can't be used` | `INSTANCE_CONNECTION_NAME` is wrong, or a role of step 2 is missing |
| `DATABASE_URL must have the host localhost` | The secret has the address of another database |
| `The app did not start: NEXTAUTH_...` | The line says what is wrong with that setting |
| `permission denied for table ...` | Step 8 was only half done. Run `node scripts/app-user.js` again |
| Nobody can log in with a demo account | `DEMO_MODE` isn't `true`. Without it, those logins are switched off, because their passwords are public |
| The rollout fails, and the log says `permission` or `denied` | The account from step 2 misses a role, or step 6 is missing |
| The rollout works, but every page says the service is busy, and there is no `Cloud SQL` in the log | `INSTANCE_CONNECTION_NAME` isn't set |
| `No connection to Cloud SQL` in the log | The database is restarting, stopped or full |
| Logins go to the wrong address, or requests are refused | `NEXTAUTH_URL` isn't exactly the address in the browser |

## Good to know

- **The first visit is slow** after a quiet time, because the app sleeps. `minInstances: 1` in `apphosting.yaml` keeps it awake and costs more.
- **Backups** are made every night. Try to restore one before real use. A restore changes the databases of all apps on the server.
- **Real use:** make a separate Firebase project for the school, not only a separate database. All apps in one project run with the same rights, so a break-in at a demo could
  reach the secrets of the real site.
- **Another PostgreSQL**, for example on your own computer or at Neon: leave `INSTANCE_CONNECTION_NAME` out, and put the normal address in `DATABASE_URL`.
- **Another hosting:** set `CLIENT_IP_HEADER` to the header in which that company always writes the visitor's address itself. If there is none, leave it out.
- **Own address**, such as `passes.school.org`: add it in the console, change `NEXTAUTH_URL`, and do step 9 again.
