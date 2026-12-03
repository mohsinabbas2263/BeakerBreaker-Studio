<?php

namespace App\Services;

use App\Jobs\BroadcastStudentChange;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * FR-09.3: the teacher's class view updates within 5 seconds of a change, through
 * Pusher Channels.
 *
 * Each class has one private channel, private-class.{id}. A teacher's browser may
 * listen only after LiveClassController has checked, on the server, that the teacher
 * is assigned to that class (FR-09.1, SR-04). The event carries a student id and
 * nothing else; the page then fetches the row through the same checked API, so no
 * student data passes through Pusher.
 *
 * Pusher's HTTP API is signed with HMAC-SHA256, which needs no extra package. Without
 * PUSHER_APP_ID, PUSHER_APP_KEY and PUSHER_APP_SECRET nothing here runs, and the class
 * monitor refreshes itself every 5 seconds instead.
 */
class LiveClassService
{
    /** Changes inside this window (points, streak, the attempt itself) become one message. */
    public const COALESCE_SECONDS = 1;

    public function configured(): bool
    {
        return filled(config('services.pusher.app_id'))
            && filled(config('services.pusher.key'))
            && filled(config('services.pusher.secret'));
    }

    public static function channelFor(int $classId): string
    {
        return "private-class.{$classId}";
    }

    /** Something on this student's row of the class monitor changed. */
    public function studentChanged(int $userId): void
    {
        if (! $this->configured() || $userId <= 0) {
            return;
        }

        if (! Cache::add("live-class:student:{$userId}", true, self::COALESCE_SECONDS)) {
            return;   // a message for this student is already on its way
        }

        BroadcastStudentChange::dispatch($userId)
            ->delay(now()->addSeconds(self::COALESCE_SECONDS))
            ->afterCommit();
    }

    /** Sends one event to one channel through Pusher's HTTP API. */
    public function trigger(string $channel, string $event, array $data): bool
    {
        if (! $this->configured()) {
            return false;
        }

        $body = json_encode(['name' => $event, 'channels' => [$channel], 'data' => json_encode($data)]);
        $path = '/apps/'.config('services.pusher.app_id').'/events';

        $params = [
            'auth_key' => (string) config('services.pusher.key'),
            'auth_timestamp' => (string) time(),
            'auth_version' => '1.0',
            'body_md5' => md5($body),
        ];
        ksort($params);
        $query = http_build_query($params, '', '&', PHP_QUERY_RFC3986);
        $signature = hash_hmac('sha256', "POST\n{$path}\n{$query}", (string) config('services.pusher.secret'));

        $url = sprintf(
            'https://api-%s.pusher.com%s?%s&auth_signature=%s',
            config('services.pusher.cluster', 'ap2'),
            $path,
            $query,
            $signature
        );

        try {
            $response = Http::withBody($body, 'application/json')->timeout(5)->post($url);
        } catch (Throwable $e) {
            Log::warning('Live class update not sent (FR-09.3).', ['channel' => $channel, 'error' => $e->getMessage()]);

            return false;
        }

        if (! $response->successful()) {
            Log::warning('Pusher refused a live class update (FR-09.3).', [
                'channel' => $channel,
                'status' => $response->status(),
                'error' => mb_substr($response->body(), 0, 300),
            ]);
        }

        return $response->successful();
    }

    /** The signature Pusher expects before a browser may join a private channel. */
    public function authorizeSocket(string $socketId, string $channel): string
    {
        $signature = hash_hmac('sha256', "{$socketId}:{$channel}", (string) config('services.pusher.secret'));

        return config('services.pusher.key').':'.$signature;
    }
}
