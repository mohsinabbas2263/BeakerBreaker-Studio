<?php

namespace Tests\Feature;

use App\Filament\Resources\ExperimentResource\Pages\EditExperiment;
use App\Filament\Resources\ExperimentResource\RelationManagers\QuizQuestionsRelationManager;
use App\Filament\Resources\ExperimentResource\RelationManagers\StepsRelationManager;
use App\Models\Experiment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Livewire\Livewire;
use Tests\TestCase;

/** FR-10.2: the Edit and New buttons on an experiment's steps and quiz questions open and save. */
class ExperimentRelationFormsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
        $this->actingAs(User::factory()->create(['role' => 'administrator', 'school_id' => null]));
    }

    private function manager(string $class, Experiment $experiment)
    {
        return Livewire::test($class, ['ownerRecord' => $experiment, 'pageClass' => EditExperiment::class]);
    }

    public function test_a_quiz_question_opens_and_saves(): void
    {
        $experiment = Experiment::has('quizQuestions')->firstOrFail();
        $question = $experiment->quizQuestions()->firstOrFail();
        $options = $question->options;
        $question->update(['correct_option' => 1]);

        $this->manager(QuizQuestionsRelationManager::class, $experiment)
            ->callTableAction('edit', $question, ['prompt' => 'A new prompt?'])
            ->assertHasNoTableActionErrors();

        $question->refresh();
        $this->assertSame('A new prompt?', $question->prompt);
        $this->assertSame($options, $question->options);
        $this->assertSame(1, $question->correct_option);
    }

    public function test_the_new_quiz_question_form_opens(): void
    {
        $this->manager(QuizQuestionsRelationManager::class, Experiment::firstOrFail())
            ->mountTableAction('create')->assertTableActionMounted('create');
    }

    public function test_a_step_opens_and_saves(): void
    {
        $experiment = Experiment::has('steps')->firstOrFail();
        $step = $experiment->steps()->firstOrFail();
        $before = $step->getAttributes();

        $this->manager(StepsRelationManager::class, $experiment)
            ->callTableAction('edit', $step)
            ->assertHasNoTableActionErrors();

        $after = $step->refresh()->getAttributes();
        unset($before['updated_at'], $after['updated_at']);
        $this->assertEquals($before, $after);
    }
}
