<?php

namespace Tests\Feature;

use App\Models\Experiment;
use App\Models\ExperimentSession;
use App\Models\User;
use Database\Seeders\ExperimentSeeder;
use Database\Seeders\GameExperimentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** FR-03.1: at least thirty Class 9 and 10 experiments, eight of them from the boards' practical lists. */
class BoardPracticalExperimentsTest extends TestCase
{
    use RefreshDatabase;

    private function slugs(): array
    {
        return array_column(require database_path('seeders/game/notebook.php'), 'slug');
    }

    private function migration(): object
    {
        return require database_path('migrations/2026_12_29_000200_add_board_practical_experiments.php');
    }

    public function test_classes_nine_and_ten_have_thirty_experiments(): void
    {
        $this->seed([ExperimentSeeder::class, GameExperimentSeeder::class]);
        $ours = fn (string $board) => Experiment::where('is_published', true)->whereIn('grade_level', [9, 10])
            ->when($board !== '', fn ($q) => $q->whereIn('board', [$board, 'both']))->count();

        $this->assertSame(30, $ours(''));
        $this->assertSame(17, $ours('punjab'));
        $this->assertSame(24, $ours('federal'));
    }

    public function test_the_migration_fills_a_database_in_use_and_leaves_the_rest_alone(): void
    {
        $this->seed([ExperimentSeeder::class, GameExperimentSeeder::class]);
        Experiment::whereIn('slug', $this->slugs())->get()->each->delete();
        $this->assertSame(36, Experiment::where('is_published', true)->count());

        // Something a school changed and something a student did.
        $litmus = Experiment::where('slug', 'p9-litmus-household')->first();
        $litmus->update(['title' => 'Edited by the school']);
        ExperimentSession::create(['user_id' => User::factory()->create()->id, 'experiment_id' => $litmus->id, 'presentation_mode' => 'standard', 'started_at' => now()]);

        $this->migration()->up();
        $this->migration()->up();

        $this->assertSame(44, Experiment::where('is_published', true)->count());
        $this->assertSame('Edited by the school', $litmus->fresh()->title);
        $this->assertSame(1, ExperimentSession::count());

        foreach (Experiment::whereIn('slug', $this->slugs())->withCount(['steps', 'quizQuestions'])->get() as $e) {
            $this->assertSame(10, $e->quiz_questions_count, $e->slug);
            $this->assertGreaterThanOrEqual(6, $e->steps_count, $e->slug);
        }

        $this->migration()->down();
        $this->assertSame(36, Experiment::where('is_published', true)->count());
        $this->assertSame(1, ExperimentSession::count());
    }

    public function test_the_migration_does_nothing_on_an_empty_database(): void
    {
        $this->migration()->up();
        $this->assertSame(0, Experiment::count());
    }

    /** The right answer is not always the same letter. */
    public function test_answers_are_spread_over_the_options(): void
    {
        $keys = collect(require database_path('seeders/game/notebook.php'))
            ->flatMap(fn ($e) => collect($e['steps'])->where('kind', 'observe')->pluck('config.correct'))->countBy();

        $this->assertCount(4, $keys);
    }
}
