<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * FR-04.5: brings a database that is already in use up to ten quiz questions per game
 * experiment. Only adds what is missing, so questions edited in the admin panel, past
 * attempts and progress are left alone. On a new database there are no experiments yet
 * and this does nothing: GameExperimentSeeder writes the same questions.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (require database_path('seeders/game/quiz-bank.php') as $slug => $questions) {
            $experimentId = DB::table('experiments')->where('slug', $slug)->value('id');

            if ($experimentId === null) {
                continue;
            }

            foreach ($questions as $q) {
                $key = ['experiment_id' => $experimentId, 'prompt' => $q['prompt']];

                if (DB::table('experiment_quiz_questions')->where($key)->exists()) {
                    continue;
                }

                DB::table('experiment_quiz_questions')->insert($key + [
                    'options' => json_encode($q['options'], JSON_UNESCAPED_UNICODE),
                    'correct_option' => $q['correct_option'],
                    'explanation' => $q['explanation'],
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }
        }
    }

    public function down(): void
    {
        foreach (require database_path('seeders/game/quiz-bank.php') as $slug => $questions) {
            DB::table('experiment_quiz_questions')
                ->where('experiment_id', DB::table('experiments')->where('slug', $slug)->value('id'))
                ->whereIn('prompt', array_column($questions, 'prompt'))
                ->delete();
        }
    }
};
