<?php

return [
    'paths' => ['api/*', 'sanctum/csrf-cookie'],
    'allowed_methods' => ['*'],
    'allowed_origins' => array_filter([env('FRONTEND_URL', 'http://localhost:3000')]),
    'allowed_origins_patterns' => [],
    'allowed_headers' => ['*'],
    'exposed_headers' => [],
    // Without this a browser asks for permission before every single request: twice the
    // traffic. Two hours is the longest Chrome keeps the answer.
    'max_age' => 7200,
    'supports_credentials' => true,
];
