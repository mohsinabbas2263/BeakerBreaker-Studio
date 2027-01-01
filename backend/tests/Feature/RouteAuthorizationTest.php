<?php

namespace Tests\Feature;

use App\Models\SchoolClass;
use App\Models\Experiment;
use App\Models\ExperimentSession;
use App\Models\ExperimentStep;
use App\Models\Task;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Routing\Route as RoutingRoute;
use Illuminate\Support\Facades\Route;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * SR-03 and SR-04 for every API route there is, read from the router itself: a route
 * added later without its guard fails here without anyone remembering to test it.
 */
class RouteAuthorizationTest extends TestCase
{
    use RefreshDatabase;

    /** The routes that are open on purpose. Adding one here is a decision. */
    private const OPEN = [
        'api/login', 'api/forgot-password', 'api/reset-password', 'api/sign-in-code', 'api/voice/{hash}.mp3',
    ];

    /** Open to every signed-in role. */
    private const ANY_ROLE = ['api/me', 'api/logout', 'api/terms/accept'];

    /** @return list<array{0: string, 1: string, 2: RoutingRoute}> method, address with real ids, route */
    private function guarded(): array
    {
        $this->seedOneOfEach();
        $out = [];

        foreach (Route::getRoutes() as $route) {
            if (! str_starts_with($route->uri(), 'api/') || in_array($route->uri(), self::OPEN, true)) {
                continue;
            }

            $uri = strtr($route->uri(), [
                '{tier}' => '1',
                '{experiment}' => (string) Experiment::value('id'),
                '{session}' => (string) ExperimentSession::value('id'),
                '{step}' => (string) ExperimentStep::value('id'),
                '{class}' => (string) SchoolClass::value('id'),
                '{student}' => (string) User::where('role', 'student')->value('id'),
                '{task}' => (string) Task::value('id'),
            ]);
            $this->assertStringNotContainsString('{', $uri, 'Give this test a value for the new route parameter.');
            $out[] = [$route->methods()[0], "/{$uri}", $route];
        }

        $this->assertGreaterThan(25, count($out));

        return $out;
    }

    private function seedOneOfEach(): void
    {
        $student = User::factory()->create();
        $teacher = User::factory()->teacher()->create();
        $class = SchoolClass::factory()->create();
        $experiment = Experiment::factory()->create();
        ExperimentStep::create([
            'experiment_id' => $experiment->id, 'step_order' => 1, 'title' => 'One',
            'instruction_text' => 'Do it.', 'preauthored_guidance' => 'Like this.',
        ]);
        ExperimentSession::create(['user_id' => $student->id, 'experiment_id' => $experiment->id,
            'presentation_mode' => 'standard', 'started_at' => now(), 'steps_completed' => 0]);
        Task::create(['created_by_user_id' => $teacher->id, 'class_id' => $class->id,
            'experiment_id' => $experiment->id, 'title' => 'T', 'due_at' => now()->addDay()]);
    }

    public function test_every_route_refuses_a_request_without_a_token(): void
    {
        foreach ($this->guarded() as [$method, $uri]) {
            $this->assertSame(401, $this->json($method, $uri)->status(), "{$method} {$uri} (SR-03)");
        }
    }

    public static function roles(): array
    {
        return [['student'], ['teacher'], ['administrator']];
    }

    #[DataProvider('roles')]
    public function test_every_route_refuses_the_wrong_role(string $role): void
    {
        $routes = $this->guarded();
        $this->actingAs(User::factory()->create(['role' => $role]), 'sanctum');

        foreach ($routes as [$method, $uri, $route]) {
            if (in_array($route->uri(), self::ANY_ROLE, true) || in_array("role:{$role}", $route->gatherMiddleware(), true)) {
                continue;
            }

            $this->assertSame(403, $this->json($method, $uri)->status(), "{$role}: {$method} {$uri} (SR-04)");
        }
    }

    /** FR-09.1: a teacher of no class is refused every route that names a class, student or task. */
    public function test_a_teacher_is_refused_every_class_they_do_not_teach(): void
    {
        $routes = $this->guarded();
        $this->actingAs(User::factory()->teacher()->create(), 'sanctum');
        $checked = 0;

        foreach ($routes as [$method, $uri, $route]) {
            if (str_starts_with($route->uri(), 'api/teacher/') && str_contains($route->uri(), '{')) {
                $this->assertSame(403, $this->json($method, $uri)->status(), "{$method} {$uri} (FR-09.1)");
                $checked++;
            }
        }

        $this->assertGreaterThanOrEqual(6, $checked);
    }
}
