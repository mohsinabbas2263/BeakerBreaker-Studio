<?php

namespace App\Models;

use App\Enums\UserRole;
use App\Exceptions\LastSuperAdministrator;
use App\Exceptions\StudentLimitReached;
use App\Services\ClockGuard;
use Filament\Models\Contracts\FilamentUser;
use Filament\Models\Contracts\HasName;
use Filament\Panel;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable implements FilamentUser, HasName
{
    use HasApiTokens, HasFactory, Notifiable, SoftDeletes;

    /** The four profile avatars from the prototype; web/public/avatars holds the images. */
    public const AVATARS = [
        'avatar-girl1' => 'Girl 1',
        'avatar-girl2' => 'Girl 2',
        'avatar-boy1' => 'Boy 1',
        'avatar-boy2' => 'Boy 2',
    ];

    /** The date of the Terms and Privacy Policy (web/app/terms). A new date asks everyone again. */
    public const TERMS_VERSION = '2027-01-01';

    protected $fillable = [
        'school_id', 'role', 'display_name', 'email', 'password', 'status', 'avatar_key',
    ];

    protected $hidden = ['password', 'remember_token'];

    /**
     * SR-05: every token of a user whose password changes, or whose account is
     * suspended or deleted, stops working at once. Done here so it holds for
     * every path: the reset link, the administrator panel, an import.
     */
    protected static function booted(): void
    {
        static::updated(function (User $user) {
            if ($user->wasChanged('password') || ($user->wasChanged('status') && ! $user->isActive())) {
                $user->tokens()->delete();
            }
        });

        static::deleted(fn (User $user) => $user->tokens()->delete());

        // The last active super administrator (no school) stays one.
        static::updating(function (User $user) {
            if (! ($user->isTeamAdministrator() && $user->isActive())) {
                self::keepOneSuperAdministrator($user);
            }
        });
        static::deleting(fn (User $user) => self::keepOneSuperAdministrator($user));

        // Licensing: a school at its student limit gets no more. Here, so that it holds for
        // every way in: a new account, an import, one no longer suspended or deleted, a
        // change of role or school. Saving a student who already has a place is not stopped.
        static::saving(function (User $user) {
            $has = $user->exists && self::takesPlace(
                $user->getOriginal('role'), $user->getOriginal('status'), $user->getOriginal('deleted_at'),
            ) && $user->getOriginal('school_id') === $user->school_id;

            if ($has || $user->school_id === null || ! self::takesPlace($user->role, $user->status ?? 'active', $user->deleted_at)) {
                return;
            }

            // Locked, so two administrators cannot both take the last place.
            $school = School::whereKey($user->school_id)->lockForUpdate()->first();

            if ($school?->placesLeft() === 0) {
                throw new StudentLimitReached($school);
            }
        });

        // FR-09.1 and SR-04: a teacher who changes school, or stops being a teacher, loses
        // the classes of the old one at once; otherwise the old assignment would go on
        // opening that school's students to them. The same for a student's class.
        static::updated(function (User $user) {
            if (! $user->wasChanged(['school_id', 'role'])) {
                return;
            }

            $keep = $user->isTeacher()
                ? SchoolClass::where('school_id', $user->school_id)->pluck('id')
                : collect();
            $user->taughtClasses()->detach($user->taughtClasses()->pluck('classes.id')->diff($keep));

            $user->profile()
                ->when($user->isStudent(), fn ($q) => $q->whereDoesntHave(
                    'schoolClass', fn ($c) => $c->where('school_id', $user->school_id)
                ))
                ->update(['class_id' => null]);
        });
    }

    /** Counted by the licence: the same people as School::studentCount(). */
    private static function takesPlace(mixed $role, ?string $status, mixed $deletedAt): bool
    {
        return $role === UserRole::Student && $status === 'active' && $deletedAt === null;
    }

    /**
     * FR-01.3. Queued: sending the mail inside the request would take longer for an
     * address that has an account than for one that has not, and say which is which.
     */
    public function sendPasswordResetNotification(#[\SensitiveParameter] $token): void
    {
        $this->notify(new \App\Notifications\ResetPasswordNotification($token));
    }

    protected function casts(): array
    {
        return [
            'role' => UserRole::class,
            'password' => 'hashed',          // SR-01
            'email_verified_at' => 'datetime',
            'last_login_at' => 'datetime',
            'terms_accepted_at' => 'datetime',
        ];
    }

    /** FR-01.1 and SR-04: the Filament panel is for administrators alone. */
    public function canAccessPanel(Panel $panel): bool
    {
        return $this->role === UserRole::Administrator && $this->isActive();
    }

    /**
     * Filament shows the signed-in user's name in the panel header. Without this it
     * reads a `name` column, which this table does not have, and every page after
     * login fails with a 500.
     */
    public function getFilamentName(): string
    {
        return $this->display_name;
    }

    public function isActive(): bool
    {
        return $this->status === 'active';
    }

    public function hasAcceptedTerms(): bool
    {
        return $this->terms_version === self::TERMS_VERSION;
    }

    public function isStudent(): bool
    {
        return $this->role === UserRole::Student;
    }

    public function isTeacher(): bool
    {
        return $this->role === UserRole::Teacher;
    }

    public function isAdministrator(): bool
    {
        return $this->role === UserRole::Administrator;
    }

    /**
     * UC-01 and UC-17: an account is made by a *school* administrator, who works on
     * that school alone (SR-04). An administrator with no school belongs to the
     * project team: it onboards schools, sets their board and licence, and keeps
     * the experiment library. There is still one Administrator role (FR-01.1);
     * the school is what limits its reach.
     */
    /** Refuses a change that takes away the only active super administrator. */
    private static function keepOneSuperAdministrator(User $user): void
    {
        $active = fn () => self::query()
            ->where('role', UserRole::Administrator->value)
            ->whereNull('school_id')
            ->where('status', 'active');

        // Locked, so two of them cannot remove each other at the same moment.
        $ids = $active()->lockForUpdate()->pluck('id');

        if ($ids->count() === 1 && $ids->first() === $user->id) {
            throw new LastSuperAdministrator;
        }
    }

    public function isTeamAdministrator(): bool
    {
        return $this->isAdministrator() && $this->school_id === null;
    }

    public function isSchoolAdministrator(): bool
    {
        return $this->isAdministrator() && $this->school_id !== null;
    }

    public function school(): BelongsTo
    {
        return $this->belongsTo(School::class, 'school_id');
    }

    public function profile(): HasOne
    {
        return $this->hasOne(StudentProfile::class, 'user_id');
    }

    /** FR-09.1: the classes a teacher is formally assigned to. */
    public function taughtClasses(): BelongsToMany
    {
        return $this->belongsToMany(SchoolClass::class, 'class_teachers', 'user_id', 'class_id')
            ->withPivot('assigned_at');
    }

    public function safetyAttempts(): HasMany
    {
        return $this->hasMany(SafetyAttempt::class, 'user_id');
    }

    public function certificate(): HasOne
    {
        return $this->hasOne(Certificate::class, 'user_id');
    }

    public function experimentSessions(): HasMany
    {
        return $this->hasMany(ExperimentSession::class, 'user_id');
    }

    public function quizAttempts(): HasMany
    {
        return $this->hasMany(QuizAttempt::class, 'user_id');
    }

    public function rewards(): HasMany
    {
        return $this->hasMany(Reward::class, 'user_id');
    }

    public function taskAssignments(): HasMany
    {
        return $this->hasMany(TaskAssignment::class, 'user_id');
    }

    /** FR-02.3: the gate every experiment request passes through. */
    public function hasPassedSafetyTier(int $tier): bool
    {
        return $this->safetyAttempts()
            ->where('tier_number', $tier)
            ->where('passed', true)
            ->exists();
    }

    public function highestSafetyTierPassed(): int
    {
        return (int) $this->safetyAttempts()->where('passed', true)->max('tier_number');
    }

    /**
     * Why this student or teacher is stopped, or null: the clock of a school's own computer
     * was turned back (ClockGuard), or the school's licence is over. Never an administrator.
     *
     * @return array{code: string, message: string}|null
     */
    public function stoppedBecause(): ?array
    {
        if ($this->isAdministrator()) {
            return null;
        }

        if (app(ClockGuard::class)->turnedBack()) {
            return ['code' => 'clock_wrong', 'message' => ClockGuard::MESSAGE];
        }

        return $this->school?->licenceHasEnded()
            ? ['code' => 'licence_ended', 'message' => $this->school->licenceEndedMessage()]
            : null;
    }
}
