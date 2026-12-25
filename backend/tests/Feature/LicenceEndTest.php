<?php

namespace Tests\Feature;

use App\Models\School;
use App\Models\StudentProfile;
use App\Models\User;
use App\Notifications\LicenceEndingNotification;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

/** Licensing, decided 24 Dec 2026: the system stops after the last day, with reminders before. */
class LicenceEndTest extends TestCase
{
    use RefreshDatabase;

    private School $school;

    protected function setUp(): void
    {
        parent::setUp();

        $this->school = School::create([
            'name' => 'Test School', 'district' => 'Gujrat', 'board' => 'punjab', 'licensed_grades' => [9, 10],
            'licence_start' => '2026-01-01', 'licence_end' => '2027-03-31', 'student_cap' => 10,
        ]);
        $this->pakistanTime('2027-03-31 23:30');
    }

    private function pakistanTime(string $time): void
    {
        Carbon::setTestNow(Carbon::parse($time, 'Asia/Karachi')->utc());
        $this->app['auth']->forgetGuards();
    }

    private function person(string $role): User
    {
        $user = User::factory()->create(['school_id' => $this->school->id, 'role' => $role, 'password' => 'right-password']);
        if ($role === 'student') {
            StudentProfile::create(['user_id' => $user->id]);
        }

        return $user;
    }

    private function login(User $user, string $password = 'right-password')
    {
        return $this->postJson('/api/login', ['email' => $user->email, 'password' => $password]);
    }

    public function test_students_and_teachers_work_on_the_last_day_and_are_stopped_after_it(): void
    {
        foreach (['student', 'teacher'] as $role) {
            $this->pakistanTime('2027-03-31 23:30');
            $user = $this->person($role);
            $token = $this->login($user)->assertOk()->json('token');
            $this->withToken($token)->getJson('/api/me')->assertOk();

            // Already signed in when midnight passes in Pakistan (still 31 March in UTC).
            $this->pakistanTime('2027-04-01 00:05');
            $this->withToken($token)->getJson('/api/me')->assertStatus(401)->assertJsonPath('code', 'licence_ended');
            $this->withToken('')->login($user)->assertStatus(403)
                ->assertJsonPath('code', 'licence_ended')->assertJsonMissingPath('token');
        }
    }

    public function test_a_wrong_password_does_not_tell_that_the_licence_ended(): void
    {
        $student = $this->person('student');
        $this->pakistanTime('2027-04-01 00:05');

        $this->login($student, 'wrong')->assertStatus(422)->assertJsonMissingPath('code');
    }

    public function test_a_renewed_licence_opens_everything_again(): void
    {
        $student = $this->person('student');
        $this->pakistanTime('2027-04-01 00:05');
        $this->login($student)->assertStatus(403);

        $this->school->update(['licence_end' => '2028-03-31']);
        $this->login($student)->assertOk();
    }

    public function test_the_schools_administrator_can_still_open_the_panel_and_reads_why(): void
    {
        $admin = $this->person('administrator');
        $this->pakistanTime('2027-04-01 00:05');

        $this->actingAs($admin)->get('/admin')->assertOk()->assertSee('Your licence ended on 31 March 2027');
    }

    public function test_reminders_start_thirty_days_before(): void
    {
        $this->pakistanTime('2027-02-28 12:00');   // 31 days
        $this->assertSame([], $this->school->licenceReminders());

        $this->pakistanTime('2027-03-01 12:00');
        $this->assertStringContainsString('in 30 days, on 31 March 2027', $this->school->licenceReminders()[0]['text']);

        $admin = $this->person('administrator');
        $this->actingAs($admin)->get('/admin')->assertSee('Your licence ends in 30 days');

        // Another school, or the team, does not see it.
        $team = User::factory()->administrator()->create(['school_id' => null]);
        $this->flushSession();   // a new browser
        $this->actingAs($team)->get('/admin')->assertOk()->assertDontSee('Your licence ends');
    }

    public function test_the_number_of_students_is_shown_before_the_limit_is_reached(): void
    {
        $this->school->update(['licence_end' => '2028-03-31']);
        User::factory()->count(8)->create(['school_id' => $this->school->id]);
        $this->assertSame([], $this->school->licenceReminders());

        User::factory()->create(['school_id' => $this->school->id]);
        $this->assertSame([['urgent' => false, 'text' => 'You have 9 active students. Your licence allows 10.']], $this->school->licenceReminders());

        User::factory()->create(['school_id' => $this->school->id]);
        $this->assertTrue($this->school->licenceReminders()[0]['urgent']);
        $this->assertStringContainsString('No more can be added', $this->school->licenceReminders()[0]['text']);

        $this->school->update(['student_cap' => 0]);   // 0 means no limit
        $this->assertSame([], $this->school->licenceReminders());
    }

    public function test_administrators_are_emailed_thirty_seven_and_one_days_before(): void
    {
        Notification::fake();
        $admin = $this->person('administrator');
        $teacher = $this->person('teacher');

        foreach (['2027-03-01', '2027-03-02', '2027-03-24', '2027-03-30', '2027-03-31', '2027-04-02'] as $day) {
            $this->pakistanTime("$day 09:00");
            $this->artisan('licence:remind')->assertSuccessful();
        }

        Notification::assertSentToTimes($admin, LicenceEndingNotification::class, 3);
        Notification::assertNotSentTo($teacher, LicenceEndingNotification::class);
        $this->assertStringContainsString('31 March 2027', (string) (new LicenceEndingNotification)->toMail($admin)->render());
    }
}
