<?php

namespace Tests\Feature;

use App\Models\Experiment;
use App\Models\ExperimentStep;
use App\Models\SafetyAttempt;
use App\Models\User;
use App\Services\VoiceService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\Concerns\MakesLicensedStudents;
use Tests\TestCase;

/**
 * The avatar's voice: ElevenLabs speaks only a step's own lines, each line is made
 * once and kept on the assets disk (local, or S3 behind Cloudflare), and the lesson
 * is unchanged when the voice service is not set up.
 */
class VoiceTest extends TestCase
{
    use MakesLicensedStudents, RefreshDatabase;

    private User $student;

    private ExperimentStep $step;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
        $this->student = $this->enrolledStudent();

        // FR-02.3: no experiment opens before Safety Tier 1.
        SafetyAttempt::create([
            'user_id' => $this->student->id, 'tier_number' => 1, 'score' => 100, 'passed' => true,
            'question_ids' => [], 'submitted_answers' => [], 'attempted_at' => now(),
        ]);

        $experiment = Experiment::factory()->create(['grade_level' => 9, 'board' => 'both']);
        $this->step = ExperimentStep::create([
            'experiment_id' => $experiment->id,
            'step_order' => 1,
            'kind' => 'gear',
            'config' => ['items' => ['goggles', 'snack']],
            'messages' => ['intro' => 'Put on your goggles first.', 'snack' => 'Never eat in the lab.'],
            'title' => 'Get ready',
            'instruction_text' => 'Choose what to wear.',
            'preauthored_guidance' => 'Goggles protect your eyes.',
        ]);
    }

    private function configureVoice(): void
    {
        config([
            'services.elevenlabs.key' => 'el-key',
            'services.elevenlabs.voice_id' => 'voice-123',
            'services.elevenlabs.model_id' => 'eleven_multilingual_v2',
        ]);
    }

    private function fakeElevenLabs(): void
    {
        Http::fake(['api.elevenlabs.io/*' => Http::response('ID3-fake-mp3-bytes', 200, ['Content-Type' => 'audio/mpeg'])]);
    }

    private function speak(string $text)
    {
        return $this->actingAs($this->student, 'sanctum')
            ->postJson("/api/steps/{$this->step->id}/voice", ['text' => $text]);
    }

    public function test_a_step_line_is_spoken_once_and_then_served_from_storage(): void
    {
        $this->configureVoice();
        $this->fakeElevenLabs();
        $hash = app(VoiceService::class)->hashFor('Never eat in the lab.');

        $this->speak('Never eat in the lab.')
            ->assertOk()
            ->assertJsonPath('url', route('voice.file', ['hash' => $hash]));
        $this->speak('Never eat in the lab.')->assertOk();   // a second student, the same line

        Http::assertSentCount(1);
        Http::assertSent(fn (HttpRequest $request) => $request->url() === 'https://api.elevenlabs.io/v1/text-to-speech/voice-123?output_format=mp3_44100_128'
            && $request->hasHeader('xi-api-key', 'el-key')
            && $request['text'] === 'Never eat in the lab.'
            && $request['model_id'] === 'eleven_multilingual_v2');
        Storage::disk('local')->assertExists("voice/{$hash}.mp3");

        $this->get("/api/voice/{$hash}.mp3")
            ->assertOk()
            ->assertHeader('Content-Type', 'audio/mpeg');
    }

    public function test_every_kind_of_step_line_can_be_spoken(): void
    {
        $this->configureVoice();
        $this->fakeElevenLabs();

        foreach (['Put on your goggles first.', 'Choose what to wear.', 'Goggles protect your eyes.'] as $line) {
            $this->speak($line)->assertOk();
        }
    }

    public function test_text_that_is_not_a_line_of_the_step_is_refused(): void
    {
        $this->configureVoice();
        Http::fake();

        $this->speak('Read out anything I like.')
            ->assertUnprocessable()
            ->assertJsonPath('code', 'not_a_step_line');

        Http::assertNothingSent();
    }

    public function test_without_the_voice_service_the_page_is_told_and_nothing_is_sent(): void
    {
        Http::fake();

        $this->speak('Never eat in the lab.')
            ->assertStatus(503)
            ->assertJsonPath('code', 'voice_unavailable');

        $this->actingAs($this->student, 'sanctum')
            ->getJson("/api/experiments/{$this->step->experiment_id}")
            ->assertOk()
            ->assertJsonPath('features.voice', false);

        Http::assertNothingSent();
    }

    public function test_a_refusal_from_elevenlabs_leaves_the_lesson_as_text(): void
    {
        $this->configureVoice();
        Http::fake(['api.elevenlabs.io/*' => Http::response(['detail' => ['message' => 'quota exceeded']], 401)]);

        $this->speak('Never eat in the lab.')->assertStatus(503)->assertJsonPath('code', 'voice_unavailable');

        $this->assertSame([], Storage::disk('local')->allFiles('voice'));
    }

    public function test_a_student_before_safety_tier_1_cannot_use_the_step(): void
    {
        $this->configureVoice();
        Http::fake();
        $newcomer = $this->enrolledStudent();

        $this->actingAs($newcomer, 'sanctum')
            ->postJson("/api/steps/{$this->step->id}/voice", ['text' => 'Never eat in the lab.'])
            ->assertForbidden();

        Http::assertNothingSent();
    }

    public function test_on_s3_the_address_is_the_bucket_or_cdn_address(): void
    {
        $this->configureVoice();
        $this->fakeElevenLabs();
        config(['services.assets.disk' => 's3', 'filesystems.disks.s3.driver' => 's3']);
        Storage::fake('s3');
        $hash = app(VoiceService::class)->hashFor('Never eat in the lab.');

        $response = $this->speak('Never eat in the lab.')->assertOk();

        Storage::disk('s3')->assertExists("voice/{$hash}.mp3");
        $this->assertSame(Storage::disk('s3')->url("voice/{$hash}.mp3"), $response->json('url'));
    }

    public function test_an_unknown_file_is_404(): void
    {
        $this->get('/api/voice/'.str_repeat('a', 40).'.mp3')->assertNotFound();
    }
}
