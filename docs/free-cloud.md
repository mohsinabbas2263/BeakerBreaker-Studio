# The free cloud server

The system on the internet with no monthly bill, so students can use it on their own
phones, at home too. It is the third way to run it; the others stay as they are:

| | School's own computer | **Free cloud** (this page) | Paid cloud |
|---|---|---|---|
| Guide | `docs/school-server.md` | `docs/free-cloud.md` | `docs/deploy.md` |
| Hosting cost | none | none | a monthly bill for the VPS |
| Students' phones, at home | no | **yes** | yes |
| Good for | the computer lab | a pilot of a few hundred students, one class at a time | several classes at once, many schools |

```
Phones, laptops ──HTTPS──► Firebase Hosting (the portal's files)
       └──────────HTTPS──► Render, free plan: one container, nginx + Laravel + admin panel
                                    └──TLS──► Supabase, free plan: Postgres
```

**State, 24 Dec 2026:** the container, database and backup were run and checked on a test
machine with Render's limits (`deploy/free/check.sh`, also in CI). It has **not yet been
started on Render and Supabase themselves**: that needs the team's own accounts.

## How many students?

What one student uses in a 40-minute lesson (sign in, one experiment, its quiz, a look at
the leaderboard and profile), measured on 24 Dec 2026, with the notification bell asking
every 30 seconds added in:

| What | One lesson | Free each month | Room for |
|---|---|---|---|
| Sent by Supabase | about 0.4 MB | 5 GB | about 13,000 lessons |
| Sent by Render (to phones and to the database) | about 0.4 MB | 5 GB | about 13,000 lessons |
| Portal files from Firebase | about 1 MB, first visit only | 10 GB | about 10,000 new phones |
| Kept in the database | about 12 KB, for good | 500 MB in all | about 40,000 lessons |

Teachers' live pages ask every 5 seconds and the daily backup reads everything, so count on
**about 9,000 student lessons a month**. For example, 300 students with 8 lessons a month
make 2,400 lessons: about a quarter of the month, and about 300 MB of database after a
ten-month year. **For a few hundred students the data is enough for one school year.** By then,
the daily backup alone can take 1 to 3 GB a month: watch both numbers.

**Speed is the real limit, not data.** Render's free server is reported to have about a
tenth of one processor. With that limit set on the test machine:

| | Measured |
|---|---|
| One student alone | pages about 0.2 s, sign-in 2.3 s |
| A class of 30, arriving over 5 minutes | moves about 0.5 s (slowest 6 s), sign-in about 7 s (slowest 14 s); all 30 finished |
| 20 students signing in within one minute | sign-in about 12 s (slowest 20 s) |
| Waking after 15 minutes without use | about 18 s, plus Render's own time (it says up to a minute) |

So: **one class at a time**. Two or more classes together were not tested and will be slow.
Sign-in is slow because `SR-01` asks for a password check that costs work; do not weaken it.

The limits come from the providers' pages, read through a search on 24 Dec 2026, and they
change often. **Check them before promising anything to a school:** <https://render.com/docs/free>,
<https://render.com/docs/outbound-bandwidth>, <https://supabase.com/pricing>.

## Before you offer this to a school

- **It is for a pilot, not a promise.** Render says its free plan is not for production.
  When a free limit runs out, the service stops until the next month. `NFR-01` (300 ms),
  `NFR-03` (99.5 percent) and `NFR-04` (1000 users) are not met: deviation 12 in `CLAUDE.md`.
- **Children's names and marks are kept on servers abroad.** The school has to agree in writing.
- **No email.** Render's free plan blocks it. The administrator gives sign-in codes, as with a
  school server (`FR-01.3`).
- **Not known until it runs there:** whether every connection is TLS 1.3 only (`SR-02`), and
  how Supabase encrypts stored data (`SR-06`; its documentation has to be cited in the report).
- **Render may ask for a payment card**; its own pages disagree. With a card on file, use above
  the limit is **billed**. With none, the service stops instead.

## 1. The database (Supabase)

1. Make an account and a project. Region: the nearest, such as Singapore or Mumbai. Choose
   the database password from letters and numbers only, and keep it safe.
2. **Project settings → Data API → switch it off.** We never use it. If it stays on, nothing
   leaks: every table also has row level security with no policy, set after each migration
   (`App\Support\PostgresLockdown`). Two locks are better than one.
