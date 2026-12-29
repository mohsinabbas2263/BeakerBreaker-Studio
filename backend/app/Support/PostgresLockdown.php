<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;

/**
 * SR-03, SR-04, SR-08: closes the second door a hosted Postgres can have. Supabase puts
 * every table of the `public` schema on a web API of its own, opened by a key that is not
 * a secret. This application never uses that API, so nobody may read a table through it:
 *
 *   - row level security is on for every table, with no policy, which means "no row";
 *   - the roles behind that API lose every right on tables, now and for later ones.
 *
 * The application itself signs in as the owner of the tables, and owners are not held
 * back by row level security. Runs after every migration (AppServiceProvider), so a new
 * table cannot be forgotten. Does nothing on MySQL and SQLite, which have no such API.
 */
final class PostgresLockdown
{
    private const API_ROLES = ['anon', 'authenticated', 'service_role'];

    public static function apply(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        foreach (self::openTables() as $table) {
            DB::statement('ALTER TABLE public."'.str_replace('"', '""', $table).'" ENABLE ROW LEVEL SECURITY');
        }

        $roles = DB::table('pg_roles')->whereIn('rolname', self::API_ROLES)->pluck('rolname')->implode(', ');

        if ($roles !== '') {
            foreach (['TABLES', 'SEQUENCES', 'FUNCTIONS'] as $kind) {
                DB::statement("REVOKE ALL ON ALL {$kind} IN SCHEMA public FROM {$roles}");
                DB::statement("ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON {$kind} FROM {$roles}");
            }
        }
    }

    /** @return array<int, string> tables without row level security */
    public static function openTables(): array
    {
        return array_column(DB::select(
            "SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
             WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity"
        ), 'relname');
    }
}
