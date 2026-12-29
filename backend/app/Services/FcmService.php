<?php

namespace App\Services;

use App\Models\FcmToken;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;
use Throwable;

/**
 * FR-09.6: push delivery to the student app through Firebase Cloud Messaging, HTTP v1.
 *
 * Google retired the legacy FCM API and its server key in 2024. HTTP v1 signs a short
 * JWT with the Firebase project's service account, exchanges it for an OAuth access
 * token, and sends one request per device token.
 *
 * Nothing here runs until FCM_PROJECT_ID and FCM_CREDENTIALS are set. The in-app inbox
 * (GET /notifications) is the record either way; a push is an extra that reaches the
 * phone while the app is closed.
 */
class FcmService
{
    public const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';

    public const TOKEN_URL = 'https://oauth2.googleapis.com/token';

    /** Platforms whose tokens are FCM registration tokens (a web push subscription is not). */
    public const PLATFORMS = ['android', 'ios'];

    private ?array $credentials = null;

    public function configured(): bool
    {
        return filled(config('services.fcm.project_id')) && $this->credentials() !== null;
    }

    /**
     * Sends one notification to every phone the student has signed in on.
     *
     * @param  array<string, scalar>  $data  extra key-value pairs for the app; sent as strings
     * @return int how many devices accepted it
     */
    public function sendToUser(int $userId, string $title, string $body, array $data = []): int
    {
        if (! $this->configured()) {
            return 0;
        }

        $tokens = FcmToken::where('user_id', $userId)->whereIn('platform', self::PLATFORMS)->get();

        if ($tokens->isEmpty()) {
            return 0;
        }

        try {
            $accessToken = $this->accessToken();
        } catch (Throwable $e) {
            Log::warning('Push not sent: no FCM access token (FR-09.6).', ['error' => $e->getMessage()]);

            return 0;
        }

        $url = sprintf(
            'https://fcm.googleapis.com/v1/projects/%s/messages:send',
            rawurlencode((string) config('services.fcm.project_id'))
        );

        $sent = 0;

        foreach ($tokens as $token) {
            try {
                $response = Http::withToken($accessToken)->timeout(10)->post($url, [
                    'message' => [
                        'token' => $token->device_token,
                        'notification' => [
                            'title' => mb_substr($title, 0, 120),
                            'body' => mb_substr($body, 0, 500),
                        ],
                        'data' => array_map('strval', $data),
                        'android' => ['priority' => 'high'],
                    ],
                ]);
            } catch (Throwable $e) {
                Log::warning('Push not sent (FR-09.6).', ['user_id' => $userId, 'error' => $e->getMessage()]);

                continue;
            }

            if ($response->successful()) {
                $sent++;

                continue;
            }

            if ($this->isUnregistered($response)) {
                // The app was uninstalled, or the student signed out on that phone. The
                // token will never work again, so it is forgotten rather than retried on
                // every later notification. The notification itself stays in the inbox.
                $token->delete();

                continue;
            }

            Log::warning('FCM refused a push (FR-09.6).', [
                'user_id' => $userId,
                'status' => $response->status(),
                'error' => mb_substr((string) $response->json('error.message', ''), 0, 300),
            ]);
        }

        return $sent;
    }

    /** An OAuth access token for the service account, cached for most of its hour. */
    public function accessToken(): string
    {
        $credentials = $this->credentials() ?? throw new RuntimeException('FCM credentials are not set.');

        return Cache::remember(
            'fcm:access-token:'.sha1($credentials['client_email']),
            now()->addMinutes(50),
            function () use ($credentials) {
                $response = Http::asForm()->timeout(10)->post(self::TOKEN_URL, [
                    'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
                    'assertion' => $this->signedJwt($credentials),
                ]);

                $token = $response->json('access_token');

                if (! $response->successful() || ! is_string($token) || $token === '') {
                    throw new RuntimeException('Google refused the service account: HTTP '.$response->status());
                }

                return $token;
            }
        );
    }

    /** The JWT Google exchanges for an access token (RS256, one hour). */
    protected function signedJwt(array $credentials): string
    {
        $now = time();

        $segments = [
            $this->base64Url(json_encode(['alg' => 'RS256', 'typ' => 'JWT'])),
            $this->base64Url(json_encode([
                'iss' => $credentials['client_email'],
                'scope' => self::SCOPE,
                'aud' => self::TOKEN_URL,
                'iat' => $now,
                'exp' => $now + 3600,
            ])),
        ];

        $key = openssl_pkey_get_private($credentials['private_key']);

        if ($key === false || ! openssl_sign(implode('.', $segments), $signature, $key, OPENSSL_ALGO_SHA256)) {
            throw new RuntimeException('The service account private key could not be read.');
        }

        $segments[] = $this->base64Url($signature);

        return implode('.', $segments);
    }

    /**
     * The service account, from FCM_CREDENTIALS: a path to the JSON file Firebase
     * downloads, or the JSON itself (for hosts that only take environment variables).
     *
     * @return array{client_email: string, private_key: string}|null
     */
    protected function credentials(): ?array
    {
        if ($this->credentials !== null) {
            return $this->credentials;
        }

        $value = trim((string) config('services.fcm.credentials'));

        if ($value === '') {
            return null;
        }

        $json = str_starts_with($value, '{')
            ? $value
            : (is_file($value) && is_readable($value) ? (string) file_get_contents($value) : '');

        $data = json_decode($json, true);

        if (! is_array($data) || empty($data['client_email']) || empty($data['private_key'])) {
            return null;
        }

        return $this->credentials = ['client_email' => $data['client_email'], 'private_key' => $data['private_key']];
    }

    protected function isUnregistered(Response $response): bool
    {
        if ($response->status() === 404) {
            return true;
        }

        foreach ((array) $response->json('error.details', []) as $detail) {
            if (is_array($detail) && ($detail['errorCode'] ?? null) === 'UNREGISTERED') {
                return true;
            }
        }

        return false;
    }

    private function base64Url(string $value): string
    {
        return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
    }
}
