<?php

namespace App\Support;

/**
 * A handed-out quiz or safety set, taken back exactly once (FR-02.5, FR-04.4).
 *
 * Cache::pull() reads and then deletes, so two submissions arriving together could
 * both be marked. Cache::add() is atomic: only the first caller gets the ticket.
 */
final class AttemptTicket
{
    public static function take(string $key, int $ttl): mixed
    {
        if (! cache()->add("{$key}:taken", true, $ttl)) {
            return null;
        }

        return cache()->pull($key);
    }
}
