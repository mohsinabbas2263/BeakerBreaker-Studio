<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\QuizController;
use App\Models\Experiment;
use App\Models\ExperimentQuizQuestion;
use App\Models\ExperimentSession;
use App\Models\User;
use Database\Seeders\GameExperimentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\AnswersAttempts;
use Tests\Concerns\MakesLicensedStudents;
use Tests\TestCase;

/** FR-04.5: a bank of ten, six at a time, and a different six on every retry. */
class QuizBankTest extends TestCase
{
    use AnswersAttempts, MakesLicensedStudents, RefreshDatabase;

    private User $user;

    private function experiment(int $questions): Experiment
    {
        $this->user = $this->enrolledStudent();
        Sanctum::actingAs($this->user);
        $experiment = Experiment::factory()->create(['base_points' => 50]);

        for ($i = 1; $i <= $questions; $i++) {
            ExperimentQuizQuestion::create([
                'experiment_id' => $experiment->id, 'prompt' => "Question {$i}?",
                'options' => ['A', 'B', 'C', 'D'], 'correct_option' => 0, 'explanation' => 'A.',
            ]);
        }

        ExperimentSession::create([
            'user_id' => $this->user->id, 'experiment_id' => $experiment->id, 'presentation_mode' => 'standard',
            'started_at' => now(), 'completed_at' => now(),
        ]);

        return $experiment;
    }

    /** @return list<int> the questions of the attempt that was just marked, sorted */
    private function attempt(Experiment $experiment, int $pick): array
    {
        return collect($this->answerQuiz($experiment->id, fn () => $pick)->assertOk()->json('feedback'))
            ->pluck('question_id')->sort()->values()->all();
    }

    public function test_six_of_the_ten_are_shown_and_a_retry_always_changes_them(): void
    {
        $experiment = $this->experiment(10);
        $before = $this->attempt($experiment, 1);
        $this->assertCount(QuizController::QUESTIONS_PER_ATTEMPT, $before);

        $second = $this->attempt($experiment, 1);
        $this->assertCount(4, array_diff($second, $before), 'The four unseen questions come first.');
        $this->assertCount(10, array_unique([...$before, ...$second]));

        for ($i = 0, $last = $second; $i < 12; $i++, $last = $next) {
            $next = $this->attempt($experiment, 1);
            $this->assertCount(6, $next);
            $this->assertNotSame($last, $next);
        }
    }

    public function test_a_short_bank_is_shown_whole_and_five_of_six_passes(): void
    {
        $small = $this->experiment(3);
        $this->assertCount(3, $this->attempt($small, 0));

        $big = $this->experiment(10);
        $n = 0;
        $this->answerQuiz($big->id, function () use (&$n) { return $n++ === 0 ? 1 : 0; })
            ->assertOk()->assertJsonPath('score', 83)->assertJsonPath('passed', true)->assertJsonPath('points_awarded', 50);
    }

    public function test_another_students_attempts_do_not_change_what_i_see_next(): void
    {
        $experiment = $this->experiment(10);
        $this->attempt($experiment, 1);
        Sanctum::actingAs($other = $this->enrolledStudent());
        ExperimentSession::create([
            'user_id' => $other->id, 'experiment_id' => $experiment->id, 'presentation_mode' => 'standard',
            'started_at' => now(), 'completed_at' => now(),
        ]);
        $first = $this->attempt($experiment, 1);
        $this->assertCount(4, array_diff($this->attempt($experiment, 1), $first));
    }

    public function test_every_game_experiment_has_ten_questions_and_the_migration_fills_an_old_database(): void
    {
        $this->seed(GameExperimentSeeder::class);
        $ids = Experiment::where('is_published', true)->pluck('id');
        $this->assertCount(44, $ids);
        $counts = fn () => ExperimentQuizQuestion::whereIn('experiment_id', $ids)->selectRaw('experiment_id, count(*) n')
            ->groupBy('experiment_id')->pluck('n')->map(fn ($n) => (int) $n)->unique()->values()->all();
        $this->assertSame([10], $counts());

        $migration = require database_path('migrations/2026_12_24_000100_add_quiz_bank_questions.php');
        $migration->down();
        $this->assertSame([4], $counts());
        $migration->up();
        $migration->up();   // a second run adds nothing
        $this->assertSame([10], $counts());
    }
}
