# Deploying Beaker Breakers Studio

This is the cloud set-up. For one computer inside a school with no cloud hosting, see
`docs/school-server.md`; both use the same containers. For a free pilot in the cloud, see
`docs/free-cloud.md`.

The runbook for M9 (`docs/build-order.md`) and Sprint 4 (`docs/sprint-plan.md`). The API,
admin panel, database, cache and backups run on one Linux VPS with Docker Compose; the web
portal runs on Firebase Hosting as a static export (decided by Rabail, 2 Dec 2026: the
no-cost Spark plan, no card).

```
Students' browsers ──HTTPS──► Firebase Hosting (web/out/, Next.js static export)
        │
        └──HTTPS, TLS 1.3──► VPS: Caddy ─► nginx ─► Laravel (PHP-FPM) ─► MySQL 8.4 (encrypted)
                                                      ├─ queue worker      Redis 7
                                                      └─ scheduler         backup (daily, 30 days)
```

## What has been checked, and what has not

| Check | Status |
|---|---|
| The backend tests on **MySQL 8.4** (not only SQLite) | ✅ all 305 passed, 24 Dec 2026, MySQL 8.4.13 (247 on 21 Nov, 203 on 11 Nov, 184 on 9 Nov) |
| `migrate:fresh --seed` on MySQL 8.4 | ✅ |
| Encryption at rest (`SR-06`) with the settings in `deploy/mysql/` | ✅ every tablespace encrypted; the email is not readable in the raw file (`deploy/mysql/README.md`) |
| Backup, then restore into a fresh database (`SR-10`) | ✅ counts match; the backup file holds no plain text; a wrong passphrase is refused |
| Security headers, HSTS in production (`SR-02`) | ✅ `SecurityHeadersTest` |
| Web portal production build with its security headers (`web/next.config.js`) | ✅ 11 Nov 2026, `next build` and `next start` locally: CSP without `unsafe-eval`, HSTS, frame-ancestors none; student pages (home, labs, run, safety, profile, AR simulation) and the teacher dashboard load with no CSP errors. Check again on Firebase Hosting |
| Web portal static export for Firebase Hosting (step 6) | ✅ 2 Dec 2026, `npm run build:firebase` and the Firebase Hosting emulator, against a stand-in API (not the real backend): every page built; `/experiments/<id>`, `/run` and `/quiz` served from the placeholder page and calling the API with the real id; security headers and caching headers sent; `next dev` and `next build` unchanged. Check again on the live site with the real API |
| Bulk import of 500 students within 60 s (`FR-10.2`) | ✅ 21 Nov 2026, 0.5 s on SQLite and 1.0 s on MySQL 8.4, both on the development machine (welcome emails are queued, not counted). Check again on the server |
| Report and certificate register export within 10 s (`FR-10.7`) | ✅ asserted in the tests on small data only. Measure with a real school's data |
| The Docker images build and the stack starts | ✅ 24 Dec 2026, on a test machine and on every pull request (CI). It did not work before: see `docs/security-review.md` |
| TLS 1.3 only (`SR-02`) | ✅ 24 Dec 2026, TLS 1.2 refused, on the test machine. Check again on the server (step 7) |
| 300 ms at p95 for 1000 users (`NFR-01`, `NFR-04`) | ❌ load test not run |
| First paint within 3 s (`NFR-02`), browser matrix (`NFR-09`), WCAG 2.1 AA (`NFR-08`) | ❌ not measured |

Nothing in the "not" rows may be claimed in the report until it has been run (CLAUDE.md,
"Measure before claiming").

## Before you start

