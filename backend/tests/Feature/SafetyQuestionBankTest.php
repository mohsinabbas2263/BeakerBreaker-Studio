<?php

namespace Tests\Feature;

use App\Models\SafetyTierQuestion;
use App\Services\SafetyCertificationService;
use Database\Seeders\SafetyTierQuestionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** FR-02.4: each attempt is a random draw from a bank larger than the attempt. */
class SafetyQuestionBankTest extends TestCase
{
    use RefreshDatabase;

    private function growth(): object
    {
        return require database_path('migrations/2026_12_29_000100_grow_safety_question_banks.php');
    }

    public function test_every_tier_has_twenty_well_formed_questions(): void
    {
        $this->seed(SafetyTierQuestionSeeder::class);

        foreach (array_keys(SafetyTierQuestion::TIERS) as $tier) {
            $bank = SafetyTierQuestion::where('tier_number', $tier)->get();

            $this->assertCount(20, $bank, "tier {$tier}");
            $this->assertCount(20, $bank->pluck('prompt')->unique());

            foreach ($bank as $q) {
                $this->assertCount(4, $q->options, $q->prompt);
                $this->assertCount(4, array_unique($q->options), $q->prompt);
                $this->assertArrayHasKey($q->correct_option, $q->options, $q->prompt);
                $this->assertNotEmpty($q->explanation, $q->prompt);
            }
            // The right answer is not always in the same place.
            $this->assertCount(4, $bank->pluck('correct_option')->unique());
        }
    }

    public function test_two_attempts_ask_different_questions(): void
    {
        $this->seed(SafetyTierQuestionSeeder::class);
        $service = app(SafetyCertificationService::class);

        $draws = collect(range(1, 6))->map(fn () => $service->drawQuestions(1)->pluck('id')->sort()->values()->all());

        $draws->each(fn (array $ids) => $this->assertCount(SafetyCertificationService::QUESTIONS_PER_ATTEMPT, array_unique($ids)));
        $this->assertGreaterThan(1, $draws->unique(fn (array $ids) => implode(',', $ids))->count());
    }

    public function test_a_database_in_use_gains_the_questions_once_and_keeps_its_own(): void
    {
        $mine = SafetyTierQuestion::factory()->create(['tier_number' => 1, 'prompt' => 'Written in the panel']);

        $this->growth()->up();
        $this->growth()->up();

        $this->assertSame(41, SafetyTierQuestion::count());
        $this->assertTrue($mine->fresh()->is($mine));
        $this->assertIsArray(SafetyTierQuestion::where('tier_number', 4)->first()->options);
    }

    public function test_an_empty_database_is_left_to_the_seeder(): void
    {
        $this->growth()->up();

        $this->assertSame(0, SafetyTierQuestion::count());
    }
}
