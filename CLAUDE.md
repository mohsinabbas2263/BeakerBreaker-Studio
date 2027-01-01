# Beaker Breakers Studio

AI powered gamified virtual chemistry laboratory portal with augmented reality, for
secondary schools. Final Year Project, BSCS, The University of Chenab, Gujrat — and
intended for real deployment in schools afterwards, not only for the defence.

Team: Rabail Mehboob (frontend, documentation), Syed Mohsin Abbas (backend).
Supervisor: Dr. Waqas Ahmed.

---

## Status

Chapters 1 to 4 are written and signed off. Development started in October 2026.

| Part | State |
|---|---|
| `backend/` | **Running, 334 tests passing** (SQLite and MySQL 8.4, 25 Dec 2026; CI also runs them on Postgres 17). M1 foundation, licensing by board and class (Classes 9 to 12), M3 teacher features (class monitor, safety review, tasks with automatic states, broadcast) M4 readiness reports, M5 administrator side (school administrators limited to their school, `school:onboard`, welcome email, CSV import, certificate register and school report with CSV export, experiments on or off per class), and the game experiment engine with all 36 textbook experiments (Classes 9 to 12) seeded in it. |
| `Beaker Breakers Studio (2)/` | A working **UI prototype**: vanilla HTML, CSS and JavaScript, 9 student screens, all data hardcoded in `data.js`. No auth, no teacher or admin screens, no backend. It is the visual source of truth, not the application. |
| `web/` | **Student portal (M2), teacher screens (M3), readiness reports (M4) and AR mode (M6) built** in Next.js 15. AR has been checked in a desktop browser only, not yet on phones. |
| `mobile/` | **Flutter student app built.** Android: built and run on an emulator (11 Nov 2026), not yet on a phone. iOS: same code; builds unsigned on Codemagic (`codemagic.yaml`, passed 13 Nov 2026); not yet installed on an iPhone; not published. See `mobile/README.md`. |

---

## Read these before writing code

