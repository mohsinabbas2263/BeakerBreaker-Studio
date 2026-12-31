<?php

use Database\Seeders\GameExperimentSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * FR-05.1: AR mode for every game experiment, on a database already in use. Each one has
 * its own 3D bench in the web portal, the same in the lab and in AR (FR-05.5). An
 * administrator can still switch AR off for one experiment afterwards.
 */
return new class extends Migration
{
    /** The five that had AR before. */
    private const BEFORE = ['p9-hydrated-copper-sulphate', 'p10-diffusion-hcl-nh3', 'f10-metal-reactivity', 'p11-paper-chromatography', 'f12-forensic-ink'];

    public function up(): void
    {
        DB::table('experiments')->whereIn('slug', $this->slugs())->update(['ar_available' => true]);
    }

    public function down(): void
    {
        DB::table('experiments')->whereIn('slug', array_diff($this->slugs(), self::BEFORE))->update(['ar_available' => false]);
    }

    private function slugs(): array
    {
        return array_merge(...array_map(
            fn (string $file) => array_column(require database_path("seeders/game/{$file}.php"), 'slug'),
            GameExperimentSeeder::FILES,
        ));
    }
};
