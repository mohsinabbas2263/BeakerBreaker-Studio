<?php

return [
    'gemini' => [
        'key' => env('GEMINI_API_KEY'),
        'endpoint' => env(
            'GEMINI_ENDPOINT',
            'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent'
        ),
    ],

    'elevenlabs' => ['key' => env('ELEVENLABS_API_KEY')],

    'fcm' => ['server_key' => env('FCM_SERVER_KEY')],

    // The Next.js portal. Password reset links point here (FR-01.3).
    'frontend' => ['url' => env('FRONTEND_URL', 'http://localhost:3000')],

    // FR-07.2: the class leaderboard is ranked in Redis. "database" turns that off.
    // Without a Redis server the database ranks it by itself, so nothing breaks.
    'leaderboard' => ['store' => env('LEADERBOARD_STORE', 'redis')],

    'postmark' => ['token' => env('POSTMARK_TOKEN')],
    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],
];
