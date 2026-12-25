<?php

namespace Tests\Feature;

use App\Filament\Resources\UserResource\Pages\ManageUsers;
use App\Models\AuditLog;
use App\Models\User;
use App\Services\SignInCodeService;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Livewire\Livewire;
use Tests\Concerns\MakesLicensedStudents;
use Tests\TestCase;

/** UC-18 without email: the administrator hands over a code, the student chooses the password. */
class SignInCodeTest extends TestCase
{
    use MakesLicensedStudents, RefreshDatabase;

    private function useCode(User $user, string $code, string $password = 'my own words'): TestResponse
    {
        return $this->postJson('/api/sign-in-code', [
            'email' => $user->email, 'code' => $code,
            'password' => $password, 'password_confirmation' => $password,
        ]);
    }

    private function codeFor(User $user): string
    {
        return app(SignInCodeService::class)->codeFor($user->fresh());
    }

    public function test_a_code_sets_a_password_once_and_ends_older_sessions(): void
    {
        $student = $this->enrolledStudent();
        $student->createToken('old');
        $code = $this->codeFor($student);
        $this->assertMatchesRegularExpression('/^[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}$/', $code);

        $this->useCode($student, strtolower(str_replace('-', ' ', $code)))->assertOk();

        $this->assertDatabaseCount('personal_access_tokens', 0);   // SR-05
        $this->assertSame(1, AuditLog::where('action_type', 'password.set_with_code')->count());
        $this->postJson('/api/login', ['email' => $student->email, 'password' => 'my own words'])->assertOk();

        $this->useCode($student, $code, 'someone elses')->assertStatus(422);
    }

    public function test_a_code_stops_after_its_last_day(): void
    {
        $student = $this->enrolledStudent();
        $code = $this->codeFor($student);

        $this->travel(SignInCodeService::LIFETIME_DAYS + 1)->days();
        $this->useCode($student, $code)->assertStatus(422);

        $this->travel(-2)->days();
        $this->useCode($student, $code)->assertOk();
    }

    public function test_a_code_opens_only_its_own_active_account(): void
    {
        $student = $this->enrolledStudent();
        $this->useCode($this->enrolledStudent(), $this->codeFor($student))->assertStatus(422);

        $student->update(['status' => 'suspended']);
        $this->useCode($student, $this->codeFor($student))->assertStatus(422);
    }

    /** FR-01.4: codes cannot be guessed at any faster than passwords. */
    public function test_wrong_codes_lock_the_account(): void
    {
        $student = $this->enrolledStudent();

        for ($i = 0; $i < 5; $i++) {
            $this->useCode($student, "WRONG-0000{$i}")->assertStatus(422);
        }

        $this->useCode($student, $this->codeFor($student))->assertStatus(429);
    }

    public function test_an_administrator_sees_codes_for_its_own_school_only(): void
    {
        $mine = $this->enrolledStudent();
        $foreign = $this->enrolledStudent();
        $this->actingAs(User::factory()->administrator()->create(['school_id' => $mine->school_id]));

        Livewire::test(ManageUsers::class)
            ->callTableAction('signInCode', $mine)
            ->assertNotified($this->codeFor($mine));
        $this->assertSame(1, AuditLog::where('action_type', 'user.sign_in_code')->count());

        Livewire::test(ManageUsers::class)->assertCanNotSeeTableRecords([$foreign]);

        // A class of another school, sent by a crafted request: not found.
        $this->expectException(ModelNotFoundException::class);
        Livewire::test(ManageUsers::class)->callAction('signInCodes', ['class_id' => $foreign->profile->class_id]);
    }

    public function test_the_class_file_holds_the_students_who_have_not_signed_in(): void
    {
        $new = $this->enrolledStudent();
        $old = User::factory()->create(['school_id' => $new->school_id, 'last_login_at' => now()]);
        $old->profile()->create(['class_id' => $new->profile->class_id]);
        $this->actingAs(User::factory()->administrator()->create(['school_id' => $new->school_id]));

        $file = Livewire::test(ManageUsers::class)
            ->callAction('signInCodes', ['class_id' => $new->profile->class_id])
            ->assertFileDownloaded()
            ->effects['download'];
        $csv = base64_decode($file['content']);

        $this->assertStringContainsString($this->codeFor($new), $csv);
        $this->assertStringNotContainsString($old->email, $csv);
        $this->assertSame(1, AuditLog::where('action_type', 'users.sign_in_codes')->count());
    }
}
