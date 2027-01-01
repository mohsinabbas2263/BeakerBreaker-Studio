<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

/** The Terms and Privacy Policy, agreed to at the first sign-in (there is no sign-up, FR-01.6). */
class TermsTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_new_user_is_asked_once_and_the_answer_is_kept(): void
    {
        $user = User::factory()->create();
        $this->postJson('/api/login', ['email' => $user->email, 'password' => 'password'])
            ->assertOk()->assertJsonPath('user.terms_accepted', false);

        $this->actingAs($user)->postJson('/api/terms/accept', ['accepted' => true])
            ->assertOk()->assertJsonPath('terms_accepted', true);

        $this->getJson('/api/me')->assertJsonPath('user.terms_accepted', true);
        $this->assertSame(User::TERMS_VERSION, $user->fresh()->terms_version);
        $this->assertNotNull($user->fresh()->terms_accepted_at);

        // Agreeing twice keeps the first time and writes one entry.
        $first = $user->fresh()->terms_accepted_at;
        $this->travel(1)->days();
        $this->postJson('/api/terms/accept', ['accepted' => true])->assertOk();
        $this->assertEquals($first, $user->fresh()->terms_accepted_at);
        $this->assertSame(1, AuditLog::where('action_type', 'terms.accepted')->count());
    }

    /** The disabled button in the browser is not the check; this is. */
    #[TestWith([[]])]
    #[TestWith([['accepted' => false]])]
    #[TestWith([['accepted' => 'maybe']])]
    public function test_the_box_must_be_ticked(array $body): void
    {
        $user = User::factory()->teacher()->create();

        $this->actingAs($user)->postJson('/api/terms/accept', $body)->assertJsonValidationErrors('accepted');

        $this->assertNull($user->fresh()->terms_accepted_at);
    }

    public function test_changed_terms_are_asked_again(): void
    {
        $user = User::factory()->create();
        $user->forceFill(['terms_version' => '2000-01-01', 'terms_accepted_at' => now()->subYear()])->save();

        $this->actingAs($user)->getJson('/api/me')->assertJsonPath('user.terms_accepted', false);
    }
}
