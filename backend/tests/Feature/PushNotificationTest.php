<?php

namespace Tests\Feature;

use App\Models\FcmToken;
use App\Models\Notification;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * FR-09.6: a new notification reaches the student's phone through FCM HTTP v1,
 * and nothing is sent at all until FCM is set up.
 */
class PushNotificationTest extends TestCase
{
    use RefreshDatabase;

    private string $publicKey;

    private function configureFcm(): void
    {
        $key = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
        openssl_pkey_export($key, $privateKey);
        $this->publicKey = openssl_pkey_get_details($key)['key'];

        config([
            'services.fcm.project_id' => 'bb-test',
            // The JSON itself, as a host that only takes environment variables would hold it.
            'services.fcm.credentials' => json_encode([
                'type' => 'service_account',
                'client_email' => 'push@bb-test.iam.gserviceaccount.com',
                'private_key' => $privateKey,
            ]),
        ]);
    }

    private function fakeGoogle(int $sendStatus = 200, array $sendBody = ['name' => 'projects/bb-test/messages/1']): void
    {
        Http::fake([
            'oauth2.googleapis.com/*' => Http::response(['access_token' => 'ya29.test', 'expires_in' => 3599]),
            'fcm.googleapis.com/*' => Http::response($sendBody, $sendStatus),
        ]);
    }

    private function studentWithPhone(string $token = 'device-token-1', string $platform = 'android'): User
    {
        $student = User::factory()->create();
        FcmToken::create(['user_id' => $student->id, 'device_token' => $token, 'platform' => $platform]);

        return $student;
    }

    private function notify(User $student): Notification
    {
        return Notification::create([
            'user_id' => $student->id,
            'notification_type' => 'task',
            'subject' => 'New task: Heating copper sulphate',
            'body' => 'Due Friday 5 pm.',
            'created_at' => now(),
        ]);
    }

    public function test_nothing_is_sent_until_fcm_is_set_up(): void
    {
        config(['services.fcm.project_id' => null, 'services.fcm.credentials' => null]);
        Http::fake();

        $this->notify($this->studentWithPhone());

        Http::assertNothingSent();
        $this->assertDatabaseCount('notifications', 1);   // the inbox still has it
    }

    public function test_a_new_notification_is_pushed_to_the_students_phone(): void
    {
        $this->configureFcm();
        $this->fakeGoogle();
        $student = $this->studentWithPhone();

        $notification = $this->notify($student);

        Http::assertSent(function (HttpRequest $request) use ($notification) {
            $message = $request['message'] ?? [];

            return $request->url() === 'https://fcm.googleapis.com/v1/projects/bb-test/messages:send'
                && $request->hasHeader('Authorization', 'Bearer ya29.test')
                && $message['token'] === 'device-token-1'
                && $message['notification']['title'] === 'New task: Heating copper sulphate'
                && $message['data']['notification_id'] === (string) $notification->id
                && $message['data']['type'] === 'task';
        });
    }

    public function test_the_access_token_comes_from_a_jwt_signed_by_the_service_account(): void
    {
        $this->configureFcm();
        $this->fakeGoogle();

        $this->notify($this->studentWithPhone());

        Http::assertSent(function (HttpRequest $request) {
            if ($request->url() !== 'https://oauth2.googleapis.com/token') {
                return false;
            }

            [$header, $claims, $signature] = explode('.', $request['assertion']);
            $decode = fn (string $part) => base64_decode(strtr($part, '-_', '+/'));
            $body = json_decode($decode($claims), true);

            return $request['grant_type'] === 'urn:ietf:params:oauth:grant-type:jwt-bearer'
                && $body['iss'] === 'push@bb-test.iam.gserviceaccount.com'
                && $body['scope'] === 'https://www.googleapis.com/auth/firebase.messaging'
                && $body['exp'] - $body['iat'] === 3600
                && openssl_verify("{$header}.{$claims}", $decode($signature), $this->publicKey, OPENSSL_ALGO_SHA256) === 1;
        });
    }

    public function test_a_token_fcm_no_longer_knows_is_forgotten(): void
    {
        $this->configureFcm();
        $this->fakeGoogle(404, ['error' => ['status' => 'NOT_FOUND', 'details' => [['errorCode' => 'UNREGISTERED']]]]);
        $student = $this->studentWithPhone();

        $this->notify($student);

        $this->assertDatabaseMissing('fcm_tokens', ['device_token' => 'device-token-1']);
        $this->assertDatabaseCount('notifications', 1);
    }

    public function test_another_refusal_keeps_the_token(): void
    {
        $this->configureFcm();
        $this->fakeGoogle(500, ['error' => ['message' => 'Internal error']]);

        $this->notify($this->studentWithPhone());

        $this->assertDatabaseHas('fcm_tokens', ['device_token' => 'device-token-1']);
    }

    public function test_a_web_subscription_is_not_sent_to_fcm(): void
    {
        $this->configureFcm();
        $this->fakeGoogle();

        $this->notify($this->studentWithPhone('{"endpoint":"https://push.example"}', 'web'));

        Http::assertNotSent(fn (HttpRequest $request) => str_contains($request->url(), 'fcm.googleapis.com'));
    }

    public function test_a_teacher_broadcast_pushes_to_every_student_in_the_class(): void
    {
        $this->configureFcm();
        $this->fakeGoogle();

        $teacher = User::factory()->teacher()->create();
        $class = \App\Models\SchoolClass::create(['title' => 'Class 10-A', 'grade_level' => 10, 'academic_year' => '2026-2027']);
        $class->teachers()->attach($teacher->id);

        foreach (['phone-a', 'phone-b'] as $token) {
            $student = $this->studentWithPhone($token);
            \App\Models\StudentProfile::create(['user_id' => $student->id, 'class_id' => $class->id]);
        }

        $this->actingAs($teacher, 'sanctum')->postJson('/api/teacher/broadcast', [
            'class_id' => $class->id,
            'notification_type' => 'safety_alert',
            'subject' => 'Goggles on',
            'body' => 'Wear goggles for every heating step.',
        ])->assertOk()->assertJsonPath('sent', 2);

        foreach (['phone-a', 'phone-b'] as $token) {
            Http::assertSent(fn (HttpRequest $request) => ($request['message']['token'] ?? null) === $token);
        }
    }

    public function test_the_app_registers_its_token(): void
    {
        $student = User::factory()->create();

        $this->actingAs($student, 'sanctum')
            ->postJson('/api/push/register', ['device_token' => 'fresh-token', 'platform' => 'android'])
            ->assertOk();

        $this->assertDatabaseHas('fcm_tokens', ['user_id' => $student->id, 'device_token' => 'fresh-token']);
    }
}
