<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call([
            SafetyTierQuestionSeeder::class,
            ExperimentSeeder::class,
            GameExperimentSeeder::class,   // after ExperimentSeeder's textbook filter
        ]);

        // The demo accounts all have the password "password", and one of them is a team
        // administrator. They never reach a server with real students on it.
        if (! app()->isProduction()) {
            $this->call(DemoSchoolSeeder::class);
        }
    }
}
