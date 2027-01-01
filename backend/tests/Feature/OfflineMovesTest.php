<?php

namespace Tests\Feature;

use App\Models\Experiment;
use App\Models\StepAction;
use Database\Seeders\ExperimentSeeder;
use Database\Seeders\GameExperimentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\Concerns\MakesLicensedStudents;
use Tests\TestCase;

/** NFR-05: a move sent again after a break in the connection is judged and recorded once. */
class OfflineMovesTest extends TestCase
{
    use MakesLicensedStudents, RefreshDatabase;

    private Experiment $experiment;

    private int $session;

    private \App\Models\User $student;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([ExperimentSeeder::class, GameExperimentSeeder::class]);
        Sanctum::actingAs($this->student = $this->enrolledStudent());
        $this->experiment = Experiment::where('slug', 'f9-saturated-sugar-solution')->with('steps')->first();
        $this->session = \App\Models\ExperimentSession::create([
            'user_id' => $this->student->id, 'experiment_id' => $this->experiment->id, 'presentation_mode' => 'standard',
            'started_at' => now(), 'steps_completed' => 0, 'completed_step_ids' => [],
        ])->id;
    }


    private function move(int $order, array $action, ?string $id = null)
    {
        $step = $this->experiment->steps->firstWhere('step_order', $order);

        return $this->postJson("/api/sessions/{$this->session}/steps/{$step->id}/actions", array_filter(['action' => $action, 'move_id' => $id]));
    }

    public function test_the_same_move_sent_twice_counts_once(): void
    {
        $id = (string) Str::uuid();
        $first = $this->move(1, ['item' => 'sandals'], $id)->assertOk()->assertJsonPath('outcome', 'mistake')->assertJsonPath('mistakes', 1);
        $this->assertSame($first->json(), $this->move(1, ['item' => 'sandals'], $id)->assertOk()->json());
        $this->assertSame(1, StepAction::count());

        // A new move with the same content is a new mistake.
        $this->move(1, ['item' => 'sandals'], (string) Str::uuid())->assertJsonPath('mistakes', 2);
        $this->assertSame(2, StepAction::count());
    }

    public function test_a_repeated_move_is_answered_even_after_the_step_is_over(): void
    {
        $this->move(1, ['item' => 'goggles'])->assertOk();
        $id = (string) Str::uuid();
        $this->move(1, ['item' => 'coat'], $id)->assertJsonPath('step_complete', true);
        $this->move(1, ['item' => 'coat'], $id)->assertOk()->assertJsonPath('step_complete', true)->assertJsonPath('steps_completed', 1);
        $this->move(1, ['item' => 'coat'])->assertStatus(422)->assertJsonPath('code', 'out_of_order');
    }

    public function test_a_move_id_must_be_a_uuid_and_belongs_to_its_owner(): void
    {
        $this->move(1, ['item' => 'goggles'], 'not-a-uuid')->assertStatus(422);
        $id = (string) Str::uuid();
        $this->move(1, ['item' => 'goggles'], $id)->assertOk();
        Sanctum::actingAs($this->enrolledStudent());
        $this->move(1, ['item' => 'goggles'], $id)->assertForbidden();
    }

    /** FR-02.5: what the browser keeps for offline use holds no answers. */
    public function test_the_kept_experiment_has_no_answers(): void
    {
        foreach ($this->getJson("/api/experiments/{$this->experiment->id}")->assertOk()->json('steps') as $step) {
            $this->assertSame([], array_intersect(array_keys($step['config']), ['correct', 'wrong', 'answer', 'target_value', 'tolerance', 'required', 'forbidden', 'sequence', 'min_seconds']), $step['title']);
        }
    }
}
