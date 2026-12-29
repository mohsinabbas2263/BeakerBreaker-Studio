<?php

return [
    'gemini' => [
        'key' => env('GEMINI_API_KEY'),
        'endpoint' => env(
            'GEMINI_ENDPOINT',
            'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent'
        ),
    ],

    // The avatar's voice (Beaky). Any voice from the ElevenLabs voice library works;
    // without a key and a voice the lessons are text only, as before.
    'elevenlabs' => [
        'key' => env('ELEVENLABS_API_KEY'),
        'voice_id' => env('ELEVENLABS_VOICE_ID'),
        'model_id' => env('ELEVENLABS_MODEL_ID', 'eleven_multilingual_v2'),
    ],

    // FR-09.6: Firebase Cloud Messaging, HTTP v1. The legacy server key API was
    // retired by Google in 2024; v1 signs in with the project's service account.
    // FCM_CREDENTIALS is the path to the service account JSON file (or the JSON
    // itself). Never commit that file.
    'fcm' => [
        'project_id' => env('FCM_PROJECT_ID'),
        'credentials' => env('FCM_CREDENTIALS'),
    ],

    // FR-09.3: Pusher Channels, for the teacher's live class view. Without these the
    // class monitor refreshes itself every 5 seconds instead.
    'pusher' => [
        'app_id' => env('PUSHER_APP_ID'),
        'key' => env('PUSHER_APP_KEY'),
        'secret' => env('PUSHER_APP_SECRET'),
        'cluster' => env('PUSHER_APP_CLUSTER', 'ap2'),
    ],

    // Generated assets (the avatar's voice audio): 'local' keeps them in storage/app,
    // 's3' puts them in the bucket set by the AWS_* settings, served through
    // Cloudflare when AWS_URL is the CDN address.
    'assets' => ['disk' => env('ASSETS_DISK', 'local')],

    // The Next.js portal. Password reset links point here (FR-01.3).
    'frontend' => ['url' => env('FRONTEND_URL', 'http://localhost:3000')],

    // FR-07.2: the class leaderboard is ranked in Redis. "database" turns that off.
    // Without a Redis server the database ranks it by itself, so nothing breaks.
    'leaderboard' => ['store' => env('LEADERBOARD_STORE', 'redis')],
    // Licensing on a school's own computer (App\Services\ClockGuard). Off in the cloud.
    'clock' => [
        'guard' => (bool) env('CLOCK_GUARD', false),
        'url' => env('CLOCK_URL', 'https://www.google.com/generate_204'),
    ],

    'postmark' => ['token' => env('POSTMARK_TOKEN')],
    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    // Few trips to a Postgres database: its connection stays open between requests. For the free cloud server
    // (docs/free-cloud.md), where opening an encrypted one each time used up the free
    // plan's data. PHP undoes a transaction left open before it is used again.
    'database' => ['persistent' => (bool) env('DB_PERSISTENT', false)],
];
