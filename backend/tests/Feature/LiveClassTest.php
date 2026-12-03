<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\SchoolClass;
use App\Models\StudentProfile;
use App\Models\User;
use App\Services\RewardService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * FR-09.3: the teacher's class view hears about a change within seconds, through
 * Pusher; FR-09.1: only a teacher assigned to the class may listen.
 */
class LiveClassTest extends TestCase
{
    use RefreshDatabase;

    private User $teacher;

    private SchoolClass $class;

    protected function setUp(): void
    {
        parent::setUp();

        $this->teacher = User::factory()->teacher()->create();
        $this->class = SchoolClass::create(['title' => 'Class 10-A', 'grade_level' => 10, 'academic_year' => '2026-2027']);
        $this->class->teachers()->attach($this->teacher->id);
    }

    private function configurePusher(): void
    {
        config([
            'services.pusher.app_id' => '1234',
            'services.pusher.key' => 'pusher-key',
            'services.pusher.secret' => 'pusher-secret',
            'services.pusher.cluster' => 'ap2',
        ]);
    }

    private function student(): User
    {
        $student = User::factory()->create();
        StudentProfile::create(['user_id' => $student->id, 'class_id' => $this->class->id]);

        return $student;
    }

    private function askToListen(User $user, int $classId)
    {
        return $this->actingAs($user, 'sanctum')->postJson('/api/teacher/live/auth', [
            'socket_id' => '123.456',
            'channel_name' => "private-class.{$classId}",
        ]);
    }

    public function test_the_assigned_teacher_gets_the_signature_pusher_expects(): void
    {
        $this->configurePusher();

        $expected = 'pusher-key:'.hash_hmac('sha256', "123.456:private-class.{$this->class->id}", 'pusher-secret');

        $this->askToListen($this->teacher, $this->class->id)
            ->assertOk()
            ->assertExactJson(['auth' => $expected]);
    }

    public function test_a_teacher_of_another_class_is_refused_and_audited(): void
    {
        $this->configurePusher();
        $other = User::factory()->teacher()->create();

        $this->askToListen($other, $this->class->id)
            ->assertForbidden()
            ->assertJsonPath('code', 'not_assigned');

        $this->assertTrue(AuditLog::where('actor_user_id', $other->id)->where('action_type', 'teacher.refused')->exists());
    }

    public function test_a_student_cannot_listen_to_a_class(): void
    {
        $this->configurePusher();

        $this->askToListen($this->student(), $this->class->id)->assertForbidden();
    }

    public function test_only_class_channels_can_be_signed(): void
    {
        $this->configurePusher();

        $this->actingAs($this->teacher, 'sanctum')->postJson('/api/teacher/live/auth', [
            'socket_id' => '123.456',
            'channel_name' => 'private-admin',
        ])->assertUnprocessable();
    }

    public function test_without_pusher_the_page_is_told_to_keep_polling(): void
    {
        $this->askToListen($this->teacher, $this->class->id)
            ->assertStatus(503)
            ->assertJsonPath('code', 'live_unavailable');
    }

    public function test_points_awarded_to_a_student_reach_the_class_channel(): void
    {
        $student = $this->student();   // made before Pusher is set up, so it sends nothing
        $this->configurePusher();
        Http::fake(['api-ap2.pusher.com/*' => Http::response([], 200)]);

        app(RewardService::class)->awardPoints($student, 100, 'safety_tier', 1);

        Http::assertSent(function (HttpRequest $request) use ($student) {
            if (! str_starts_with($request->url(), 'https://api-ap2.pusher.com/apps/1234/events?')) {
                return false;
            }

            $body = json_decode($request->body(), true);
            parse_str(parse_url($request->url(), PHP_URL_QUERY), $query);
            $signature = $query['auth_signature'];
            unset($query['auth_signature']);
            ksort($query);
            $expected = hash_hmac('sha256', "POST\n/apps/1234/events\n".http_build_query($query, '', '&', PHP_QUERY_RFC3986), 'pusher-secret');

            return $body['name'] === 'student.updated'
                && $body['channels'] === ["private-class.{$this->class->id}"]
                && json_decode($body['data'], true) === ['student_id' => $student->id]
                && $query['body_md5'] === md5($request->body())
                && hash_equals($expected, $signature);
        });
    }

    public function test_several_changes_at_once_become_one_message(): void
    {
        $student = $this->student();
        $this->configurePusher();
        Http::fake(['api-ap2.pusher.com/*' => Http::response([], 200)]);

        $rewards = app(RewardService::class);
        $rewards->awardPoints($student, 100, 'safety_tier', 1);
        $rewards->recordActivity($student);

        Http::assertSentCount(1);
    }

    public function test_nothing_is_sent_without_pusher(): void
    {
        Http::fake();
        $student = $this->student();

        app(RewardService::class)->awardPoints($student, 100, 'safety_tier', 1);

        Http::assertNothingSent();
    }
}
