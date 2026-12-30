<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\School;
use App\Models\User;
use App\Services\ClockGuard;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/** Licensing on a school's own computer: turning the clock back does not help. */
class ClockGuardTest extends TestCase
{
    use RefreshDatabase;

    private School $school;

    protected function setUp(): void
    {
        parent::setUp();

        Http::preventStrayRequests();
        config(['services.clock.guard' => true]);
        $this->clock('2027-03-20 08:00');
        $this->school = School::create([
            'name' => 'Test School', 'district' => 'Gujrat', 'board' => 'punjab', 'licensed_grades' => [9],
            'licence_start' => '2026-01-01', 'licence_end' => '2027-03-31', 'student_cap' => 0,
        ]);
    }

    private function clock(string $utc): void
    {
        Carbon::setTestNow(Carbon::parse($utc, 'UTC'));
        $this->app['auth']->forgetGuards();
    }

    private function person(string $role): User
    {
        return User::factory()->create(['school_id' => $this->school->id, 'role' => $role, 'password' => 'right-password']);
    }

    private function login(User $user)
    {
        return $this->withToken('')->postJson('/api/login', ['email' => $user->email, 'password' => 'right-password']);
    }

    private function internetSays(string $utc): void
    {
        Http::fake(['*' => Http::response('', 204, ['Date' => Carbon::parse($utc, 'UTC')->toRfc7231String()])]);
    }

    public function test_turning_the_clock_back_after_the_licence_ended_stops_students_and_teachers(): void
    {
        foreach (['student', 'teacher'] as $role) {
            $user = $this->person($role);

            $this->clock('2027-04-02 08:00');
            $this->login($user)->assertStatus(403)->assertJsonPath('code', 'licence_ended');

            $this->clock('2027-03-25 08:00');
            $this->login($user)->assertStatus(403)->assertJsonPath('code', 'clock_wrong')->assertJsonMissingPath('token');
        }
    }

    public function test_those_signed_in_are_stopped_and_go_on_when_the_clock_is_right_again(): void
    {
        $student = $this->person('student');
        $token = $this->login($student)->assertOk()->json('token');

        $this->clock('2027-03-18 07:00');
        $this->withToken($token)->getJson('/api/me')->assertStatus(401)->assertJsonPath('code', 'clock_wrong');

        $this->clock('2027-03-20 08:30');
        $this->withToken($token)->getJson('/api/me')->assertOk();
    }

    public function test_a_small_correction_stops_nobody_and_wins_no_time(): void
    {
        $student = $this->person('student');
        $this->login($student)->assertOk();

        $this->clock('2027-03-19 09:00');   // 23 hours back
        $this->login($student)->assertOk();
        $this->assertSame('2027-03-20 08:00:00', app(ClockGuard::class)->latestSeen()->toDateTimeString());

        $this->clock('2027-03-19 07:59');   // the same steps again do not add up
        $this->login($student)->assertStatus(403);
    }

    public function test_the_administrator_reads_what_is_wrong(): void
    {
        app(ClockGuard::class)->turnedBack();
        $this->clock('2027-03-01 08:00');

        $this->actingAs($this->person('administrator'))->get('/admin')->assertOk()
            ->assertSee('The date on this computer is wrong: it says 1 March 2027');
    }

    public function test_emptying_the_table_does_not_help(): void
    {
        $this->clock('2027-04-02 08:00');
        AuditLog::record(null, 'something', 'x');
        app(ClockGuard::class)->turnedBack();
        DB::table('server_clock')->delete();

        $this->clock('2027-03-25 08:00');
        $this->assertTrue(app(ClockGuard::class)->turnedBack());
    }

    public function test_the_real_time_finds_a_clock_that_was_wrong_from_the_start(): void
    {
        $this->internetSays('2027-05-01 08:00');
        $this->artisan('clock:check')->assertFailed();
        $this->login($this->person('student'))->assertJsonPath('code', 'clock_wrong');

        $this->clock('2027-05-01 08:01');
        $this->artisan('clock:check')->assertSuccessful();
    }

    public function test_the_real_time_repairs_a_clock_that_was_once_far_ahead(): void
    {
        $this->clock('2099-01-01 08:00');
        app(ClockGuard::class)->turnedBack();
        $this->clock('2027-03-20 09:00');
        $this->assertTrue(app(ClockGuard::class)->turnedBack());

        $this->internetSays('2027-03-20 09:00');
        $this->artisan('clock:check')->assertSuccessful();
        $this->login($this->person('student'))->assertOk();
    }

    public function test_a_clock_that_is_ahead_is_not_trusted_and_stops_nobody(): void
    {
        $this->internetSays('2027-03-01 08:00');
        $this->assertSame('ahead', app(ClockGuard::class)->checkWithInternet());
        $this->assertFalse(app(ClockGuard::class)->turnedBack());
    }

    public function test_without_internet_nothing_changes(): void
    {
        Http::fake(fn () => throw new ConnectionException('offline'));
        $this->artisan('clock:check')->expectsOutputToContain('offline')->assertSuccessful();
        $this->login($this->person('student'))->assertOk();
    }

    public function test_in_the_cloud_the_check_is_off(): void
    {
        app(ClockGuard::class)->turnedBack();
        config(['services.clock.guard' => false]);
        $this->clock('2027-03-01 08:00');

        $this->assertFalse(app(ClockGuard::class)->turnedBack());
        $this->artisan('clock:check')->assertSuccessful();
        Http::assertNothingSent();
    }
}
