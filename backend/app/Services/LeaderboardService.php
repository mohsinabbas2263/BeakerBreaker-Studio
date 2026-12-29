<?php

namespace App\Services;

use App\Models\StudentProfile;
use Illuminate\Redis\Connections\Connection;
use Illuminate\Redis\Connections\PredisConnection;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Redis;
use Throwable;

/**
 * The class leaderboard (FR-07.1, FR-07.2), ranked in Redis as Chapter 4 designs it.
 *
 * Each class has one sorted set: the student's id, scored by their points. A change of
 * points is written to it when it is saved (StudentProfile::booted), so ranking a class
 * is one read in Redis and the database only supplies the names.
 *
 * The database stays the source of truth. A set that is missing, or that disagrees with
 * the database, is built again; and when Redis cannot be reached the database ranks the
 * class, so the page always works.
 */
class LeaderboardService
{
    public const SIZE = 50;

    /** A set nobody has read for this long is dropped, and rebuilt when it is needed. */
    private const TTL_SECONDS = 86400;

    /** After a failure, how long Redis is left alone, so that no page waits for it. */
    private const REST_SECONDS = 30;

    private const RESTING = 'leaderboard:redis-resting';

    /** @return Collection<int, StudentProfile> best first, active students only */
    public function top(int $classId): Collection
    {
        return $this->redis(fn (Connection $redis) => $this->fromRedis($redis, $classId))
            ?? $this->fromDatabase($classId);
    }

    /** Called after a profile is saved: a set that exists follows the change. */
    public function changed(StudentProfile $profile, ?int $previousClass = null): void
    {
        $this->redis(function (Connection $redis) use ($profile, $previousClass) {
            if ($previousClass && $previousClass !== $profile->class_id) {
                $redis->command('zrem', [$this->key($previousClass), (string) $profile->user_id]);
            }

            // A missing set is built from the database on the next read, this change included.
            if ($profile->class_id && $redis->command('exists', [$this->key($profile->class_id)])) {
                $this->add($redis, $this->key($profile->class_id), $profile->user_id, $profile->total_points);
            }

            return true;
        });
    }

    private function fromRedis(Connection $redis, int $classId): Collection
    {
        $key = $this->key($classId);

        if (! $redis->command('exists', [$key])) {
            $this->build($redis, $classId);
        }

        $rows = $this->read($redis, $classId);

        if ($rows === null) {
            $this->build($redis, $classId);
            $rows = $this->read($redis, $classId) ?? $this->fromDatabase($classId);
        }

        $redis->command('expire', [$key, self::TTL_SECONDS]);

        return $rows;
    }

    /** The class in Redis order, or null when the set and the database disagree. */
    private function read(Connection $redis, int $classId): ?Collection
    {
        $ids = array_map('intval', $redis->command('zrevrange', [$this->key($classId), 0, -1]));
        $profiles = $this->profiles($classId)->get()->keyBy('user_id');

        if (count($ids) !== $profiles->count() || array_diff($ids, $profiles->keys()->all()) !== []) {
            return null;
        }

        $ranked = collect($ids)->map(fn (int $id) => $profiles[$id]);

        // Points must fall from one row to the next; anything else means a stale score.
        for ($i = 1; $i < $ranked->count(); $i++) {
            if ($ranked[$i]->total_points > $ranked[$i - 1]->total_points) {
                return null;
            }
        }

        // Equal points: the earlier account first, as the database ranks them.
        return $this->visible($ranked->sort(fn ($a, $b) => [$b->total_points, $a->user_id] <=> [$a->total_points, $b->user_id]));
    }

    private function build(Connection $redis, int $classId): void
    {
        $key = $this->key($classId);
        $redis->command('del', [$key]);

        StudentProfile::where('class_id', $classId)->get(['user_id', 'total_points'])
            ->each(fn (StudentProfile $p) => $this->add($redis, $key, $p->user_id, $p->total_points));
    }

    private function add(Connection $redis, string $key, int $userId, int $points): void
    {
        // The two PHP clients take ZADD differently: phpredis a score and a member, predis a list.
        $redis->command('zadd', $redis instanceof PredisConnection
            ? [$key, [(string) $userId => $points]]
            : [$key, $points, (string) $userId]);
        $redis->command('expire', [$key, self::TTL_SECONDS]);
    }

    private function fromDatabase(int $classId): Collection
    {
        return $this->visible(
            $this->profiles($classId)->orderByDesc('total_points')->orderBy('user_id')->get()
        );
    }

    private function profiles(int $classId)
    {
        return StudentProfile::query()
            ->where('class_id', $classId)
            ->with(['user:id,display_name,avatar_key,status']);
    }

    /** Suspended and deleted accounts are not shown. */
    private function visible(Collection $profiles): Collection
    {
        return $profiles
            ->filter(fn (StudentProfile $p) => $p->user && $p->user->status === 'active')
            ->take(self::SIZE)
            ->values();
    }

    private function key(int $classId): string
    {
        return "leaderboard:class:{$classId}";
    }

    /**
     * Runs work against Redis. Returns null when the leaderboard is set to the database,
     * or when Redis fails; a failure is logged once and Redis then rests for a while.
     */
    private function redis(callable $work): mixed
    {
        if (config('services.leaderboard.store') !== 'redis') {
            return null;
        }

        try {
            if (Cache::has(self::RESTING)) {
                return null;
            }

            return $work(Redis::connection('leaderboard'));
        } catch (Throwable $e) {
            rescue(fn () => Cache::put(self::RESTING, true, self::REST_SECONDS), report: false);
            Log::warning('Leaderboard: Redis is not available, using the database.', ['reason' => $e->getMessage()]);

            return null;
        }
    }
}
