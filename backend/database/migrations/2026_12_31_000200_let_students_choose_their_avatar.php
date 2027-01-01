<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Imported students were all given the first avatar, a girl, without being asked. They
 * choose at their next sign-in instead. Nothing records who picked that avatar on
 * purpose, so those students are asked once too. Every other choice stays.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('users')->where('role', 'student')->where('avatar_key', 'avatar-girl1')->update(['avatar_key' => null]);
    }

    public function down(): void
    {
        DB::table('users')->where('role', 'student')->whereNull('avatar_key')->update(['avatar_key' => 'avatar-girl1']);
    }
};
