<?php

namespace App\Providers;

use App\Models\Certificate;
use App\Models\ExperimentSession;
use App\Models\QuizAttempt;
use App\Models\ReadinessReport;
use App\Models\SafetyAttempt;
use App\Models\StudentProfile;
use App\Models\User;
use App\Services\LiveClassService;
use App\Support\PostgresLockdown;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Events\MigrationsEnded;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        // Redis works with PHP's own extension or, where that is missing (a school or
        // student PC on Windows), with the predis package.
        if (! extension_loaded('redis') && class_exists(\Predis\Client::class)) {
            config(['database.redis.client' => 'predis']);
        }

        // The leaderboard's connection gives up quickly: a page must not wait for Redis,
        // because LeaderboardService can rank from the database instead.
        config(['database.redis.leaderboard' => array_merge(config('database.redis.default', []), [
            'timeout' => 0.3,
            'read_timeout' => 0.5,
            'read_write_timeout' => 0.5,
            'max_retries' => 0,
        ])]);
        if (config('services.database.persistent')) {
            config(['database.connections.pgsql.options' => [
                \PDO::ATTR_PERSISTENT => true,
                // One trip to the database for each query instead of three. The values
                // still travel apart from the SQL, so this opens no way to inject.
                \PDO::PGSQL_ATTR_DISABLE_PREPARES => true,
            ]]);
        }
    }

    public function boot(): void
    {
        // SR-01: salted hash from an adaptive function, work factor not below 12.
        Hash::setRounds(max(12, (int) config('hashing.bcrypt.rounds', 12)));

        // SR-02: every URL the app writes in production (password-reset links, the
        // admin panel's assets) is https, even though the proxy talks to it over http.
        if ($this->app->isProduction()) {
            URL::forceScheme('https');
        }

        // FR-01.3: the reset link opens the web portal's reset page. Without this,
        // Laravel looks for a `password.reset` route that an API-only backend does
        // not have, and every reset request for a real account fails with a 500.
        ResetPassword::createUrlUsing(function (User $user, string $token): string {
            return rtrim((string) config('services.frontend.url'), '/')
                .'/reset-password?'.http_build_query([
                    'token' => $token,
                    'email' => $user->getEmailForPasswordReset(),
                ]);
        });

        // SR-04, SR-08: on Supabase no table may be left open to its public web API.
        Event::listen(MigrationsEnded::class, fn () => PostgresLockdown::apply());

        // SR-03: request limits, so no single account or address can flood the API.
        // Login has its own lockout (FR-01.4, AuthController); these sit around it.
        //
        // api: every signed-in request, per user. Generous, because a game step sends
        // a move per drag or click.
        RateLimiter::for('api', fn (Request $request) => Limit::perMinute(300)
            ->by($request->user()?->id ?: $request->ip()));

        // guidance: each call can reach Gemini, which is paid per request.
        RateLimiter::for('guidance', fn (Request $request) => Limit::perMinute(30)
            ->by($request->user()?->id ?: $request->ip()));

        // password: forgot and reset, per address, so nobody can flood an inbox with
        // reset mail or hammer reset tokens. Ten a minute still covers a whole lab.
        RateLimiter::for('password', fn (Request $request) => Limit::perMinute(10)
            ->by($request->ip()));

        // sign-in codes: a whole class may set passwords in one lesson from one address;
        // wrong codes are stopped by LoginThrottle long before this.
        RateLimiter::for('sign-in-code', fn (Request $request) => Limit::perMinute(60)
            ->by($request->ip()));

        // FR-09.3: everything that changes a value on the teacher's class monitor
        // (points, rank, streak and last activity; safety tiers and the certificate;
        // experiments and quiz scores; readiness) tells the class's live channel.
        // LiveClassService does nothing until Pusher is set up.
        $studentChanged = fn (Model $model) => app(LiveClassService::class)
            ->studentChanged((int) ($model->getAttribute('subject_user_id') ?? $model->getAttribute('user_id')));

        StudentProfile::saved($studentChanged);
        ExperimentSession::saved($studentChanged);
        SafetyAttempt::created($studentChanged);
        QuizAttempt::created($studentChanged);
        Certificate::created($studentChanged);
        ReadinessReport::created($studentChanged);
    }
}
