# A server inside the school

One computer in the school runs everything: the web portal, the API, the admin panel, the
database and the backups. The other computers open it in a browser over the school's own
network. There is no cloud bill, and lessons go on when the internet is down.

The cloud set-up in `docs/deploy.md` works as before. Both run the same containers;
`deploy/docker-compose.school.yml` holds only the differences.

```
Lab computers, teachers' laptops ──school network, HTTPS──► the school's computer
                                                            Caddy ─► nginx ─► portal files
                                                                         └──► Laravel ─► MySQL (encrypted), Redis
                                                            backup every day ─► a folder or a USB disk
```

## Before you offer this to a school

- **`NFR-03` says the system "shall be hosted on cloud infrastructure" and be available
  99.5 percent of the month.** A computer in a school meets neither. This is recorded as
  deviation 11 in `CLAUDE.md`; the supervisor has to be told.
- **It costs no hosting, but it is not free.** The school needs a computer that stays on
  during school hours, someone who can restart it, and a visit from us for updates.
- **The school has the computer, so the school has the program.** Someone with
  administrator rights on it can read the code and change the licence dates, or the clock. The contract
  has to cover that; the software cannot stop it.

| | School's own server | Cloud (`docs/deploy.md`) |
|---|---|---|
| Hosting cost | none | a monthly bill for the VPS |
| Works without internet | yes | no |
| Students can use it at home | **no** | yes |
| If the computer breaks | nobody can work until it is repaired and restored | the provider replaces it |
| Updates | we visit, or guide someone there | we do it from our desk |
| Emails (welcome, password reset) | no: sign-in codes on paper instead | yes |
| Gemini answers, avatar voice, live push | off by default; the stored guidance is used (`NFR-06`) | on, with the keys |
| The Android app | **not yet** (see the end) | yes |

**Turning the clock back** does not bring an ended licence back. The server remembers the latest
time it has seen. When the clock is more than a day behind that, students and teachers cannot
sign in, and the panel tells the administrator to correct the date; then everything works again
by itself. Once an hour it also asks the real time over the internet, if there is any: only the
date in the answer of `google.com` is read, and nothing about the school is sent.

- An empty clock battery can put the date back after a power cut. That also stops the school,
  until the date is right. Part 2 makes the computer set its own time when it has internet.
- If the date was once far **ahead** by mistake, correct it, connect the internet for a moment
  and run `docker compose exec app php artisan clock:check` in `deploy/`.
- Someone with full control of the computer can still get round this by changing the program or
  the database. Keep it in the contract.

## 1. The computer

- **Ubuntu 24.04**, 4 processor cores, 8 GB of memory, 100 GB free on an SSD. This is
  our estimate; how many students one such computer serves has **not been measured**.
- **Not Windows with Docker Desktop.** There, every student appears to come from the same
  address, so 100 wrong passwords in the whole school lock everyone out for 15
  minutes, and the audit log cannot tell the computers apart.
- A network cable rather than Wi-Fi, and a UPS, because of power cuts.
- In a locked room. Whoever can take the computer away can take the data: the database is
  encrypted (`SR-06`), but the key is on the same disk. Choosing "Encrypt the new Ubuntu
  installation" protects against theft; someone must then type the passphrase at every start.

## 2. Prepare it (needs the internet)

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y openssl curl avahi-daemon
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER          # then log out and in again
sudo hostnamectl set-hostname beaker   # makes the name beaker.local work on the network
```

**Give it a fixed address.** In the school's router, reserve one address for this computer
(often called "DHCP reservation"), for example `192.168.1.10`.

**Let the computer set its own time.** A wrong date stops students and teachers (see above).

```bash
sudo timedatectl set-timezone Asia/Karachi
sudo timedatectl set-ntp true          # sets the time from the internet
timedatectl                            # look for: System clock synchronized: yes, NTP service: active
```

If it answers "NTP not supported", run `sudo apt install -y systemd-timesyncd` and try again.
From then on the clock corrects itself whenever the computer has internet, also after an empty
clock battery. It can stay `no` for a minute, or for good if the school's router blocks time
servers (UDP port 123).

Without internet the time cannot correct itself. Then set it by hand:

```bash
sudo timedatectl set-ntp false
sudo timedatectl set-time "2026-12-25 10:30:00"   # today's date and time
sudo timedatectl set-ntp true
```

If the date is wrong again after every power cut, the battery on the computer's main board is
empty: replace it.

Do not open any port for it on the router. It is for the school's network only.

Copy the project folder onto the computer.

## 3. Set it up

```bash
bash deploy/school/setup.sh --ip 192.168.1.10 --backups /media/usb/beaker
```

It makes every password and key itself, builds and starts the system, loads the safety
questions and the 36 experiments (no demo accounts), checks the encryption and makes a first
backup. Without `--backups` they go to `deploy/backups/` on the same disk, which does not
survive a broken disk.

**Write down `BACKUP_PASSPHRASE` from `deploy/.env` and keep it away from the computer.**
Without it no backup can be opened.

The system starts by itself when the computer is switched on.

## 4. Make the school

```bash
cd deploy
docker compose exec app php artisan school:onboard "School name" --district=Gujrat \
  --board=punjab --classes=9,10 --from=2026-12-01 --until=2027-11-30 \
  --admin-name="..." --admin-email=... --print-link
