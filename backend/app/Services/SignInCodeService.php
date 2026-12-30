<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Carbon;

/**
 * A code an administrator hands to someone who cannot receive email, so they can
 * choose their own password (UC-18). Most students have no email of their own, and a
 * school server without internet (docs/school-server.md) can send none at all.
 *
 * Nothing is stored. The code is an HMAC, under the application key, of the account,
 * its present password hash and the last day the code works. So it:
 *   - works once: choosing a password changes the hash, and with it the code;
 *   - stops by itself after LIFETIME_DAYS;
 *   - can be shown again, to an administrator of that school only (SR-04).
 *
 * FR-01.6 holds: a code opens an account an administrator already made, never a new one.
 */
class SignInCodeService
{
    public const LIFETIME_DAYS = 14;

    /** Crockford's base 32: no I, L, O or U, which are easy to misread on paper. */
    private const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

    /** 10 characters of 5 bits. */
    private const LENGTH = 10;

    /** For example 7KQ2M-X9D4T. */
    public function codeFor(User $user): string
    {
        return implode('-', str_split($this->make($user, $this->lastDay()), 5));
    }

    public function validUntil(): Carbon
    {
        return $this->lastDay();
    }

    public function matches(User $user, string $code): bool
    {
        // Typed from paper: any case, with or without the dash, O for 0 and I or L for 1.
        $code = strtr(strtoupper(preg_replace('/[\s-]+/', '', $code) ?? ''), ['O' => '0', 'I' => '1', 'L' => '1']);
        $found = false;

        for ($days = 0; $days <= self::LIFETIME_DAYS; $days++) {
            $found = hash_equals($this->make($user, $this->today()->addDays($days)), $code) || $found;
        }

        return $found;
    }

    private function make(User $user, Carbon $lastDay): string
    {
        $mac = hash_hmac('sha256', implode('|', [
            'sign-in-code', $user->id, $user->password, $lastDay->toDateString(),
        ]), (string) config('app.key'), true);

        $code = '';
        for ($i = 0; $i < self::LENGTH; $i++) {
            $code .= self::ALPHABET[ord($mac[$i]) & 31];
        }

        return $code;
    }

    private function today(): Carbon
    {
        return Carbon::now(config('app.display_timezone'))->startOfDay();
    }

    private function lastDay(): Carbon
    {
        return $this->today()->addDays(self::LIFETIME_DAYS);
    }
}
