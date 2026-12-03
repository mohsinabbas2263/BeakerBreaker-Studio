<?php

namespace Tests\Feature;

use App\Models\Experiment;
use App\Models\ExperimentStep;
use App\Services\GuidanceService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Tests\TestCase;

/**
 * FR-03.7 and NFR-06: Ask AI sends the student's question to the AI service, and
 * every fall back to the pre-authored line is logged with its reason and never cached.
 * (UI test report, 30 Nov 2026, bug 2: the answer was always the lab notes.)
 */
class GuidanceFallbackTest extends TestCase
{
    use RefreshDatabase;

    private function step(): ExperimentStep
    {
        return ExperimentStep::create([
            'experiment_id' => Experiment::factory()->create()->id,
            'step_order' => 2,
            'title' => 'Hold a dry test tube',
            'instruction_text' => 'Hold a dry test tube in the holder.',
            'preauthored_guidance' => 'A test tube is heated in a holder, never held in your fingers.',
        ]);
    }

    private function aiAnswers(string $text): void
    {
        Http::fake(['*' => Http::response([
            'candidates' => [['content' => ['parts' => [['text' => $text]]]]],
        ])]);
    }

    public function test_the_students_question_reaches_the_ai_and_its_answer_comes_back(): void
    {
        config(['services.gemini.key' => 'test-key']);
        $this->aiAnswers('Water in the tube would mix with the crystals.');

        $result = app(GuidanceService::class)->forStep($this->step(), 'Why must the test tube be dry?');

        $this->assertSame('ai', $result['source']);
        $this->assertSame('Water in the tube would mix with the crystals.', $result['text']);
        Http::assertSent(fn (HttpRequest $request) => str_contains(
            json_encode($request->data()),
            'Why must the test tube be dry?'
        ));
    }

    public function test_a_missing_key_falls_back_and_is_logged(): void
    {
        config(['services.gemini.key' => null]);
        Log::spy();
        $step = $this->step();

        $result = app(GuidanceService::class)->forStep($step, 'Why must the test tube be dry?');

        $this->assertSame('preauthored', $result['source']);
        $this->assertSame('no_key', $result['reason']);
        Log::shouldHaveReceived('warning')->once()->withArgs(
            fn (string $message, array $context) => $context['reason'] === 'no_key'
                && $context['step_id'] === $step->id
        );
    }

    public function test_a_refused_request_falls_back_and_logs_the_status_without_the_key(): void
    {
        config(['services.gemini.key' => 'test-key']);
        Http::fake(['*' => Http::response(['error' => ['message' => 'API key not valid: test-key']], 400)]);
        Log::spy();

        $result = app(GuidanceService::class)->forStep($this->step(), 'Why?');

        $this->assertSame('preauthored', $result['source']);
        $this->assertSame('empty_response', $result['reason']);
        Log::shouldHaveReceived('warning')->once()->withArgs(
            fn (string $message, array $context) => $context['reason'] === 'empty_response'
                && $context['status'] === 400
                && ! str_contains($context['error'], 'test-key')
        );
    }

    public function test_a_fall_back_is_never_cached_but_an_ai_answer_is(): void
    {
        $step = $this->step();

        config(['services.gemini.key' => null]);
        $this->assertSame('preauthored', app(GuidanceService::class)->forStep($step)['source']);

        // The key arrives: the very next request reaches the AI, not a day-old fall back.
        config(['services.gemini.key' => 'test-key']);
        $this->aiAnswers('Hold the tube with the holder near its mouth.');
        $this->assertSame('ai', app(GuidanceService::class)->forStep($step)['source']);

        // FR-03.7: the AI opener is cached, so the next student is served without a call.
        $this->assertSame('ai', app(GuidanceService::class)->forStep($step)['source']);
        Http::assertSentCount(1);
    }
}
