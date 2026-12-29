<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * FR-02.4: brings a database that is already in use up to twenty questions per safety
 * tier. Only adds what is missing, so questions, attempts, scores and certificates are
 * left alone. On a new database the banks are still empty and this does nothing:
 * SafetyTierQuestionSeeder writes the same questions.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (DB::table('safety_tier_questions')->doesntExist()) {
            return;
        }

        foreach (require database_path('seeders/safety-question-bank.php') as $q) {
            $key = ['tier_number' => $q['tier_number'], 'prompt' => $q['prompt']];

            if (DB::table('safety_tier_questions')->where($key)->exists()) {
                continue;
            }

            DB::table('safety_tier_questions')->insert($key + [
                'options' => json_encode($q['options'], JSON_UNESCAPED_UNICODE),
                'correct_option' => $q['correct_option'],
                'explanation' => $q['explanation'],
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }
    }

    public function down(): void
    {
        DB::table('safety_tier_questions')
            ->whereIn('prompt', array_column(require database_path('seeders/safety-question-bank.php'), 'prompt'))
            ->delete();
    }
};
