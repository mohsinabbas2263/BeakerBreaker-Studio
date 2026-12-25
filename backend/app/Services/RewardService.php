<?php

namespace App\Services;

use App\Models\Reward;
use App\Models\StudentProfile;
use App\Models\User;
use App\Support\Badges;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

/**
 * FR-06.2 points are never awarded for speed: no method here takes a duration.
 * FR-06.4 points and rank never decrease: the only arithmetic is addition.
 * FR-06.3 a badge reaches a student at most once: the unique index enforces it.
 */
class RewardService
{
    /** @return int the points actually added */
    public function awardPoints(
        User $user,
        int $points,
        string $sourceType,
        ?int $sourceId = null,
    ): int {
        if ($points <= 0) {
            return 0;                                   // FR-06.4: nothing may subtract
        }

        return $this->withProfile($user, function (StudentProfile $profile) use ($user, $points, $sourceType, $sourceId) {
            Reward::create([
                'user_id' => $user->id,
                'reward_type' => 'points',
                'points_awarded' => $points,
                'source_type' => $sourceType,
                'source_id' => $sourceId,
                'awarded_at' => now(),
            ]);

            $profile->total_points += $points;
            $profile->rank_level = max(
                $profile->rank_level,                   // FR-06.4: rank never falls
                StudentProfile::rankFor($profile->total_points)
            );
            $profile->save();

            return $points;
        });
    }

    /** FR-04.3: the experiment's points, once only, on the first pass at 80 or above. */
    public function awardExperimentPointsOnce(User $user, int $experimentId, int $points): int
    {
        return $this->awardPointsOnce($user, $points, 'experiment', $experimentId);
    }

    /**
     * Points for something that pays only once. The check and the award happen under
     * one lock, so submissions sent at the same moment cannot each be paid.
     */
    public function awardPointsOnce(User $user, int $points, string $sourceType, int $sourceId): int
    {
        return $this->withProfile($user, function () use ($user, $points, $sourceType, $sourceId) {
            $already = Reward::where('user_id', $user->id)
                ->where('reward_type', 'points')
                ->where('source_type', $sourceType)
                ->where('source_id', $sourceId)
                ->exists();

            return $already ? 0 : $this->awardPoints($user, $points, $sourceType, $sourceId);
        });
    }

    /**
     * Runs $work while holding this student's profile row, so two requests never add
     * to the same old total (FR-06.4: a lost addition is a loss of points). The row is
     * made before the transaction starts, so the reads inside it see what the request
     * that held the lock before this one wrote.
     */
    private function withProfile(User $user, \Closure $work): int
    {
        StudentProfile::firstOrCreate(['user_id' => $user->id]);

        return DB::transaction(fn () => $work(
            StudentProfile::where('user_id', $user->id)->lockForUpdate()->firstOrFail()
        ));
    }

    /** FR-06.3: returns false when the student already holds the badge. */
    public function awardBadge(User $user, string $badgeCode): bool
    {
        $exists = Reward::where('user_id', $user->id)->where('badge_code', $badgeCode)->exists();

        if ($exists) {
            return false;
        }

        try {
            Reward::create([
                'user_id' => $user->id,
                'reward_type' => 'badge',
                'badge_code' => $badgeCode,
                'points_awarded' => 0,
                'awarded_at' => now(),
            ]);
        } catch (UniqueConstraintViolationException) {
            return false;                               // another request gave it a moment ago
        }

        return true;
    }

    /** FR-06.5: consecutive days of activity, with badges at 7, 30 and 100 (and 3, to start). */
    public function recordActivity(User $user): void
    {
        $profile = StudentProfile::firstOrCreate(['user_id' => $user->id]);
        $today = now()->toDateString();

        if ($profile->last_active_on?->toDateString() === $today) {
            return;
        }

        $wasYesterday = $profile->last_active_on?->toDateString() === now()->subDay()->toDateString();
        $profile->current_streak_days = $wasYesterday ? $profile->current_streak_days + 1 : 1;
        $profile->last_active_on = $today;
        $profile->save();

        foreach (Badges::STREAKS as $milestone) {
            if ($profile->current_streak_days === $milestone) {
                $this->awardBadge($user, "streak_{$milestone}_days");
            }
        }
    }
}