- A VPS: Ubuntu 24.04, 2 vCPU, 4 GB RAM, 40 GB disk is enough for one school.
- A domain with two names: `api.<domain>` for the VPS and the web address for Firebase
  Hosting (or use Firebase's own `https://<project-id>.web.app` for the web portal).
- The secrets, which go only into `.env` files on the server: database passwords,
  `BACKUP_PASSPHRASE`, `APP_KEY`, `GEMINI_API_KEY`. The web portal holds no secret; its
  build is public (`SR-06`, `SR-07`).
  **Write `BACKUP_PASSPHRASE` down somewhere off the server.** Without it no backup can be read.

## 1. Prepare the server

```bash
sudo apt update && sudo apt upgrade -y
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER        # log out and in again
sudo ufw allow OpenSSH && sudo ufw allow 80 && sudo ufw allow 443 && sudo ufw enable
git clone https://github.com/mohsinabbas2263/BeakerBreaker-Studio.git && cd BeakerBreaker-Studio
```

Point `api.<domain>` (an A record) at the server's IP before step 4, so Caddy can get the certificate.

## 2. Settings

```bash
cp deploy/.env.example deploy/.env           # fill in every value
cp backend/.env.example backend/.env         # then change the lines below
```

In `backend/.env`:

| Setting | Production value |
|---|---|
| `APP_ENV` / `APP_DEBUG` | `production` / `false` |
| `APP_URL` | `https://api.<domain>` |
| `FRONTEND_URL` | the web portal's address on Firebase Hosting, e.g. `https://<project-id>.web.app` or `https://beakerbreakers.<domain>` (CORS and reset links) |
| `SANCTUM_STATEFUL_DOMAINS` | the web portal's host name |
| `DB_HOST` / `DB_PORT` | `mysql` / `3306`; database, user and password the same as in `deploy/.env` |
| `CACHE_STORE` / `QUEUE_CONNECTION` | `redis` / `redis` |
| `REDIS_HOST` | `redis` |
| `LOG_LEVEL` | `warning` |
| `SESSION_SECURE_COOKIE` | `true`: the admin panel's session cookie is then sent over HTTPS only |
| `MAIL_MAILER` | `smtp` with the SendGrid settings, or password resets will not arrive |
| `GEMINI_API_KEY` | the key. Leave it empty and everything still works on pre-authored guidance (`NFR-06`) |

## 3. Keyring folder (once)

The MySQL container runs as user `mysql` and must be able to write its keyring (`SR-06`):

```bash
docker compose -f deploy/docker-compose.yml run --rm --user root --entrypoint sh mysql \
  -c "chown -R mysql:mysql /var/lib/mysql-keyring"
```

## 4. Build and start

```bash
docker compose -f deploy/docker-compose.yml --env-file deploy/.env build
# First time only: print a key and paste it into backend/.env as APP_KEY=...
docker compose -f deploy/docker-compose.yml --env-file deploy/.env run --rm --no-deps app php artisan key:generate --show
docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d
docker compose -f deploy/docker-compose.yml exec app php artisan migrate --force
docker compose -f deploy/docker-compose.yml exec app php artisan db:seed --force          # first time only
docker compose -f deploy/docker-compose.yml exec app php artisan optimize
```

`db:seed` loads the safety questions and the 36 textbook experiments. The demo school with
its test accounts is left out when `APP_ENV=production`. For a server that only shows the
product: `php artisan db:seed --class=DemoSchoolSeeder --force`; never add real students to it.

Then make the team's own administrator, and onboard each school (`backend/README.md`,
"Onboarding a school"):

```bash
docker compose -f deploy/docker-compose.yml exec app php artisan school:onboard --team \
  --admin-name="..." --admin-email=...
docker compose -f deploy/docker-compose.yml exec app php artisan school:onboard "School name" \
  --district=... --board=punjab --classes=9,10 --from=YYYY-MM-DD --until=YYYY-MM-DD \
  --admin-name="..." --admin-email=...
```

Each new administrator is emailed a link to choose a password. Until SendGrid is set
up, add `--print-link` and pass the link on privately.

## 5. Check encryption at rest (`SR-06`)

```bash
docker compose -f deploy/docker-compose.yml exec mysql mysql -uroot -p -e \
  "SELECT * FROM performance_schema.keyring_component_status;
   SELECT COUNT(*) AS not_encrypted FROM information_schema.INNODB_TABLESPACES
   WHERE NAME LIKE 'beaker_breakers/%' AND ENCRYPTION='N';"
```

Expect `Component_status Active` and `not_encrypted 0`. If not, stop here: no student
data goes in until this is right.

## 6. The web portal on Firebase Hosting

The portal is built as a static export (plain HTML, CSS and JavaScript in `web/out/`) and
served by Firebase Hosting on the no-cost Spark plan. Every page already ran in the browser
against the API, so nothing is lost. Two things differ from `next start`:

