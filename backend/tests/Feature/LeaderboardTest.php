<?php

namespace Tests\Feature;

use App\Models\SchoolClass;
use App\Models\StudentProfile;
use App\Models\User;
use App\Services\RewardService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Redis;
use Laravel\Sanctum\Sanctum;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;
use Throwable;

/**
 * FR-07.1, FR-07.2: the class leaderboard ranked in Redis, with the database behind it.
 *
 * The tests marked with a client talk to a real Redis server and are skipped where none
 * is running. The database tests always run.
 */
class LeaderboardTest extends TestCase
{
    use RefreshDatabase;

    private SchoolClass $class;

    /** @var array<string, User> */
    private array $students = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->class = SchoolClass::factory()->create();
        foreach (['amna' => 100, 'bilal' => 300, 'zara' => 200] as $name => $points) {
            $this->students[$name] = $this->student($name, $points);
        }
        Sanctum::actingAs($this->students['amna']);
    }

    private function student(string $name, int $points): User
    {
        $user = User::factory()->create(['display_name' => $name]);
        StudentProfile::create(['user_id' => $user->id, 'class_id' => $this->class->id, 'total_points' => $points]);

        return $user;
    }

    private function names(): array
    {
        return array_column($this->getJson('/api/leaderboard')->assertOk()->json('rows'), 'display_name');
    }

    private function useRedis(string $client): void
    {
        config([
            'services.leaderboard.store' => 'redis',
            'database.redis.client' => $client,
            'database.redis.leaderboard.database' => 15,
        ]);
        $this->app->forgetInstance('redis');
        Redis::clearResolvedInstances();

        try {
            Redis::connection('leaderboard')->command('flushdb');
        } catch (Throwable) {
            $this->markTestSkipped("No Redis server for the {$client} client.");
        }
    }

    public static function clients(): array
    {
        return ['predis' => ['predis'], 'phpredis' => ['phpredis']];
    }

    #[DataProvider('clients')]
    public function test_redis_ranks_the_class_and_follows_a_change_of_points(string $client): void
    {
        $this->useRedis($client);
        $this->assertSame(['bilal', 'zara', 'amna'], $this->names());

        app(RewardService::class)->awardPoints($this->students['amna'], 500, 'safety_tier', 1);

        // FR-07.2: the set already holds the new score, before anybody opens the page.
        $score = Redis::connection('leaderboard')->command('zscore', ["leaderboard:class:{$this->class->id}", (string) $this->students['amna']->id]);
        $this->assertSame(600, (int) $score);
        $this->assertSame(['amna', 'bilal', 'zara'], $this->names());
    }

    #[DataProvider('clients')]
    public function test_a_new_a_moved_and_a_suspended_student(string $client): void
    {
        $this->useRedis($client);
        $this->names();

        $this->student('new', 250);
        $this->assertSame(['bilal', 'new', 'zara', 'amna'], $this->names());

        $this->students['bilal']->profile->update(['class_id' => SchoolClass::factory()->create()->id]);
        $this->assertSame(['new', 'zara', 'amna'], $this->names());

        $this->students['zara']->update(['status' => 'suspended']);
        $this->assertSame(['new', 'amna'], $this->names());
    }

    #[DataProvider('clients')]
    public function test_a_set_that_disagrees_with_the_database_is_built_again(string $client): void
    {
        $this->useRedis($client);
        $this->names();

        // Changed behind the application's back, as a restored backup would.
        DB::table('student_profiles')->where('user_id', $this->students['amna']->id)->update(['total_points' => 900]);

        $this->assertSame(['amna', 'bilal', 'zara'], $this->names());
    }

    #[DataProvider('clients')]
    public function test_equal_points_rank_as_they_do_in_the_database(string $client): void
    {
        $this->student('late', 300);
        $fromDatabase = $this->names();

        $this->useRedis($client);
        $this->assertSame($fromDatabase, $this->names());
        $this->assertSame(['bilal', 'late', 'zara', 'amna'], $fromDatabase);
    }

    public function test_the_database_ranks_the_class_when_redis_is_down(): void
    {
        config([
            'services.leaderboard.store' => 'redis',
            'database.redis.leaderboard.host' => '127.0.0.1',
            'database.redis.leaderboard.port' => 1,
        ]);
        $this->app->forgetInstance('redis');
        Redis::clearResolvedInstances();

        $this->assertSame(['bilal', 'zara', 'amna'], $this->names());

        // Points are still awarded and still show.
        app(RewardService::class)->awardPoints($this->students['amna'], 500, 'safety_tier', 1);
        $this->assertSame(['amna', 'bilal', 'zara'], $this->names());
    }
}
