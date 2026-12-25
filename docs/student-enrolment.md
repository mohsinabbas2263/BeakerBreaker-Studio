# Who enters the students?

**Decided by Rabail, 24 Dec 2026: the school's own administrator adds and removes students
(option A).** The team keeps the same access, for help, and does not do it day to day. This
is how the system already works, so nothing had to be built. The options are kept below.

## How it is today

| Who | What they can do |
|---|---|
| **The school's administrator** | Adds students and teachers of their own school in the admin panel: one at a time (Users), or up to 500 from a file (Import students: `name,email,class`) |
| **Us** (team administrator) | The same, for any school. We also make each school and its first administrator (`school:onboard`) |
| **A teacher** | **Cannot add anyone.** Teachers only see students of classes they are assigned to |
| **A student** | Cannot make an account; there is no sign-up |

Nobody can add students past the number in the school's licence (25 Dec 2026). The panel says
"Student limit reached"; we then raise the number under Schools. Suspended and deleted students
do not count, so a school can also free places itself.

This follows `FR-01.5` ("only the Administrator" makes accounts), `FR-01.6` and `FR-10.1`.

Every student needs their own email address as a sign-in name. It need not receive mail:
the administrator can hand out sign-in codes.

## The options

**A. The school's administrator, as now.**
Nothing to build. The school owns its list, and we do not handle children's data. It depends
on one busy person who must be willing to learn the panel.

**B. We do the first import for each school.**
Nothing to build. An easy start for the school, and we see mistakes early. But the school
sends us children's names and emails, so the contract must say so, and the file must travel
safely and be deleted after. The work grows with every school. With a school server, we
must be there in person.

**C. Teachers add students to their own classes.**
The teacher knows who is in the class, and new students are quick to add. But it changes a
signed-off requirement (`FR-01.5`), so the supervisor must agree and the report must change.
It needs new screens, new API routes, tests and an audit entry for each action. More people
can create accounts, so a stolen teacher password does more harm, and the same student may
be entered twice.

**D. A mix: we do the first import, then the school's administrator keeps it up to date.**
Nothing to build. The same privacy care as B, but only once per school.

**E. Teachers ask, the administrator approves.**
A teacher types a student in; no account exists until an administrator approves. This keeps
`FR-01.5` and `FR-01.6` as written. It needs a new table and screens on both sides.

| | Needs building | Changes a requirement | We handle student data |
|---|---|---|---|
| A. School administrator | no | no | no |
| B. Us | no | no | yes, always |
| C. Teachers | yes | **yes, `FR-01.5`** | no |
| D. Us first, then the school | no | no | yes, once |
| E. Teacher asks, administrator approves | yes, the most | no, but add it to the requirements | no |

A, B and D already work, so one can be tried with the first school and changed later.

## Questions that decide it

1. Does the first school have someone (a clerk, an IT teacher) who will do the lists?
2. Are we willing to hold a school's student list, and will the contract cover it?
3. How often do students change class during the year?