- The experiment pages (`/experiments/<id>`, `/run`, `/quiz`) are built once, for the
  placeholder id `_`. `firebase.json` serves that page for every id, and the page reads the
  real id from the address (`web/lib/useExperimentId.ts`). Opening an experiment page is
  therefore a full page load.
- Next.js sends no headers in a static export. The security headers (`SR-02`, `SR-03`) are
  in `firebase.json`, which `npm run build:firebase` writes on every build from
  `web/security-headers.js`. Change that file or `web/scripts/build-firebase.mjs`, never
  `firebase.json` by hand.

**Once.** In the [Firebase console](https://console.firebase.google.com), add a project
(e.g. `beaker-breakers`) with the team's Google account; Google Analytics is not needed.
Use the same project later for push notifications (FCM, `FR-09.6`). Then, in `web/`:

```bash
npm ci
npm run build:firebase           # out/ and firebase.json; use --add needs firebase.json
npx firebase-tools login         # opens the browser: sign in with the project's Google account
npx firebase-tools use --add     # choose the project, alias "default"; writes .firebaserc (commit it)
```

**Every deploy.** Put the API address in `web/.env.production.local` (not committed):

```bash
NEXT_PUBLIC_API_URL=https://api.<domain>/api
```

```bash
npm run deploy:firebase          # build, then firebase deploy --only hosting
```

The portal is then at `https://<project-id>.web.app`. Set that address (or the custom
domain) as `FRONTEND_URL` in `backend/.env`, or the API refuses the portal (CORS) and reset
links point to the wrong place. The build stops if the address is `http://` (a page served
over HTTPS may not call it), and warns while it is still `localhost`: the portal then
deploys but no one can sign in.

- **Look before deploying:** `npx firebase-tools emulators:start --only hosting`, then
  `http://127.0.0.1:5000`.
- **Custom domain:** Firebase console → Hosting → Add custom domain, then the DNS records
  it shows.
- **Undo a deploy:** Firebase console → Hosting → release history → Roll back.
- **Spark limits:** 10 GB of storage and 10 GB of transfer a month. The whole portal is
  about 4 MB, and files under `/_next/static/` are cached by browsers for a year. If a
  month's transfer runs out, Firebase switches the site off until the next month; watch
  Hosting → Usage as schools join, and move to Blaze before that.

## 7. Check the live system

- `https://api.<domain>/up` answers 200.
- TLS 1.3 only (`SR-02`): `openssl s_client -connect api.<domain>:443 -tls1_2` must **fail**,
  and `-tls1_3` must connect. Or use the SSL Labs test.
- `curl -sI https://api.<domain>/up` shows `Strict-Transport-Security`.
- Log in on the web portal's address as each role; the admin panel is at `https://api.<domain>/admin`.
- Open an experiment, its run and its quiz from the list, and reload each: the address keeps
  the experiment's id and the page shows that experiment (step 6).
- Play one experiment to the quiz with the Gemini key removed (`NFR-06`).

## 8. Backups (`SR-10`)

The `backup` container dumps the database every day at 02:00 Pakistan time, or as soon as
the last backup is 24 hours old, into the `backups` volume, encrypted, and keeps 31 days.
It opens each backup again before it reports "backup ok", and `docker compose ps` shows it
as unhealthy when there is none from the last 26 hours. Run one now and **restore it** into a
check database; a backup that has never been restored is not known to be recoverable:

```bash
docker compose -f deploy/docker-compose.yml exec backup bash /usr/local/bin/backup.sh
docker compose -f deploy/docker-compose.yml exec backup ls -l /backups
docker compose -f deploy/docker-compose.yml cp backup:/backups ./backups-copy   # keep a copy off the server too
```

Restore it, then compare row counts with the live database. Repeat this once a month
during the pilot:

```bash
docker compose -f deploy/docker-compose.yml run --rm restore /backups/<file> beaker_restore_check
```

## 9. Updating

```bash
git pull
docker compose -f deploy/docker-compose.yml --env-file deploy/.env build --pull   # --pull: security fixes in the base images
docker compose -f deploy/docker-compose.yml --env-file deploy/.env pull --ignore-buildable
docker compose -f deploy/docker-compose.yml --env-file deploy/.env up -d
docker compose -f deploy/docker-compose.yml exec app php artisan migrate --force
docker compose -f deploy/docker-compose.yml exec app php artisan optimize
```

Take a backup (step 8) before every update that has a migration.
