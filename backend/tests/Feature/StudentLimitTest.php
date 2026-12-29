<?php

namespace Tests\Feature;

use App\Exceptions\StudentLimitReached;
use App\Filament\Pages\ImportStudents;
use App\Filament\Resources\UserResource\Pages\ManageUsers;
use App\Models\School;
use App\Models\SchoolClass;
use App\Models\User;
use App\Services\StudentImportService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Livewire\Livewire;
use Tests\TestCase;

/** Licensing, decided 25 Dec 2026: at the student limit no more students come in. */
class StudentLimitTest extends TestCase
{
    use RefreshDatabase;

    private School $school;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->school = $this->school(3);
        SchoolClass::create(['school_id' => $this->school->id, 'title' => '9-A', 'grade_level' => 9, 'academic_year' => '2026-2027']);
        $this->admin = User::factory()->administrator()->create(['school_id' => $this->school->id]);
        $this->actingAs($this->admin);
    }

    private function school(int $cap): School
    {
        return School::create([
            'name' => "School {$cap}", 'district' => 'Gujrat', 'board' => 'punjab', 'licensed_grades' => [9],
            'licence_start' => now()->subMonth(), 'licence_end' => now()->addYear(), 'student_cap' => $cap,
        ]);
    }

    private function student(array $attrs = []): User
    {
        return User::factory()->create(['school_id' => $this->school->id] + $attrs);
    }

    private function refused(\Closure $save): void
    {
        try {
            $save();
        } catch (StudentLimitReached $e) {
            $this->assertStringContainsString('Increase the licence', $e->getMessage());

            return;
        }
        $this->fail('The student limit was passed.');
    }

    private function form(string $email, string $role = 'student'): array
    {
        return ['role' => $role, 'display_name' => 'New Person', 'email' => $email, 'status' => 'active'];
    }

    public function test_the_last_place_can_be_filled_and_the_next_student_is_refused_in_the_panel(): void
    {
        $this->student();
        $this->student();

        Livewire::test(ManageUsers::class)->callAction('create', $this->form('third@school.test'));
        $this->assertSame(3, $this->school->studentCount());

        Livewire::test(ManageUsers::class)->callAction('create', $this->form('fourth@school.test'))
            ->assertNotified('Student limit reached');
        $this->assertDatabaseMissing('users', ['email' => 'fourth@school.test']);
        $this->assertSame(1, \App\Models\AuditLog::where('action_type', 'user.created')->count());

        // Teachers are not students.
        Livewire::test(ManageUsers::class)->callAction('create', $this->form('teacher@school.test', 'teacher'));
        $this->assertDatabaseHas('users', ['email' => 'teacher@school.test']);
    }

    public function test_an_import_that_does_not_fit_makes_nobody(): void
    {
        $this->student();
        $import = fn (string $rows) => app(StudentImportService::class)->import($this->school, "name,email,class\n{$rows}", $this->admin);

        $result = $import("A,a@school.test,9-A\nB,b@school.test,9-A\nC,c@school.test,9-A\n");
        $this->assertSame(0, $result['created']);
        $this->assertSame([], $result['errors']);              // the file itself has no mistake
        $this->assertSame('This file has 3 students, but your licence has only 2 places left. Increase the licence, or import fewer students.', $result['limit']);
        $this->assertSame(1, $this->school->studentCount());

        $this->assertSame(2, $import("A,a@school.test,9-A\nB,b@school.test,9-A\n")['created']);

        $this->assertSame(
            'This file has 1 student, but your licence has no places left. Increase the licence to add more.',
            $import("C,c@school.test,9-A\n")['limit'],
        );
    }

    /** The message on the screen says it is the licence, not a mistake in the file. */
    public function test_the_import_page_says_that_the_limit_is_reached(): void
    {
        $this->student();
        $upload = fn (string $rows) => UploadedFile::fake()->createWithContent('students.csv', "name,email,class\n{$rows}");

        $page = Livewire::test(ImportStudents::class)
            ->set('data.file', $upload("A,a@school.test,9-A\nB,b@school.test,9-A\nC,c@school.test,9-A\n"))
            ->call('import')
            ->assertNotified('Student limit reached')
            ->assertSet('created', null)
            ->assertSee('only 2 places left')
            ->assertDontSee('These rows need fixing');
        $this->assertSame(1, $this->school->studentCount());

        // The file is taken away, a smaller one goes in, and the old message is gone.
        $page->set('data.file', [])
            ->set('data.file', $upload("A,a@school.test,9-A\n"))
            ->call('import')
            ->assertSet('created', 1)
            ->assertDontSee('only 2 places left');
    }

    public function test_no_other_way_in_passes_the_limit(): void
    {
        $suspended = $this->student(['status' => 'suspended']);
        $deleted = $this->student();
        $deleted->delete();
        $teacher = User::factory()->teacher()->create(['school_id' => $this->school->id]);
        $elsewhere = User::factory()->create(['school_id' => $this->school(5)->id]);
        for ($i = 0; $i < 3; $i++) {
            $this->student();
        }

        $this->refused(fn () => $suspended->update(['status' => 'active']));
        $this->refused(fn () => $deleted->restore());
        $this->refused(fn () => $teacher->update(['role' => 'student']));
        $this->refused(fn () => $elsewhere->update(['school_id' => $this->school->id]));

        Livewire::test(ManageUsers::class)->filterTable('trashed', true)
            ->callTableAction('restore', $deleted->fresh())->assertNotified('Student limit reached');
        $this->assertTrue($deleted->fresh()->trashed());
        $this->assertSame(3, $this->school->studentCount());
    }

    public function test_students_already_there_go_on_even_when_the_limit_is_made_smaller(): void
    {
        $student = $this->student(['password' => 'right-password']);
        $this->student();
        $this->school->update(['student_cap' => 1]);

        $student->update(['display_name' => 'Another Name']);
        $this->postJson('/api/login', ['email' => $student->email, 'password' => 'right-password'])->assertOk();
    }

    public function test_a_freed_place_or_a_bigger_licence_lets_students_in_again(): void
    {
        $first = $this->student();
        $this->student();
        $this->student();
        $this->refused(fn () => $this->student());

        $first->delete();
        $this->student();
        $this->refused(fn () => $this->student());

        $this->school->update(['student_cap' => 4]);
        $this->student();
        $this->assertSame(4, $this->school->studentCount());
    }

    public function test_zero_means_no_limit(): void
    {
        $this->school->update(['student_cap' => 0]);
        User::factory()->count(5)->create(['school_id' => $this->school->id]);
        $this->assertSame(5, $this->school->studentCount());
    }
}
