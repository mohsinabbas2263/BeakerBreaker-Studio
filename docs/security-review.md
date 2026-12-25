# Security review, 24 December 2026

Reviewed: the API, the admin panel, the web portal, the deployment files, all packages and
the git history. Every fix has a test, or is checked by `deploy/school/check.sh`.

**This is not an outside penetration test**, and no review proves a system has no holes.

## Result

| | Before | After |
|---|---|---|
| Attacks run against the live system | 12 of 13 worked | 0 of 13 worked |
| Published flaws in PHP packages | 96, in 23 packages | 1, not reachable (below) |
| Published flaws in the portal's packages | 3 | 0 |
| Backend tests | 278 passed | 306 passed |

## "Row level security"

MySQL has no built-in row level security (PostgreSQL does). Here the application does that
work: each query is limited to the person asking.

- a student's own records, by the signed-in user (`SR-08`);
- a teacher's assigned classes only (`FR-09.1`, `SR-04`);
- a school administrator's own school only (`App\Filament\AdminScope`).

`RouteAuthorizationTest` walks **every** API route without a token and with the wrong role,
so a new route that forgets its check fails the tests. Other people's sessions, notifications,
reports, classes and tasks were tried and refused.

One gap was found: a teacher moved to another school kept the old school's classes.

## What was found and fixed

**Serious**

| Found | Fix |
|---|---|
| Password guessing had no real limit: signing in to one's own account reset the counter (20 of 20 guesses got through) | Limits that only the account's own sign-in clears. Since 25 Dec 2026, in 15 minutes: 5 for one account from one address (`FR-01.4`), 20 for one account from anywhere, 100 for one address |
| Requests sent at the same moment gave an experiment's points 3 times (`FR-04.3`), several certificates for one student (`FR-02.8`), and lost safety points | Row locks, single-use attempts, a check again inside the lock |
| Packages with published flaws, among them an admin panel authorisation bypass | Updated |
| `backend/.env`, with every secret, was copied into the Docker image | `.dockerignore` |
| **A failed backup was reported as "backup ok"**, leaving a 48-byte file (`SR-10`) | The failure is seen, and each backup is opened again before it counts |
| A teacher or student moved to another school kept the old classes | Removed on the move |

**Medium and small**

| Found | Fix |
|---|---|
| An unknown email took longer to refuse than a known one, which showed who has an account | Same work in both cases |
| One game move could store 900 KB of junk | Only the fields that step uses are stored |
| Turning an experiment off did not stop a session already open (`FR-10.4`) | Checked at every move |
| Issuing a certificate left no audit entry (`FR-10.8`) | Recorded |
| The production seed made demo accounts with known passwords | Never in production |
| Odd numbers, long tokens and missing headers gave error 500 | Refused with 422 or 401 (`SR-03`) |
| The panel sent administrators' names to an outside avatar site and loaded fonts from other servers; the portal used Google Fonts | All served from our own server |
| Password reset emails waited in the queue with a readable token | Encrypted |
| Old proxy and web server images, 184 high or critical flaws between them | Current versions, 30 left |

**The deployment did not work at all.** `docs/deploy.md` said the Docker set-up had never
been started. Starting it showed that MySQL never came up (it could not read its own
encryption key file), the admin panel's script answered 404, and the restore script was not
allowed to make its database. All fixed, for the cloud and the school server.

## What was tested, and with what

| Test | Result |
|---|---|
| **SQL injection**: sqlmap on 17 inputs, with the rate limits off so they could not hide anything | None injectable. A deliberately weak route added as a control **was** found |
| **OWASP ZAP** active scan of the API, passive scan of the portal | One "SQL injection" alert, checked by hand: false, the application never reads that input. Its header advice was applied |
| **Own attack script**: guessing, forged addresses, races, bad input, timing | 0 of 13 work now |
| **Semgrep** (PHP, TypeScript, Docker, nginx, shell) | No real issue |
| **composer audit, npm audit, Trivy** (PHP, web and Flutter packages, images) | As above |
| **Gitleaks**, all 67 commits | No secrets |
| TLS, headers, encryption at rest, open ports | TLS 1.3 only; nothing but 80 and 443 is open |
| Whole test suite on SQLite and on MySQL 8.4 | SQLite 306 passed; MySQL 305 passed, before the last small fix |

Not tested: the Android app beyond its packages, denial of service, the live
Firebase and VPS servers, Gemini and the other outside services, and Nuclei (its rule files could not
be loaded here).

## What remains

**For you to decide**

1. **Shared internet address.** Decided and built, 25 Dec 2026: five wrong passwords lock only
   that account, not the whole school (`CLAUDE.md`, deviation 13). What is left: someone on the
   school's network can still lock one classmate out for 15 minutes on purpose, or everyone
   with 100 wrong tries. Without that last limit, one easy password could be tried on every
   student.
2. **Use outside the licence.** Decided and built, 24 and 25 Dec 2026: after
   `licence_end` students and teachers are stopped, and the school is reminded of the date and
   of its number of students beforehand. At `student_cap` no more
   students can be added, imported, restored or made active; those already there go on. On a school's own
   computer, turning the clock back is noticed too (25 Dec 2026, `App\Services\ClockGuard`),
   though its owner can still change the program or the database.
3. **Administrators have only a password**, no second step. They can see every student of
   their school.
4. **Students' questions go to Google** when a Gemini key is set. Schools and parents should
   be told.

**Known and accepted for now**

- `openspout` has one published flaw, in reading Excel files. The import reads only CSV with
  its own code, and the panel's version cannot use the fixed release yet.
- 30 high-rated flaws in the current proxy and web images, and others in the MySQL and Redis
  images, wait for new releases from their makers. Rebuild with `--pull` every month or term.
- The portal keeps the sign-in token in the browser's storage and allows inline scripts,
  which Next.js needs. No way to inject a script was found.
- People have no page to change a password while signed in; they use the reset link or a code.
- The school server's own risks are in `docs/school-server.md`.

## Do it again

`composer audit` in `backend/` and `npm audit` in `web/` every month. The tests, and a school
server started from nothing, run on every pull request.
