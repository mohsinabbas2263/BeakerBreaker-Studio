# Accounts for the external services

The code for push notifications, the live class view, the avatar's voice and S3 storage
is in place (1 Dec 2026). Each one does nothing until its settings are filled in, so the
app keeps working exactly as before while an account is missing. Secrets go only in
`backend/.env` on each machine and in Vercel's settings, never in the repository.

After changing `backend/.env`, run `php artisan config:clear`. Push and live updates are
sent by the queue, so keep a worker running locally (`php artisan queue:work`); on the
server the `queue` container does this.

| Service | Needed for | Backend settings | Web / app settings |
|---|---|---|---|
| Pusher Channels | `FR-09.3` live class monitor | `PUSHER_APP_ID`, `PUSHER_APP_KEY`, `PUSHER_APP_SECRET`, `PUSHER_APP_CLUSTER` | `NEXT_PUBLIC_PUSHER_KEY`, `NEXT_PUBLIC_PUSHER_CLUSTER` |
| Firebase Cloud Messaging | `FR-09.6` push to the student app | `FCM_PROJECT_ID`, `FCM_CREDENTIALS` | four `--dart-define` values for the app |
| ElevenLabs | the avatar's voice | `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL_ID` | none |
| AWS S3 (+ Cloudflare) | where the voice audio is kept | `ASSETS_DISK=s3`, `AWS_*` | `NEXT_PUBLIC_ASSET_ORIGIN` |

## 1. Pusher (live class view)

1. Create a Pusher account and a **Channels** app. Pick the cluster nearest the
   schools; the default in the code is `ap2`.
2. From the app's **App Keys** page, copy `app_id`, `key`, `secret` and `cluster` into
   `backend/.env`. Put the same `key` and `cluster` in `web/.env.local` (and in Vercel)
   as `NEXT_PUBLIC_PUSHER_KEY` and `NEXT_PUBLIC_PUSHER_CLUSTER`.
3. Run `npm install` in `web/` once (adds `pusher-js`), then restart `npm run dev`.
4. Check: open the class monitor as a teacher. The line under the table says "Live".
   Pass a safety tier as a student of that class; the row changes within a second or two.

Without these settings the monitor shows "Updates every 5 seconds", as before.

## 2. Firebase Cloud Messaging (push to the student app)

Google retired the old FCM server key in 2024. The code uses the HTTP v1 API, which
needs a service account instead.

1. Create a Firebase project. Add an **Android app** with the package name
   `pk.edu.uoc.beakerbreakers.beaker_breakers`.
2. **Server:** Project settings, Service accounts, **Generate new private key**. Keep the
   JSON file outside the repository.
   - On your computer: `FCM_CREDENTIALS=C:\keys\beaker-firebase.json` (the file's path).
   - On the VPS: the JSON itself on one line works too, wrapped in single quotes:
     `php -r 'echo json_encode(json_decode(file_get_contents("key.json")));'`
     prints that line.
   - `FCM_PROJECT_ID` is the project ID shown in Project settings, General.
3. **App:** from Project settings, General, Your apps (the Android app), copy the API
   key, App ID, sender ID and project ID, then build or run with:
   ```
   flutter pub get
   flutter run --dart-define=API_URL=http://10.0.2.2:8000/api \
     --dart-define=FIREBASE_API_KEY=... --dart-define=FIREBASE_APP_ID=... \
     --dart-define=FIREBASE_SENDER_ID=... --dart-define=FIREBASE_PROJECT_ID=...
   ```
   On Codemagic, add the same four values to the build's `--dart-define` flags.
4. Check: sign in on the phone and allow notifications. Close the app. As the teacher,
   send a broadcast to that class; the phone shows it.

The Flutter part (`mobile/lib/push.dart`) has not been compiled yet: `flutter pub get`
and `flutter analyze` are the first things to run. If `pub get` cannot resolve the
versions, run `flutter pub add firebase_core firebase_messaging`.

iOS also needs an APNs key uploaded to Firebase and the Push Notifications capability
in Xcode. The iOS app is not published, so this is left for later.

The web portal shows new notifications in the bell while the site is open (every 30
seconds). Background web push would need a service worker, which the portal does not
register; that is separate work.

## 3. ElevenLabs (the avatar's voice)

1. Create an ElevenLabs account and an API key; put it in `ELEVENLABS_API_KEY`.
2. Pick a voice in the Voice Library and copy its **voice ID** into `ELEVENLABS_VOICE_ID`.
3. `ELEVENLABS_MODEL_ID` defaults to `eleven_multilingual_v2`; change it only if the
   account offers a model you prefer.
4. Check: open an experiment's run page. A 🔊 button appears beside Beaky's line; it
   plays the line.

Only a step's own lines can be spoken, and each line is made once, then kept and
reused for every student, so the credits spent are roughly one per line of content,
not one per student.

## 4. AWS S3 behind Cloudflare (where the voice audio is kept)

Optional: with `ASSETS_DISK=local` (the default) the audio is kept in `storage/app` and
served by the API, which is enough for one school.

1. In `backend/`, run once: `composer require league/flysystem-aws-s3-v3 "^3.0"`.
2. Create an S3 bucket and an IAM user that may put and get objects in it. Fill in
   `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_DEFAULT_REGION`, `AWS_BUCKET`.
3. Make the bucket's `voice/` files publicly readable through Cloudflare (a Cloudflare
   DNS name in front of the bucket), and set `AWS_URL` to that address, for example
   `https://cdn.example.com`. Follow AWS's and Cloudflare's current guides for this step.
4. Set `ASSETS_DISK=s3`, and in the web settings `NEXT_PUBLIC_ASSET_ORIGIN` to the same
   address so the browser may play audio from it.

## Tests

`php artisan test` runs everything with these services switched off and their HTTP calls
faked (`phpunit.xml` blanks the settings), so the tests never reach a real account.
`PushNotificationTest`, `LiveClassTest` and `VoiceTest` cover the new code.
