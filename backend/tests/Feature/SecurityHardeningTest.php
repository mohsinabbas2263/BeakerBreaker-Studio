<?php

namespace Tests\Feature;

use App\Filament\Resources\SchoolClassResource\Pages\ManageSchoolClasses;
use App\Models\AuditLog;
use App\Models\Experiment;
use App\Models\ExperimentSession;
use App\Models\ExperimentStep;
use App\Models\School;
use App\Models\SchoolClass;
use App\Models\StepAction;
use App\Models\User;
use App\Notifications\ResetPasswordNotification;
use App\Support\AttemptTicket;
use Database\Seeders\DatabaseSeeder;
use Database\Seeders\DemoSchoolSeeder;
use Database\Seeders\SafetyTierQuestionSeeder;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Livewire\Livewire;
use App\Support\LoginThrottle;
use Illuminate\Support\Facades\RateLimiter;
use Tests\Concerns\AnswersAttempts;
use Tests\Concerns\MakesLicensedStudents;
use Tests\TestCase;

/** Each test here is a weakness found in the security review of Dec 2026 (docs/security-review.md). */
class SecurityHardeningTest extends TestCase
{
    use AnswersAttempts, MakesLicensedStudents, RefreshDatabase;

    private function tryLogin(string $email, string $password, string $ip = '10.0.0.1'): int
    {
        return $this->withServerVariables(['REMOTE_ADDR' => $ip])
            ->postJson('/api/login', compact('email', 'password'))->status();
    }

    // ---- sign-in (FR-01.4) ---------------------------------------------------

    public function test_signing_in_to_ones_own_account_does_not_reset_guesses_at_another(): void
    {
        $victim = User::factory()->create();
        $attacker = User::factory()->create();

        for ($i = 0; $i < 4; $i++) {
            $this->assertSame(422, $this->tryLogin($victim->email, "guess{$i}"));
        }
        $this->assertSame(200, $this->tryLogin($attacker->email, 'password'));

        $this->assertSame(422, $this->tryLogin($victim->email, 'guess4'));
        $this->assertSame(429, $this->tryLogin($victim->email, 'guess5'));
    }

    /** A whole school often has one internet address: only the account guessed at is locked. */
    public function test_one_students_wrong_passwords_do_not_lock_out_the_school(): void
    {
        $student = User::factory()->create();
        $classmate = User::factory()->create();

        for ($i = 0; $i < 5; $i++) {
            $this->tryLogin($student->email, "wrong{$i}");
        }

        $this->assertSame(429, $this->tryLogin($student->email, 'password'));
        $this->assertSame(200, $this->tryLogin($classmate->email, 'password'));

        $this->travel(16)->minutes();
        $this->assertSame(200, $this->tryLogin($student->email, 'password'));
    }

    /** One common password tried on every student: no account reaches five, the address does. */
    public function test_one_address_cannot_try_a_password_on_every_account(): void
    {
        for ($i = 0; $i < 100; $i++) {
            (new LoginThrottle('10.0.0.1', "student{$i}@school.test"))->failed();
        }

        $someone = User::factory()->create();
        $this->assertSame(429, $this->tryLogin($someone->email, 'password'));
        $this->assertSame(200, $this->tryLogin($someone->email, 'password', '10.0.0.2'));
    }

    /** MySQL finds an account by other spellings of its email. They all count as that account. */
    public function test_another_spelling_of_the_email_brings_no_new_guesses(): void
    {
        $student = User::factory()->create(['email' => 'ali@school.test']);

        foreach (['ali@school.test', 'ALI@school.test', 'áli@school.test'] as $spelling) {
            if (User::where('email', $spelling)->value('id') !== $student->id) {
                continue;   // this database does not find it, so it opens nothing
            }
            for ($i = 0; $i < 5; $i++) {
                (new LoginThrottle('10.0.0.1', $spelling))->failed();
            }
            $this->assertSame(429, $this->tryLogin($spelling, 'password'));
            $this->assertSame(429, $this->tryLogin('ali@school.test', 'password'));
            RateLimiter::clear("login-both:10.0.0.1:id-{$student->id}");
            RateLimiter::clear("login-account:id-{$student->id}");
        }
    }

    public function test_a_student_who_mistypes_and_then_signs_in_leaves_no_failures_behind(): void
    {
        $student = User::factory()->create();

        for ($round = 0; $round < 3; $round++) {
            $this->tryLogin($student->email, 'typo');
            $this->tryLogin($student->email, 'typo again');
            $this->assertSame(200, $this->tryLogin($student->email, 'password'));
        }
    }

