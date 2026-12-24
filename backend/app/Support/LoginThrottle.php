<?php

namespace App\Support;

use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;

/**
 * FR-01.4: an address is refused after 5 failed sign-ins within 15 minutes. One
 * counter for the portal, the app and the administrator panel.
 *
 * Signing in takes back only the failures made on that same account. It does not
 * clear the address: if it did, a student could guess a classmate's password four
 * times, sign in to their own account, and go on guessing without end.
 *
 * A second counter follows the account itself, so one account cannot be guessed at
 * from many addresses either. It is wider, so that a classmate who types a wrong
 * password on purpose cannot easily lock somebody out.
 */
final class LoginThrottle
{
    public const MAX_PER_ADDRESS = 5;

    public const MAX_PER_ACCOUNT = 20;

    public const DECAY_SECONDS = 900;

    private readonly string $address;

    private readonly string $account;

    private readonly string $both;

    public function __construct(?string $ip, string $email)
    {
        $who = sha1(Str::lower(trim($email)));

        $this->address = "login:{$ip}";
        $this->account = "login-account:{$who}";
        $this->both = "login-both:{$ip}:{$who}";
    }

    /** Seconds until another attempt is allowed, or null when one is allowed now. */
    public function blockedFor(): ?int
    {
        $wait = 0;

        if (RateLimiter::tooManyAttempts($this->address, self::MAX_PER_ADDRESS)) {
            $wait = RateLimiter::availableIn($this->address);
        }

        if (RateLimiter::tooManyAttempts($this->account, self::MAX_PER_ACCOUNT)) {
            $wait = max($wait, RateLimiter::availableIn($this->account));
        }

        return $wait > 0 ? $wait : null;
    }

    public function failed(): void
    {
        foreach ([$this->address, $this->account, $this->both] as $key) {
            RateLimiter::hit($key, self::DECAY_SECONDS);
        }
    }

    public function succeeded(): void
    {
        $own = min((int) RateLimiter::attempts($this->both), (int) RateLimiter::attempts($this->address));

        if ($own > 0) {
            RateLimiter::decrement($this->address, self::DECAY_SECONDS, $own);
        }

        RateLimiter::clear($this->both);
        RateLimiter::clear($this->account);
    }
}
