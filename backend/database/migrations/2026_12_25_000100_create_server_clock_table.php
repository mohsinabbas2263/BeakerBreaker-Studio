<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Licensing on a school's own computer: the latest time this server has seen, in one row
 * (App\Services\ClockGuard, CLAUDE.md deviation 14). Not a `timestamp`, which MySQL
 * refuses after 2038: a computer that woke up in the wrong century must not fail here.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('server_clock', function (Blueprint $table) {
            $table->id();
            $table->dateTime('latest_seen_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('server_clock');
    }
};