    public function test_one_account_cannot_be_guessed_at_from_many_addresses(): void
    {
        $victim = User::factory()->create();

        for ($i = 0; $i < 20; $i++) {
            $this->assertSame(422, $this->tryLogin($victim->email, "guess{$i}", "10.0.1.{$i}"));
        }

        $this->assertSame(429, $this->tryLogin($victim->email, 'password', '10.0.2.1'));
        $this->assertSame(200, $this->tryLogin(User::factory()->create()->email, 'password', '10.0.2.1'));
    }

    /** FR-01.3: queued, so the answer takes no longer for an address that has an account. */
    public function test_the_reset_email_is_queued_and_its_token_encrypted_while_it_waits(): void
    {
        $this->assertInstanceOf(ShouldQueue::class, new ResetPasswordNotification('t'));
        $this->assertInstanceOf(ShouldBeEncrypted::class, new ResetPasswordNotification('t'));
    }

    // ---- once only (FR-04.3, FR-02.8) ------------------------------------------

    public function test_an_attempt_can_be_taken_back_only_once(): void
    {
        cache()->put('k', ['x' => 1], 60);

        $this->assertSame(['x' => 1], AttemptTicket::take('k', 60));
        cache()->put('k', ['x' => 1], 60);   // as a second request, reading before the first deleted it, would see
        $this->assertNull(AttemptTicket::take('k', 60));
    }

    public function test_a_certificate_issue_is_audited_once(): void
    {
        $this->seed(SafetyTierQuestionSeeder::class);
        $this->actingAs(User::factory()->create(), 'sanctum');

        foreach ([1, 2, 3, 4, 4] as $tier) {
            $this->answerSafetyTier($tier)->assertOk()->assertJsonPath('passed', true);
        }

        $this->assertSame(1, AuditLog::where('action_type', 'certificate.issued')->count());   // FR-10.8
        $this->assertDatabaseCount('certificates', 1);
        $this->assertDatabaseHas('student_profiles', ['total_points' => 400]);
    }

    // ---- input (SR-07) -----------------------------------------------------------

    /** @return array{0: User, 1: ExperimentSession, 2: ExperimentStep} */
    private function openMeasureStep(): array
    {
        $student = $this->enrolledStudent();
        $experiment = Experiment::factory()->create(['grade_level' => 9, 'board' => 'both']);
        $step = ExperimentStep::create([
            'experiment_id' => $experiment->id, 'step_order' => 1, 'title' => 'Measure', 'kind' => 'measure',
            'config' => ['target' => 5, 'tolerance' => 0.1], 'instruction_text' => 'x', 'preauthored_guidance' => 'y',
        ]);
        $session = ExperimentSession::create([
            'user_id' => $student->id, 'experiment_id' => $experiment->id, 'presentation_mode' => 'standard',
            'started_at' => now(), 'steps_completed' => 0, 'completed_step_ids' => [],
        ]);
        $this->actingAs($student, 'sanctum');

        return [$student, $session, $step];
    }

    public function test_a_move_stores_only_the_fields_its_step_asks_for(): void
    {
        [, $session, $step] = $this->openMeasureStep();

        $this->postJson("/api/sessions/{$session->id}/steps/{$step->id}/actions", [
            'action' => ['value' => 1, 'junk' => str_repeat('A', 50_000)],
        ])->assertOk();

        $this->assertSame(['value' => 1], StepAction::firstOrFail()->action);
    }

    public function test_an_infinite_reading_is_refused_and_does_not_crash(): void
    {
        [, $session, $step] = $this->openMeasureStep();

        foreach (['1e999', '-1e999', '"1e999"', '2000000'] as $value) {
            $this->call('POST', "/api/sessions/{$session->id}/steps/{$step->id}/actions", server: [
                'CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json',
            ], content: '{"action":{"value":'.$value.'}}')->assertStatus(422);
        }

        $this->assertDatabaseCount('step_actions', 0);
    }

    public function test_malformed_addresses_and_tokens_are_refused_cleanly(): void
    {
        $this->actingAs($this->enrolledStudent(), 'sanctum');

        $this->postJson('/api/safety/tiers/99999999999999999999/start')->assertNotFound();
        $this->postJson('/api/push/register', ['device_token' => str_repeat('x', 256), 'platform' => 'android'])->assertStatus(422);
    }

