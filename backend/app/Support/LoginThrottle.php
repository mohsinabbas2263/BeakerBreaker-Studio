<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;

/**
 * FR-01.4, as decided by Rabail on 25 Dec 2026 (CLAUDE.md deviation 13): after 5 failed
 * sign-ins within 15 minutes, that one account is refused from that address. Everyone
 * else goes on signing in: a whole school often shares one internet address. One set of
 * counters for the portal, the app and the administrator panel.
 *
 * Two wider counters stand behind it:
 *   - the account from any address, so it cannot be guessed at from many places;
 *   - the address for all accounts together, so nobody can try one common password on
 *     every student. High enough for several classes that mistype.
 *
 * Signing in takes back only the failures made on that same account. Nobody can clear
 * their guesses at a classmate's password by signing in to their own.
 */
final class LoginThrottle
{
    public const MAX_PER_ACCOUNT_AND_ADDRESS = 5;

    public const MAX_PER_ACCOUNT = 20;

    public const MAX_PER_ADDRESS = 100;

    public const DECAY_SECONDS = 900;

    private readonly string $address;

    private readonly string $account;

    private readonly string $both;

    public function __construct(?string $ip, string $email)
    {
        // The account itself, not the text typed: MySQL finds "ali@x.pk" for "áli@x.pk" too,
        // and every such spelling would otherwise bring five new guesses.
        $id = User::where('email', $email)->value('id');
        $who = $id ? "id-{$id}" : sha1(Str::lower(trim($email)));

        $this->address = "login:{$ip}";
        $this->account = "login-account:{$who}";
        $this->both = "login-both:{$ip}:{$who}";
    }

    /** Seconds until another attempt is allowed, or null when one is allowed now. */
    public function blockedFor(): ?int
    {
        $wait = 0;

        foreach ([
            $this->both => self::MAX_PER_ACCOUNT_AND_ADDRESS,
            $this->account => self::MAX_PER_ACCOUNT,
            $this->address => self::MAX_PER_ADDRESS,
        ] as $key => $max) {
            if (RateLimiter::tooManyAttempts($key, $max)) {
                $wait = max($wait, RateLimiter::availableIn($key));
            }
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