| File | What it holds |
|---|---|
| `docs/requirements.md` | All 85 requirements with their IDs. The source of truth. |
| `docs/use-cases.md` | 28 use cases with flows and preconditions. |
| `docs/architecture.md` | Tiers, components, stack, external services, performance targets. |
| `docs/data-model.md` | The entities, attributes, schema rules, state machines. |
| `docs/api.md` | The endpoints M1 actually exposes, with their status codes. |
| `docs/experiment-engine.md` | Game-style experiment steps: step kinds, config, schema, API, readiness formulas. **Agreed (PR #3) and built.** Content is in `backend/database/seeders/game/`. |
| `docs/build-order.md` | The milestones in dependency order. |
| `backend/README.md` | How to get the backend running, and what is deliberately missing. |
| `docs/deploy.md` | The production runbook (VPS with Docker Compose, web portal on Firebase Hosting as a static export), and which checks have been run. |
| `docs/school-server.md` | The other way to deploy: one computer inside the school, no cloud. Set-up, certificate, backups, limits. |
| `docs/free-cloud.md` | The free cloud: Render and Supabase, for students' phones. How many students fit, limits, set-up, backups. Not yet started on the real services. |
| `docs/security-review.md` | The review of 24 Dec 2026: what was tested, found, fixed, and what remains. |
| `docs/student-enrolment.md` | Who enters the students: **the school's administrator** (decided 24 Dec 2026), and the other options. |

Diagrams are in `FYP/` and `Documentation/UML Diagrams/`. Screen layouts are in
`FYP/Wire framing & error Handling/` as `wf_S01` to `wf_S18`, and the prototype in
`Beaker Breakers Studio (2)/` shows how nine of them actually look and move.

The Word chapters in `Documentation/` and the repository root are the submitted versions.
Treat the markdown in `docs/` as the working copy; if the two disagree, the Word chapters
win and the markdown needs fixing — except where this file records a deliberate deviation.

---

## Requirement IDs

Every requirement has a stable ID: `FR-03.7`, `NFR-06`, `SR-01`. These IDs appear in the
report, in the diagrams and in the SRS. **Never renumber them.** An earlier numbering
scheme used `IR-`, `AL-`, `BR-` and `DR-` prefixes; those are dead and must not come back.

Cite the ID wherever the code implements it:

```php
// FR-02.5: the score is computed here, on the server, and a client supplied
// score is never accepted.
```

Commit messages carry it too: `feat(safety): tier scoring on the server (FR-02.5)`.

---

## Five rules that are not negotiable

These come straight from the requirements and each one appears in several places at once.
Breaking any of them is a defect, not a design preference. All five are asserted in
`backend/tests/Feature/NonNegotiableRulesTest.php`.

1. **All scoring happens on the server.** A score computed or supplied by a client is never
   accepted, for safety tiers or knowledge quizzes (`FR-02.5`, `SR-07`). A client that could
   score itself could forge a safety certificate.

2. **Every experiment stays completable when the AI service is down.** Pre authored guidance
   is stored for every step and is used whenever Gemini does not answer in time (`NFR-06`).
   Test this by removing the API key and running the whole flow.

3. **No account exists without administrator action.** There is no registration endpoint, no
   sign up screen, no invite-yourself flow (`FR-01.6`).

4. **Points and rank are never reduced, and never reward speed** (`FR-06.2`, `FR-06.4`).
   Experience points are awarded once per experiment, on the first pass at 80 percent or
   above (`FR-04.3`).

5. **Certificates and audit entries are insert only.** No update path, no delete path, no
   `updated_at` column (`FR-02.8`, `FR-10.8`). Audit entries are kept 7 years.
   `App\Models\Concerns\InsertOnly` raises rather than writing, so a slip fails a test
   instead of losing history.

Two gates are equally absolute: no experiment opens before Safety Tier 1 is passed
(`FR-02.3`), and a teacher can act only on students of a class they are formally assigned to,
enforced on the server (`FR-09.1`, `SR-04`).

---

## Stack, and why

Laravel 12 on PHP 8.3 for the API and the Filament administrator panel. MySQL 8 for data,
Redis 7 for cache, queues and the leaderboard. Next.js 15 with React 18 for the web portal,
delivered as a PWA. AWS S3 behind Cloudflare for assets.

External services: Gemini (guidance and readiness classification), ElevenLabs (avatar
voice), Pusher (live class), Firebase Cloud Messaging (push), SendGrid (email).

**Flutter is built now, not Phase 2** (decided by Rabail, 9 Nov 2026: everything in the
proposal is delivered, nothing moves to a later phase). Chapter 4 names Flutter 3 with ARCore
and ARKit, and that is what `mobile/` is. The web portal (a PWA, AR through WebXR) stays the
main way into schools. **Schools get the Android app; the iOS app is built and tested on our
own iPhones but not published** (11 Nov 2026: no paid Apple Developer account). Say exactly
that in the report.

```
backend/                      Laravel 12 API and Filament admin panel
Beaker Breakers Studio (2)/   the UI prototype (vanilla HTML/CSS/JS)
web/                          Next.js 15 portal (M2)
mobile/                       Flutter student app (Android; iOS for testing)
docs/                         the specification, in markdown
FYP/                          diagrams and wireframes
Documentation/                the submitted Word chapters
```

### Design tokens from the prototype

The prototype's look is settled, so the web portal inherits it rather than inventing a
second one. From `Beaker Breakers Studio (2)/styles.css`:

- Fonts: **Fredoka** for headings and brand, **Nunito** 400 to 900 for everything else
- `--blue #4FC3F7` / `--blue-d #29B6F6`, `--green #4CAF82` / `--green-d #2E7D57`,
  `--orange #FF8A50` / `--orange-d #FF6D00`, `--purple #9575CD`, `--yellow #FFD54F`
- Pastel surfaces: `--sky #E8F4FD`, `--mint #C8F7E4`, `--lemon #FFF9C4`, `--coral #FFD6C8`
- Text `#2D3748`, subtext `#718096`; cards 18px radius with
  `0 8px 32px rgba(0,0,0,.10)`; `cubic-bezier(.68,-0.55,.27,1.55)` for the bouncy
  transitions; 260px sidebar on desktop, topbar and bottom nav on mobile
- Beaky the mascot, the toast, the confetti burst and the floating XP are part of the
  product, not decoration someone added. Carry them across.

---

## Deliberate deviations from Chapter 4

Record any further ones here, with the reason. These three are already decided:

1. **Primary keys are `id`, not `<entity>_id`.** The data dictionary lists `user_id PK`
   and so on. Laravel and Filament both assume `id`, and fighting that convention costs
   more than it buys. Foreign keys keep the documented names: `school_id`, `class_id`,
   `prerequisite_experiment_id`.
2. **A twentieth table, `quiz_attempts`.** `FR-04.4` requires every quiz attempt to be
   recorded with its score, answers and time, and the nineteen entities in the data
   dictionary have nowhere to put it. Chapter 4's data dictionary needs this row added.
3. **Flutter is built alongside the web portal; iOS is not published**, as above.
4. **Laravel 12, not Laravel 11.** Laravel 11 no longer receives security fixes and
   Composer refuses to install it. Chapter 4 (Table 17) still says Laravel 11 (PHP 8.2)
   and needs updating to Laravel 12 (PHP 8.3; `openspout`, which the CSV import and export use, needs 8.3).
5. **Classes 9 to 12, sold to schools and colleges, licensed by class and board**
   (decided by Rabail, 8 Nov 2026). `FR-03.1` and the report's scope say Class 9 and 10
   in secondary schools; the product now covers Classes 9 to 12 of the Punjab and Federal
   boards. A team administrator (below, 9) sets each school's board and licensed classes. A student sees
   their class's board-exam pair (9 and 10, or 11 and 12) within the licence, and only
   their board's experiments or those in both books. Enforced in
   `ExperimentAccessService`; a student with no class sees none. The report and
   `FR-03.1` need updating, and the supervisor should be told.
   Since 24 Dec 2026 (Rabail) the licence also ends: after `licence_end` students and teachers
   are stopped (`EnsureLicence`), administrators are not, and nothing is deleted. The school's
   administrators are reminded from 30 days before, and of their number of students from 90
   percent of `student_cap` (`School::licenceReminders`). Since 25 Dec 2026
   (Rabail) no active student is added past `student_cap`, by any way in (`User::booted`);
   those already there go on, also when the cap is made smaller. A cap of 0 means no limit.
6. **A twenty-first table, `step_actions`, and three columns on `experiment_steps`**
   (`kind`, `config`, `messages`), from the game experiment engine agreed in PR #3.
   Every move inside a step is recorded, insert only, because the readiness report
   (`FR-08.1`) is computed from it. `readiness_reports` also gains `formula_version`.
   Chapter 4's data dictionary needs these rows.
7. **A twenty-second table, `daily_missions`** (`FR-07.3`): which three missions a
   student was given on a day (Pakistan time) and when each was completed. The data
   dictionary has nowhere to keep it. Chapter 4's data dictionary needs this row.
8. **Next.js 15.5, not Next.js 14** (9 Nov 2026). Every 14.2 release, the last one
   included, has open advisories, two of them critical (remote code execution in
   image optimisation, fixed only from 15.5.28). React stays 18, which Next 15
   accepts. Chapter 4 (Table 17) says Next.js 14.x and needs updating.
9. **School administrators and team administrators, still one role** (21 Nov 2026).
   UC-01 says accounts are made by "a school administrator", and every user row has
   a `school_id`. An administrator with a school works on that school alone (`SR-04`,
   `App\Filament\AdminScope`): its people, classes, certificates, audit entries and
   report. An administrator with no school is the project team: it onboards schools
   (`php artisan school:onboard`), sets board and licence, and keeps the experiment
   library, which every school shares. No new role, no new column. A school that
   still has accounts cannot be deleted, because its administrators would lose their
   school and become team administrators. Chapter 4 should say this in the actor
   description, and the supervisor should be told with deviation 5.
10. **A twenty-third table, `class_disabled_experiments`** (`FR-10.4`): which
    experiments an administrator has turned off for a class, by whom and when. A row
    means off; no row means on, so a new experiment reaches every licensed class
    without anyone acting. The data dictionary has nowhere to keep this. Chapter 4's
    data dictionary needs this row.
11. **A school may run its own server** (asked for by Rabail, 24 Dec 2026, to start without
    hosting costs): one computer on the school's network, `docs/school-server.md`. The cloud
    set-up stays. `NFR-03` (cloud infrastructure, 99.5 percent a month) is **not met** by a
    school that chooses this. With no email there, `FR-01.3` is served by a sign-in code from
    the administrator (`POST /sign-in-code`), beside the emailed link. The requirement is
    unchanged; Chapter 4 needs a second deployment diagram, and the supervisor must be told.
12. **A free cloud server on Postgres, not MySQL** (asked for by Rabail, 24 Dec 2026): the
    API on Render and the database on Supabase, both on free plans, so students can use
    their phones, `docs/free-cloud.md`. For a pilot, one class at a time. Chapter 4 names
    MySQL 8 and Redis 7; this option uses Postgres 17 and no Redis. `NFR-01`, `NFR-03` and
    `NFR-04` are **not met** there. The paid cloud set-up stays on MySQL and Redis. Never write
    SQL that only one of the two databases understands; CI runs the tests on Postgres too.
13. **`FR-01.4` locks one account, not the whole address** (decided by Rabail, 25 Dec 2026).
    The requirement refuses an address after 5 failed sign-ins in 15 minutes, and a whole
    school often has one address, so one student could lock everybody out. Now 5 failures
    lock that account from that address; 20 lock an account from everywhere, and 100 lock an
    address for all accounts (`App\Support\LoginThrottle`). `FR-01.4` and UC-01's alternate
    flow need this wording in the report, and the supervisor must be told.
14. **A twenty-fourth table, `server_clock`** (decided by Rabail, 25 Dec 2026): one row with
    the latest time a school's own server has seen, so turning its clock back does not bring an
    ended licence back (`App\Services\ClockGuard`). On only with `CLOCK_GUARD`, which
    `deploy/docker-compose.school.yml` sets; off in the cloud. The owner of the computer can
    still get round it, so the contract covers it too. Chapter 4's data dictionary needs this row.
15. **Terms and Privacy Policy, agreed to at the first sign-in** (asked for by Rabail, 1 Jan 2027).
    Two columns on `users`, `terms_version` and `terms_accepted_at`. The request was a tick box
    on a sign-up page; `FR-01.6` allows none, so the portal asks before anything else opens.
    The page is `web/app/terms`: what it says about data must stay true of the code, and an
    important change needs a new `User::TERMS_VERSION`, which asks everybody again. The phone
    app asks the same way (`mobile/lib/screens/first_sign_in.dart`); the administrator panel does not ask. Chapter 4's data dictionary needs the columns.

Not a deviation, but the report must match: UC-01 says a user signs in with "school
identifier and password". The data dictionary has only `email`, and the code signs in
by email. Either write that the school identifier is the email address, or change the
line.

---

## Working agreements

- **Follow `docs/build-order.md`** and finish a milestone before opening the next. Each one
  is defined to be shippable and testable on its own.
- **Write the test with the code** where the requirement demands coverage. `NFR-10` requires
  100 percent coverage on authentication, score computation, reward award and safety
  certification logic, and 70 percent overall.
- **Never put a secret in the repository.** All keys go in `.env`, and only `.env.example` is
  committed. No provider credential may reach a client device (`SR-06`, `SR-07`).
- **Build each screen against its wireframe and the prototype** rather than inventing a
  layout.
- **Ask before changing a requirement.** If something in `docs/` looks wrong or impossible,
  say so and stop; do not quietly implement a different behaviour. The requirements are
  signed off and the report depends on them.
- **Measure before claiming.** No statement about performance, accuracy or test results
  belongs in any document until it has been run. The seeded demo data is not evidence.

---

## Survey findings worth remembering

Requirements were elicited partly from a structured survey (13 responses, September 2026).
Two findings ran against the team's own assumptions and were kept anyway:

- **Augmented reality ranked fifth** among the features respondents wanted. That is why AR
  extends the experiment rather than being its primary mode, and why `FR-05.1` provides it
  for no fewer than four experiments rather than all of them.
  Since 31 Dec 2026 (Rabail) every experiment offers it, because the lab's 3D benches serve
  both. It stays an extra: the standard runner still finishes every experiment.
- **Gamification ranked last.** That is why rewards are tuned to thorough and safe practice
  rather than speed, and why the leaderboard shows only name, avatar, rank and points.

Sample size is small and self selected. Do not quote proportions from it as general facts.