3. **Connect → Session pooler**: copy the address and add `?sslmode=require` at the end. This is
   `DB_URL`. Not "Direct connection" (Render cannot reach it) and not "Transaction pooler".

## 2. The portal's address (Firebase)

Do the "Once" part of `docs/deploy.md`, section 6. The address is `https://<project-id>.web.app`.

## 3. The server (Render)

1. Merge the branch first: `render.yaml` uses `main`.
2. Make a key, on any computer with Docker, and keep it with the passwords. If it is lost,
   everyone is signed out and unused sign-in codes stop working:

   ```bash
   docker build -f deploy/backend.Dockerfile -t beaker-free .
   docker run --rm beaker-free php artisan key:generate --show
   ```

3. Render → **New → Blueprint** → this repository. It reads `render.yaml` and asks for:
   `APP_KEY`; `APP_URL` (`https://<service name>.onrender.com`); `FRONTEND_URL` (step 2, no
   slash at the end); `DB_URL` (step 1).
4. The first start makes the tables and loads the 36 experiments. Then
   `https://<service>.onrender.com/up` answers.

Updates: **Manual Deploy**. Nothing is deployed by itself.

## 4. The portal

In `web/.env.production.local`: `NEXT_PUBLIC_API_URL=https://<service>.onrender.com/api`. Then
`npm run deploy:firebase`. The Android app can be built with the same address
(`mobile/README.md`); that has not been tried with this server.

## 5. Us and the schools

Render's free plan has no command line, so run this on your own computer. `free.env` holds
`APP_ENV=production`, `APP_KEY`, `APP_URL`, `FRONTEND_URL`, `DB_CONNECTION=pgsql`, `DB_URL`,
`CACHE_STORE=file` and `MAIL_MAILER=log`, without quotes. Keep it outside the repository and delete it after.

```bash
docker run --rm -it --env-file free.env beaker-free php artisan school:onboard --team
docker run --rm -it --env-file free.env beaker-free php artisan school:onboard
```

Each prints a link, good for 60 minutes, where that administrator chooses a password. Every
school on this server is managed from one place: `https://<service>.onrender.com/admin`.

## 6. Backups (`SR-10`): not optional

Supabase's free plan makes **no** backups.

1. Make a **new, private** GitHub repository. This one is public, and a backup there could be
   downloaded by anyone. Put `deploy/free/backup.sh` at its top and
   `deploy/free/backup-workflow.yml` at `.github/workflows/backup.yml`.
2. Add the secrets `DB_URL` and `BACKUP_PASSPHRASE` (long; write it down somewhere else too).
3. **Actions → Backup → Run workflow** once. It then runs every night and keeps 31 days. The
   nightly visit should also keep Supabase from pausing the project, which it does after a
   week without use.
4. Look every week that it is green, and try a restore each term, into a new empty database:

```bash
docker run --rm -e DB_URL='<the empty database>' -e BACKUP_PASSPHRASE='<passphrase>' \
  -v "$PWD:/w" postgres:17 bash /w/deploy/free/backup.sh restore /w/<file>.pgdump.enc
```

## 7. Check it

- Sign in from a phone on mobile data, and finish one experiment.
- Five wrong passwords lock the sign-in for 15 minutes (`FR-01.4`). Then try from another
  network: that one must not be locked. If it is, everyone is being counted as one address.
- `https://<project-ref>.supabase.co/rest/v1/users` shows no student.
- **Phones on one school Wi-Fi share one address**, so one student's five wrong passwords stop
  sign-ins for the whole class for 15 minutes. Open question in `docs/security-review.md`.

## Before each lesson

Open the portal and sign in two minutes early, so the server is awake. Let students sign in
over a few minutes, not all at once.

## When it becomes too small

Watch **Render → Billing** and **Supabase → Usage** every week. When either passes 70 percent,
or two classes want to work at once, move to a paid server:

- the smallest paid plan on the same Render service, with no change to the program, or
- `docs/deploy.md` on a VPS. That one uses MySQL, and moving the data from Postgres to it is
  **not built**.

**Oracle Cloud "Always Free"** can run the whole of `docs/deploy.md` with no monthly bill, on a much
stronger machine. It reportedly needs a payment card, free machines are not always available,
and Oracle may take back one that is little used. Not tried.
