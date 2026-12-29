<?php

use Database\Seeders\GameExperimentSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * FR-03.1: adds the eight Class 9 and 10 experiments from the boards' practical lists
 * to a database that is already in use, which brings those classes to thirty. Only adds
 * what is missing. On a new database there are no experiments yet and this does nothing:
 * GameExperimentSeeder writes the same content.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (DB::table('experiments')->doesntExist()) {
            return;
        }

        (new GameExperimentSeeder)->addMissing('notebook');

        DB::table('experiments')->whereIn('slug', $this->slugs())->update(['is_published' => true]);
    }

    /** Hidden, not deleted: students may already have sessions on them. */
    public function down(): void
    {
        DB::table('experiments')->whereIn('slug', $this->slugs())->update(['is_published' => false]);
    }

    private function slugs(): array
    {
        return array_column(require database_path('seeders/game/notebook.php'), 'slug');
    }
};
