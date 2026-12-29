<?php

namespace Tests\Feature;

use App\Models\User;
use App\Notifications\ResetPasswordNotification;
use App\Notifications\WelcomeNotification;
use App\Support\PostgresLockdown;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** The free cloud server (docs/free-cloud.md): its database and its missing email. */
class PostgresLockdownTest extends TestCase
{
    use RefreshDatabase;

    public function test_no_table_is_open_to_supabases_public_api(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            $this->markTestSkipped('Only Postgres has row level security. CI runs this on Postgres.');
        }

        $this->assertSame([], PostgresLockdown::openTables());

        // The roles Supabase has, with the rights it gives them, and a table made afterwards.
        if (! DB::table('pg_roles')->where('rolname', 'anon')->exists()) {
            DB::statement('CREATE ROLE anon');
        }
        DB::statement('GRANT USAGE ON SCHEMA public TO anon');
        DB::statement('GRANT ALL ON ALL TABLES IN SCHEMA public TO anon');
        DB::statement('CREATE TABLE added_later (id int)');
        DB::statement('INSERT INTO added_later VALUES (1)');
        DB::statement('GRANT ALL ON added_later TO anon');
        User::factory()->create();

        PostgresLockdown::apply();

        $this->assertSame([], PostgresLockdown::openTables());
        $may = DB::selectOne("SELECT has_table_privilege('anon', 'users', 'SELECT') a, has_table_privilege('anon', 'added_later', 'SELECT') b");
        $this->assertFalse($may->a);
        $this->assertFalse($may->b);

        // Even with the right given back, row level security shows no row.
        DB::statement('GRANT SELECT ON users TO anon');
        DB::statement('SET LOCAL ROLE anon');
        $seen = DB::selectOne('SELECT count(*) n FROM users')->n;
        DB::statement('RESET ROLE');
        $this->assertSame(0, (int) $seen);
        $this->assertSame(1, User::count());
    }

    public function test_a_browser_remembers_that_the_portal_may_ask(): void
    {
        $this->withHeaders([
            'Origin' => config('cors.allowed_origins')[0],
            'Access-Control-Request-Method' => 'GET',
            'Access-Control-Request-Headers' => 'authorization',
        ])->options('/api/me')->assertHeader('Access-Control-Max-Age', '7200');
    }

    public function test_a_server_without_email_makes_no_password_links(): void
    {
        $user = User::factory()->create();

        config(['mail.default' => 'smtp']);
        $this->assertSame(['mail'], (new WelcomeNotification)->via($user));

        $this->app['env'] = 'production';
        config(['mail.default' => 'log']);
        $this->assertSame([], (new WelcomeNotification)->via($user));
        $this->assertSame([], (new ResetPasswordNotification('token'))->via($user));
    }
}
