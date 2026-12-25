<?php

namespace App\Services;

use App\Models\AuditLog;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Throwable;

/**
 * Licensing on a school's own computer (decided by Rabail, 25 Dec 2026): turning the
 * clock back must not make an ended licence work again.
 *
 * The server remembers the latest time it has seen. When the clock says a time more than
 * a day before that, students and teachers are stopped until the clock is right again.
 * When there is internet, the real time is asked for too (checkWithInternet).
 *
 * On only where CLOCK_GUARD is set (deploy/docker-compose.school.yml): in the cloud the
 * school cannot reach the clock. Someone with full control of the computer can still get
 * round this by changing the program or the database, so the contract has to cover it.
 */
class ClockGuard
{
    /** One day: a wrong time zone, or a small correction, must not stop a school. */
    public const TOLERANCE_HOURS = 24;

    /** The remembered time is moved on this often, so not every request writes. */
    private const STEP_MINUTES = 5;

    public const MESSAGE = "The date on the school's computer is wrong. Please ask your school administrator to correct it.";

    public function enabled(): bool
    {
        return (bool) config('services.clock.guard');
    }

    /** Has the clock been turned back? Also moves the remembered time on. */
    public function turnedBack(): bool
    {
        if (! $this->enabled()) {
            return false;
        }

        $seen = $this->latestSeen();

        if (now()->gt($seen->copy()->addMinutes(self::STEP_MINUTES))) {
            // Only ever forwards, also when two requests arrive together.
            DB::table('server_clock')->where('latest_seen_at', '<', $this->db(now()))->update(['latest_seen_at' => $this->db(now())]);

            return false;
        }

        return now()->lt($seen->copy()->subHours(self::TOLERANCE_HOURS));
    }

    public function latestSeen(): Carbon
    {
        $seen = DB::table('server_clock')->max('latest_seen_at');

        if ($seen !== null) {
            return Carbon::parse($seen, 'UTC');
        }

        // The first time, or after someone emptied the table: the permanent audit log
        // (FR-10.8) also knows how late it has been.
        $audit = AuditLog::max('occurred_at');
        $start = $audit && Carbon::parse($audit, 'UTC')->gt(now()) ? Carbon::parse($audit, 'UTC') : now();
        DB::table('server_clock')->insert(['latest_seen_at' => $this->db($start)]);

        return $start;
    }

    /**
     * Compares the clock with the real time. No internet: nothing changes.
     *
     * Clock behind: the real time is remembered, so the school is stopped until the clock
     * is right. Clock right: it is trusted again, which also repairs a computer whose clock
     * was once far ahead by mistake.
     *
     * @return string offline | behind | ahead | right
     */
    public function checkWithInternet(): string
    {
        $real = $this->realTime();

        if ($real === null) {
            return 'offline';
        }

        $hours = now()->diffInHours($real, false);

        if ($hours < -self::TOLERANCE_HOURS) {
            return 'ahead';   // nobody gains by this, and it is seen in the panel's dates
        }

        $this->latestSeen();   // makes the row
        $behind = $hours > self::TOLERANCE_HOURS;
        DB::table('server_clock')->update(['latest_seen_at' => $this->db($behind ? $real : now())]);

        return $behind ? 'behind' : 'right';
    }

    /** The Date header of a large public site, over HTTPS. Nothing about the school is sent. */
    private function realTime(): ?Carbon
    {
        try {
            $date = Http::timeout(5)->connectTimeout(5)
                ->withUserAgent('clock-check')
                ->head((string) config('services.clock.url'))
                ->header('Date');

            return $date ? Carbon::parse($date)->utc() : null;
        } catch (Throwable) {
            return null;
        }
    }

    private function db(\DateTimeInterface $time): string
    {
        return Carbon::instance($time)->utc()->format('Y-m-d H:i:s');
    }
}