    // ---- who may reach what (SR-04, FR-09.1, FR-10.4) ------------------------------

    /** FR-10.4 says "with immediate effect": that includes a run already open. */
    public function test_turning_an_experiment_off_stops_a_run_that_is_already_open(): void
    {
        [$student, $session, $step] = $this->openMeasureStep();
        $student->profile->schoolClass->disabledExperiments()->attach($session->experiment_id);

        $this->postJson("/api/sessions/{$session->id}/steps/{$step->id}/actions", ['action' => ['value' => 5]])
            ->assertForbidden()->assertJsonPath('code', 'disabled_for_class');
        $this->postJson("/api/sessions/{$session->id}/steps", ['step_id' => $step->id])
            ->assertForbidden()->assertJsonPath('code', 'disabled_for_class');
    }

    public function test_a_teacher_who_changes_school_loses_the_old_schools_classes(): void
    {
        $student = $this->enrolledStudent();
        $class = $student->profile->schoolClass;
        $teacher = User::factory()->teacher()->create(['school_id' => $class->school_id]);
        $class->teachers()->attach($teacher->id);

        $this->actingAs($teacher, 'sanctum')->getJson("/api/teacher/classes/{$class->id}/students")->assertOk();

        $teacher->update(['school_id' => $this->enrolledStudent()->school_id]);

        $this->getJson("/api/teacher/classes/{$class->id}/students")->assertForbidden();
        $this->assertDatabaseMissing('class_teachers', ['user_id' => $teacher->id]);
    }

    public function test_a_student_who_changes_school_leaves_the_old_class(): void
    {
        $student = $this->enrolledStudent();
        $class = $student->profile->class_id;

        $student->update(['display_name' => 'New Name']);
        $this->assertSame($class, $student->profile()->value('class_id'));

        $student->update(['school_id' => $this->enrolledStudent()->school_id]);
        $this->assertNull($student->profile()->value('class_id'));
    }

    public function test_a_class_cannot_be_moved_to_another_school(): void
    {
        $class = $this->enrolledStudent()->profile->schoolClass;
        $other = School::where('id', $this->enrolledStudent()->school_id)->firstOrFail();
        $this->actingAs(User::factory()->administrator()->create(['school_id' => null]));

        Livewire::test(ManageSchoolClasses::class)
            ->callTableAction('edit', $class, ['school_id' => $other->id, 'title' => 'Renamed'])
            ->assertHasNoTableActionErrors();

        $this->assertSame('Renamed', $class->fresh()->title);
        $this->assertNotSame($other->id, $class->fresh()->school_id);
    }

    // ---- the server itself --------------------------------------------------------

    /** The demo accounts share the password "password", and one is a team administrator. */
    public function test_a_production_server_is_never_seeded_with_the_demo_accounts(): void
    {
        $seeder = new class extends DatabaseSeeder
        {
            public array $ran = [];

            public function call($class, $silent = false, array $parameters = []): static
            {
                array_push($this->ran, ...(array) $class);

                return $this;
            }
        };

        $this->app['env'] = 'production';
        $seeder->run();
        $this->assertNotContains(DemoSchoolSeeder::class, $seeder->ran);

        $this->app['env'] = 'local';
        $seeder->run();
        $this->assertContains(DemoSchoolSeeder::class, $seeder->ran);
        $this->app['env'] = 'testing';
    }

    public function test_the_admin_panel_asks_nothing_of_other_servers(): void
    {
        $this->actingAs(User::factory()->administrator()->create());

        $page = $this->get('/admin')->assertOk();
        preg_match_all('#(?:src|href)="(https?://[^"]+)"#', $page->getContent(), $m);

        foreach ($m[1] as $address) {
            $this->assertStringStartsWith((string) url('/'), $address);
        }
        $this->assertStringContainsString("connect-src 'self'", (string) $page->headers->get('Content-Security-Policy'));
    }

    public function test_api_answers_carry_a_policy_that_loads_nothing(): void
    {
        $this->assertSame("default-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
            $this->getJson('/api/me')->headers->get('Content-Security-Policy'));
    }

    public function test_the_api_answers_401_and_422_as_json_even_when_json_is_not_asked_for(): void
    {
        // SR-03: this was an error 500, because Laravel looked for a sign-in page.
        $this->get('/api/profile')->assertStatus(401)->assertHeader('Content-Type', 'application/json');
        $this->post('/api/login', [])->assertStatus(422)->assertHeader('Content-Type', 'application/json');
    }
}
