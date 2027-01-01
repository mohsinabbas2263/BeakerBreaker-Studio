# API contract, milestone M1

Base URL `http://localhost:8000/api`. Every response is JSON.

Authentication is a bearer token from `POST /login`:

```
Authorization: Bearer 3|pQ7f...
```

A token is valid for 24 hours (`FR-01.2`), and a fresh login invalidates the
tokens that came before it (`SR-05`). A request to any route below `/login`
without a valid token answers `401` (`SR-03`); one from the wrong role answers
`403` (`SR-04`).

---

## Accounts

### `POST /login`
```json
{ "email": "rabail@beakerbreakers.test", "password": "password", "device_name": "web" }
```
Answers the token, its expiry, the user, and `home`, which is the route the
client should go to for that role (`FR-01.1`). The client follows `home` rather
than deciding from the role string itself.

Inside fifteen minutes, five failures on one account from one address, 20 on one account from
anywhere, or 100 from one address on any accounts answers `429` with
`retry_after` in seconds (`FR-01.4`). Wrong email and wrong password give the
same `422` message, so the endpoint cannot be used to discover which addresses
exist.

After the last day of the school's licence (Pakistan time), a student or teacher with the right
password gets `403` with code `licence_ended` and a message to show. Those already signed in
get `401` with the same code from every route. On a school's own computer whose clock was turned
back, the same two answers come with code `clock_wrong`. Administrators are not stopped.

**There is no `POST /register`.** An account exists because an administrator
made one, and for no other reason (`FR-01.6`).

### `GET /me`
The current user, with points, rank, streak and the highest safety tier passed.

`terms_accepted` is `false` until the user agrees to the current Terms and Privacy Policy;
the portal then asks before anything else opens.

### `POST /terms/accept`
Any role. `{ "accepted": true }`; an unticked or missing box is a `422`. Keeps the version
(`User::TERMS_VERSION`) and the time, and writes one audit entry. A new version asks everybody
again. The page is `/terms` on the portal. Other routes are not refused meanwhile, because a
phone app from before 1 Jan 2027 does not ask.

### `POST /logout`
Deletes the token used to make the call.

### `POST /forgot-password`, `POST /reset-password`
Single-use token, expires 60 minutes after issue (`FR-01.3`). The reset answers
the same message whether or not the address is known. A successful reset deletes
every token of that user (`SR-05`).

### `POST /sign-in-code`
For a school without email. `email`, `code`, `password`, `password_confirmation`. The code
comes from an administrator (Users → Sign-in code), works once and for 14 days, and sets the
password of an account that already exists (`FR-01.6`). `422` for a wrong pair or an old
code, `429` after five failures (`FR-01.4`). It ends older sessions (`SR-05`).

---

## Safety certification — student

### `GET /safety/tiers`
The four tiers (`FR-02.1`), each with `available`, `passed` and `best_score`,
plus the certificate if one has been issued. Tier 1 is always available; a later
tier opens only when the one before it is passed at 80 or above (`FR-02.2`).

### `POST /safety/tiers/{tier}/start`
Draws a fresh random set of 10 questions from that tier's bank (`FR-02.4`).
Each question carries `id`, `prompt` and `options`, the options in a shuffled
order. **The answer key is not in the response**, and `403 tier_locked` comes back
for a tier that is not open. The response also carries `_safety_session`, which
identifies this drawn set and its shuffle; the submit must send it back.

### `POST /safety/tiers/{tier}/submit`
```json
{ "answers": { "17": 0, "23": 2, "41": 1 }, "_safety_session": "9b1d…" }
```
Question id to the position of the chosen option, as it was shown. The score is
computed on the server from the stored key (`FR-02.5`), **over every question
drawn for that attempt**: an unanswered question counts as wrong, and an answer
to a question that was not drawn is ignored. A `score` or `passed` field in the
request body is ignored; `NonNegotiableRulesTest` asserts exactly that, and
`ScoringIntegrityTest` covers partial and replayed submissions.

`_safety_session` is required and works once, for the student and tier it was
drawn for. A missing one answers `422` with a validation error; an expired,
reused or foreign one answers `422 attempt_expired`, and the client starts the
tier again.

Answers with:

| Field | Meaning |
|---|---|
| `score` | 0 to 100, computed here |
| `passed` | `score >= 80` |
| `points_awarded` | 100 on a first pass of that tier, 0 otherwise (`FR-06.1`) |
| `next_tier_available` | whether the next tier just opened |
| `certificate` | present the moment all four tiers are passed (`FR-02.7`) |
| `may_reattempt` | a failed tier may be retaken without limit (`FR-02.6`) |
| `wrong_question_ids` | on a failed attempt, the ids of the questions answered wrongly or not at all; `[]` on a pass. Never the right option or the explanation, because the next attempt draws from the same bank (`FR-02.4`) |

### `GET /safety/certificate`
The student's own certificate, or `404`. Once issued it is never edited or
revoked (`FR-02.8`).

---

## Experiments — student

### `GET /experiments`
Optional `topic`, `difficulty` (`easy|medium|hard`) and `ar_only` (`FR-03.2`).
Each entry carries `locked`, `lock_reason` and `lock_code`, because a locked
experiment has to say why (`FR-03.3`). The codes are
`safety_tier_1_required`, `safety_tier_required`, `prerequisite_incomplete`
and `unpublished`.

**Turned off for the class** (`FR-10.4`). An experiment the school administrator has
turned off for the student's class is left out of the list at once. Opened by
address, `GET /experiments/{id}` answers with `access.code` `disabled_for_class`
and its reason, and `start` refuses it with `403`. A teacher cannot set it as a task
(`422`).

**Licensing.** The list holds only experiments the student is licensed for: their
class's board-exam pair (Class 9 and 10, or 11 and 12), limited to the classes their
school is licensed for, and only of the school's board or marked for both boards. A
student with no class, or no school, gets an empty list. On any single-experiment
route, an experiment outside that licence answers `404` from `GET /experiments/{id}`,
and `403` with code `not_licensed` (or `no_class`) from `start`.

### `GET /experiments/{id}`
The experiment with its chemical equation and explanatory note (`FR-03.6`), its
steps in declared order (`FR-03.4`), and `resume` when an attempt was left
unfinished (`FR-03.5`). `features.voice` says whether the avatar can speak (an
ElevenLabs key and voice are set); the page shows the speaker button only then.

### `POST /experiments/{id}/start`
```json
{ "presentation_mode": "standard" }
```
`standard` or `ar`. An unfinished session is returned rather than a second one
being opened. `403` with the lock reason when the gates are not met;
`422 ar_unavailable` for AR on an experiment that has none (`FR-05.1`).

### `POST /sessions/{id}/steps`
```json
{ "step_id": 12 }
```
Records the completion at the time it happens (`FR-03.5`). A step out of
sequence answers `422 out_of_order` (`FR-03.4`). The response carries
`steps_completed`, `step_count` and `quiz_unlocked`.

### `POST /steps/{id}/guidance`
```json
{ "question": "Why does it foam?" }
```
Omit `question` for the step opener; an AI opener is cached for a day, a
pre-authored one never is. The response is always
`{ "text": "...", "source": "ai" | "preauthored" }`. `source` says where the text
came from; `preauthored` means the AI service was unavailable and the stored line
was used instead (`NFR-06`), and then `reason` says why: `no_key` (no
`GEMINI_API_KEY`), `empty_response` (the service refused or sent nothing) or
`exception` (timeout or network). Every fall back is logged with its reason. The
client labels a pre-authored answer as "AI offline", because it is the step's lab
notes and not an answer to the question. **There is no error state here**: the
client never has to handle an absent answer.

### `POST /steps/{id}/voice`
```json
{ "text": "Never eat in the lab." }
```
The avatar speaks one of the step's **own** lines: its instruction, its
pre-authored guidance or one of its avatar messages. Any other text answers
`422 not_a_step_line`, so the paid voice service cannot read out arbitrary text.
Answers `{ "url": "..." }`, the address of an MP3 made once per line and kept on
the assets disk; every later student gets the stored file. Same gates as the step
(`403` before Safety Tier 1 or outside the licence). `503 voice_unavailable` when
ElevenLabs is not set up or does not answer; the line is on screen either way.
Shares the `guidance` rate limit (30 a minute).

### `GET /voice/{hash}.mp3`
The stored audio when `ASSETS_DISK=local`. No token, because an `<audio>` element
cannot send one; the file is a spoken copy of a step's text, named by a hash, and
is only ever made through the signed-in call above. With `ASSETS_DISK=s3` the
`url` points at the bucket or the Cloudflare CDN (`AWS_URL`) instead.