```

It prints a link, good for 60 minutes and once, where the school's administrator chooses a
password. If `beaker.local` does not open on that computer, put the address in its place.

## 5. The certificate, once on each school computer

The browser has to trust this server, or it shows a warning. Copy
`deploy/school/beaker-school-ca.crt` to a USB stick (not by email or download, where it
could be swapped), and on each computer the school owns:

- **Windows** (Chrome, Edge): double-click the file, Install Certificate, Local Machine,
  "Place all certificates in the following store", Trusted Root Certification Authorities.
- **Firefox**: Settings, Privacy & Security, View Certificates, Authorities, Import, "Trust
  this CA to identify websites".
- **Ubuntu** (Chrome): Settings, Privacy and security, Security, Manage certificates,
  Authorities, Import.

Only on the school's own computers, not on students' phones: a trusted certificate authority
can vouch for any website, so its key, which is on the server, must not matter to anyone's
personal phone.

Then open `https://beaker.local`, or `https://192.168.1.10` where the name does not work.

## 6. Students without email

The school administrator makes the classes, then imports the students (`name,email,class`).
Each student needs an email address **to sign in with**; it need not receive mail.

Then **Users → Sign-in codes** gives a file with one code per student of a class. The
student opens "I have a sign-in code" on the sign-in page and chooses a password. A code
works once, for 14 days. The same button on one student's row helps with a forgotten
password. Delete the file when the codes are handed out.

## 7. Check it

```bash
bash deploy/school/check.sh
```

Pages, HTTPS with TLS 1.3 only, headers, encryption, and a backup made and restored into a
separate database. It should end with "Everything is right."

## 8. Looking after it

- **Backups** run every day at 13:00 Pakistan time, or as soon as the computer is on if the
  last one is 24 hours old; each is kept 30 days (`SR-10`). Once a week, look at the
  folder: `backup.log` must end with a recent "backup ok". Keep a second copy elsewhere.
- **Update**: back up, copy the new version over the project folder (keep `deploy/.env` and
  `backend/.env`), connect the internet, and run `bash deploy/school/setup.sh` again. It
  makes a backup first and keeps all accounts, passwords and the certificate. Do this at
  least every term: security fixes only arrive this way.
- **New address**: run it again with `--ip`.
- **A new computer**: set it up as above, then load the last backup with the old
  passphrase in `deploy/.env`:

  ```bash
  cd deploy
  docker compose stop app queue scheduler
  docker compose run --rm restore /backups/<file> beaker_breakers
  docker compose up -d                     # not "start": the backups must take the old passphrase too
  docker compose exec app php artisan migrate --force
  bash school/check.sh
  ```

  Practise once before it is needed. Unused sign-in codes stop working, because the new
  computer has a new key; make new ones.

## What was run, and what was not

Run on 24 Dec 2026 on a Linux test machine:

| Check | Result |
|---|---|
| `setup.sh` from a clean copy, then `check.sh` | ✅ everything right |
| Turning the clock back stops students and teachers, and a right clock lets them in again (25 Dec 2026) | ✅ in the automatic tests, not by changing a real computer's clock |
| All containers restarted, with their internet access cut off | ✅ everything right |
| In a browser: administrator, class import, codes, student sign-in, an experiment's first step, all teacher pages | ✅ no request left the server |
| `setup.sh` a second time over live data | ✅ all accounts, settings and the certificate kept |
| Moving to a new computer from a backup (section 8) | ✅ all accounts and audit entries there |
| The same set-up on GitHub's Ubuntu 24.04 machine, on every pull request | ✅ |
| The cloud set-up from `docs/deploy.md` | ✅ still starts and works |

**Not run yet:** on a real school computer and network; `beaker.local` from Windows and
phones; the certificate steps in section 5; how many students at
once; months of use. Try it in one computer lab before selling it as ready.

**The Android app** does not work with a school server yet: it accepts only public
certificates, and its server address is fixed when it is built. Each school would need its
own build, with its certificate inside.