---

## Quizzes — student

### `GET /experiments/{id}/quiz`
Six questions from the experiment's bank of ten, in a fresh random order
(`FR-04.5`), without the answer key. A retry brings the questions this student has
seen least often first, so it is never the same six as the attempt before. An
experiment with six questions or fewer shows them all.
`403 steps_incomplete` until every step of the experiment is done (`FR-04.1`).

### `POST /experiments/{id}/quiz`
```json
{ "answers": { "5": 0, "6": 1 }, "session_id": 31, "_quiz_session": "4c2e…" }
```
`_quiz_session` comes from `GET /experiments/{id}/quiz` and follows the same
rules as `_safety_session`: required, single use, `422 attempt_expired` otherwise.
Marked on the server over every question of the quiz; an unanswered one counts as
wrong. `feedback` carries one entry per question with `correct`,
and, only where the answer was wrong, `explanation` and `correct_option`
(`FR-04.2`). `points_awarded` holds the experiment's points on the first pass at
80 or above, and 0 on every pass after that (`FR-04.3`). Every attempt is
recorded with its score, answers and time (`FR-04.4`).

---

## Leaderboard and profile — student

### `GET /leaderboard`
The student's own class. Each row carries `position`, `display_name`,
`avatar_key`, `rank_level`, `rank_name`, `total_points` and `is_me`, and nothing
else: no email, no scores, no safety history (`FR-07.1`, `SR-08`).

### `GET /profile`
Points, rank, streak, experiments completed, highest safety tier, certificate,
`class` (the class title, or `null`) and `badges`. Each badge is
`{code, name, icon}`; the server names it (`safety_tier_1` is "Safety Tier 1",
`experiment_{slug}` is the experiment's title, `streak_7_days` is "7-Day Streak")
so every client shows the same words (`FR-06.3`).

### `PATCH /profile`
`display_name` and `avatar_key` only. `avatar_key` must be one of
`avatar-girl1`, `avatar-girl2`, `avatar-boy1`, `avatar-boy2` (`User::AVATARS`), and is
`null` until the student chooses one, which the portal asks for at the first sign-in;
anything else is a 422.

`display_name` is the name classmates see on the leaderboard (`FR-07.1`). Spaces
are tidied first; then it must be 2 to 40 characters of letters in any script
(Urdu included), spaces, `.`, `'` or `-`, starting with a letter. Digits,
symbols and links are a 422 with "Use letters only, with spaces between words."
A real change writes a `profile.name_changed` audit entry with the old and new
name (`FR-10.8`). The response returns the stored `display_name` and `avatar_key`. Points, rank, class and role are not
writable from the client (`FR-06.4`, `SR-04`).

---

## Error shape

```json
{ "message": "Pass Safety Tier 1, Basic Lab Rules, before opening an experiment.",
  "code": "safety_tier_1_required" }
```

`422` from validation follows Laravel's standard shape, with `errors` keyed by
field. `code` is present wherever the client has to branch on the reason rather
than show the message.

| Status | When |
|---|---|
| 401 | no token, or an expired one (`SR-03`) |
| 403 | wrong role (`SR-04`), or a gate not met (`FR-02.3`, `FR-03.3`, `FR-04.1`) |
| 422 | validation, or an action out of sequence |
| 429 | login lockout (`FR-01.4`, the same counter as the admin panel sign-in); also any request over its limit (SR-03): 300 a minute per signed-in user, 30 a minute for guidance and for readiness reports (both can call Gemini, shared), 10 a minute per address for forgot and reset password |

---

## Game steps (the experiment engine)

docs/experiment-engine.md has the full design. `GET /experiments/{id}` gives each
step its `kind`, a public `config` with the answers removed (`FR-02.5`) and its
`intro` line; `resume.step_state` carries the progress inside the current step
(`NFR-05`).

### `POST /sessions/{session}/steps/{step}/actions`
Body `{action, hinted}`; `action` depends on the kind (`{item}`, `{item, zone}`,
`{value}`, `{stop_at}`, `{level, seconds}`, `{option}`, `{}`). The server judges
the move with `StepJudge`, records it in `step_actions` (insert only), and
answers with `outcome` (`correct`, `partial`, `mistake`, `revealed`), `category`,
`mistake_code`, the avatar's `message` and `mood`, `step_complete`, `mistakes`,
`progress`, `reveal` (the answer, only after 3 mistakes on the step),
`steps_completed`, `step_count` and `quiz_unlocked`. A step out of order is 422
`out_of_order`; a badly formed action is 422 before anything is judged.

`POST /sessions/{id}/steps` still completes `confirm` steps and refuses game
steps with 422 `use_actions`.

---

## Teacher (M3)

Every route below needs the `teacher` role (`SR-04`) and checks the class against
`class_teachers` on the server (`FR-09.1`). A class the teacher is not assigned to
answers **403** `{"code": "not_assigned"}`, and the refusal is written to the
audit log as `teacher.refused` (UC-06 alternate flow).

### `GET /teacher/dashboard`
wf_S10. `stats` (`students`, `avg_xp`, `certified`, `ready_for_lab`) across every
assigned class, the `classes`, and up to ten students in `attention`, each with
`reasons`: not started yet, inactive for 7 days or more, not safety certified,
or a last quiz under 80.

### `GET /teacher/classes`
The assigned classes, each with `student_count`, `avg_xp` and `certified_count`.

### `GET /teacher/classes/{class}/students`
wf_S11, `FR-09.2`. Per student: `total_points`, `rank_level`, `rank_name`,
`experiments_completed`, `safety_tier_passed`, `has_certificate`, the latest
`readiness` classification or `null`, `last_quiz_score` and `last_active_on`.
`FR-09.3` asks for updates within 5 seconds; the web app polls every 5 seconds
until the live channel (Pusher) is added.

### `GET /teacher/classes/{class}/safety`
wf_S14, UC-26, `FR-02.9`. Per student the best score and pass for each tier
(`tier1_passed`, `tier1_score` … `tier4_*`), and the `certificate` reference and
`certificate_issued_on`. `summary` is `{certified, total}`.

### `GET /teacher/classes/{class}/experiments`
The experiments a task may use for this class: published, in the class's
board-exam pair as far as the school is licensed, and in its board or `both`.

### `POST /teacher/tasks`
`FR-09.4`. Body `{class_id, experiment_id, due_at, target, student_ids?, instructions?}`.
`target` is `class` or `students`; with `students`, `student_ids` must all belong
to the class or the whole request is refused with 403 and nothing is created.
`due_at` must be in the future (422). `instructions` lose any markup, 500 at most.
Creates one assignment per student in state `assigned` and one `task`
notification each (`FR-09.6`; the bell polls every 30 seconds). The due time in
the notification is written in `DISPLAY_TIMEZONE` (default `Asia/Karachi`).
Answers **201** with the task.

### `GET /teacher/tasks` and `GET /teacher/tasks/{task}`
The teacher's own tasks with a count per state; one task with each student's
`state` and `state_changed_at` (UC-06.1).

**States move by themselves (`FR-09.5`).** Starting the task's experiment moves
`assigned` or `overdue` to `in_progress`; finishing every step of it moves the
task to `completed`; `assignments:mark-overdue` (every 15 minutes) moves
`assigned` and `in_progress` to `overdue` once the due date has passed.

### `POST /teacher/broadcast` and `GET /teacher/notifications`
`FR-09.7`. Type is `task`, `reminder`, `safety_alert` or `announcement`. Markup is
removed **before** the 500 character limit is checked, so the limit applies to
the text students read. Each broadcast is recorded in the audit log as
`broadcast.sent`, and `GET /teacher/notifications` reads the teacher's sent
history back from there.

Every notification row (a broadcast, or a task assigned through
`POST /teacher/tasks`) is also pushed to the student's phone through FCM HTTP v1
(`FR-09.6`) once `FCM_PROJECT_ID` and `FCM_CREDENTIALS` are set. The phone
registers its token with `POST /push/register`
(`{ "device_token": "...", "platform": "android" }`). A token FCM reports as
unregistered is removed; the notification stays in the inbox.

### `POST /teacher/live/auth`
`FR-09.3` with `FR-09.1`. Pusher's client calls this before the class monitor may
listen to `private-class.{id}`:
```json
{ "socket_id": "123.456", "channel_name": "private-class.7" }
```
Answers `{ "auth": "key:signature" }` only for a teacher assigned to that class;
any other teacher gets `403 not_assigned` and an audit entry, like every teacher
route. `503 live_unavailable` when Pusher is not set up, and the page keeps
refreshing every 5 seconds. The server sends `student.updated` with
`{ "student_id": n }` to the class's channel whenever a value on the monitor
changes (points, rank, streak, last activity, safety tiers, certificate,
experiments, quiz score, readiness); the page then fetches the row through the
checked API, so no student data passes through Pusher.

---

## Readiness reports (M4)

`FR-08.1` to `FR-08.6`. The six dimensions are computed in `ReadinessService`
from the student's own history; only the classification is asked of Gemini, with
a 4 second timeout. When Gemini has no key, times out, or answers with anything
but a valid classification, the rule decides and `ai_generated` is `false`
(`NFR-06`). Whatever Gemini says, a student under 90 on safety compliance is
never `ready`.

A report: `{id, generated_at, ai_generated, classification, narrative,
dimensions{six values 0 to 100}, formula_version, estimated[], student{id, display_name, avatar_key}}`.
`classification` is `ready` (Ready for Real Lab), `developing` (Approaching
Readiness) or `not_ready` (Not Ready), the names `FR-08.3` gives.

**Two sets of formulas.** Each report stores `formula_version` and lists in
`estimated` the dimensions it could only estimate.

`engine-1` applies once the student has played any game step; it reads
`step_actions` (docs/experiment-engine.md). A step counts once per session.

| Dimension | `engine-1`, 0 to 100 |
|---|---|
| Procedural accuracy | game steps finished with no mistake ÷ game steps finished |
| Safety compliance | per experiment 100 minus 25 per safety mistake, floor 0, averaged |
| Reagent management | `measure`, `choose` and `add_until` steps right first time ÷ all of them |
| Time efficiency | per finished experiment, estimated minutes ÷ actual minutes, capped at 100, averaged. Never affects points (`FR-06.2`) |
| Conceptual understanding | average of (first quiz attempts) and (`observe` steps right first time) |
| Error recovery | steps with a mistake that were then finished without the answer being revealed ÷ steps with a mistake; 100 when there were none |

`interim-1` (decided 8 Nov 2026) applies to a student who has only played old
press-the-button experiments; reagent management and error recovery are then
estimated:

| Dimension | `interim-1`, 0 to 100 |
|---|---|
| Procedural accuracy | experiments finished ÷ experiments begun |
| Safety compliance | average of the first attempt's score on each tier attempted |
| Reagent management (estimated) | finished experiments completed in their first session, not abandoned and restarted |
| Time efficiency | as above |
| Conceptual understanding | average score of the first quiz attempt on each experiment |
| Error recovery (estimated) | quizzes failed the first time that were passed later; 100 when none failed |

Rule: average of the six at least 80 **and** safety at least 90 is `ready`;
average at least 60 is `developing`; otherwise `not_ready`.

### `GET /readiness` (student)
`FR-08.6`, `SR-08`: the caller's own latest report. It takes no student or report
id, so no other student's values are reachable. Under 3 completed experiments it
answers **422** `not_eligible` with `completed` and `required`; with 3 or more and
no report yet, **404** `no_report`.

### `GET /teacher/classes/{class}/readiness` (teacher)
wf_S12. Each student of the class with `completed` (distinct experiments
finished), the latest `report` or `null`, and `required` (3).

### `POST /teacher/students/{student}/readiness` (teacher)
`FR-08.2`. Generates and stores a new report (`FR-08.5`: requester, student, six
values, classification, time) and answers **201**. A student outside the
teacher's classes is **403** `not_assigned`, logged as `teacher.refused`; under 3
completed experiments is **422** `not_eligible` and nothing is stored
(`FR-08.4`). Each report is also written to the audit log as
`readiness.generated`. Measured locally on `php artisan serve` with no Gemini
key: about 0.7 seconds over HTTP; not yet measured with Gemini or on the server.

---

## Not built yet

Administrator reporting and export (`FR-10.3` to `FR-10.7`). The live class
channel (`FR-09.3`), push delivery (`FR-09.6`) and the avatar's voice are built
and wait on their accounts (`docs/integrations.md`).
