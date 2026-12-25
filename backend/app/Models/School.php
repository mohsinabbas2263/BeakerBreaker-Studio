<?php

namespace App\Models;

use App\Enums\UserRole;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

class School extends Model
{
    use HasFactory;

    public const BOARDS = ['punjab' => 'Punjab (PCTB / PECTAA)', 'federal' => 'Federal (FBISE)'];

    public const GRADES = [9 => 'Class 9', 10 => 'Class 10', 11 => 'Class 11 (1st year)', 12 => 'Class 12 (2nd year)'];

    protected $fillable = [
        'name', 'district', 'board', 'licensed_grades', 'licence_start', 'licence_end', 'student_cap',
    ];

    /**
     * A school with accounts, even deleted ones still in their 30-day window
     * (FR-01.5), cannot be deleted. users.school_id is set to null when its school
     * goes, and an administrator with no school is a team administrator: deleting
     * the school would hand its administrators every school's data (SR-04).
     */
    protected static function booted(): void
    {
        static::deleting(function (School $school) {
            if ($school->hasAccounts()) {
                throw new \LogicException('A school that still has accounts cannot be deleted.');
            }
        });
    }

    public function hasAccounts(): bool
    {
        return User::withTrashed()->where('school_id', $this->id)->exists();
    }

    protected function casts(): array
    {
        return [
            'licence_start' => 'date',
            'licence_end' => 'date',
            'student_cap' => 'integer',
            'licensed_grades' => 'array',
        ];
    }

    /** Licensing: the administrator decides which classes' experiments this school gets. */
    public function licensesGrade(?int $grade): bool
    {
        return $grade !== null && in_array($grade, array_map('intval', $this->licensed_grades ?? []), true);
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class, 'school_id');
    }

    public function classes(): HasMany
    {
        return $this->hasMany(SchoolClass::class, 'school_id');
    }

    /** Reminders start this many days before the last licensed day. */
    public const REMIND_DAYS = 30;

    /**
     * Whole days until the last licensed day, by the calendar in Pakistan. 0 on the last
     * day itself, which still works; negative once it is over.
     */
    public function licenceDaysLeft(): int
    {
        $today = now(config('app.display_timezone', 'Asia/Karachi'))->toDateString();

        return (int) Carbon::parse($today, 'UTC')->diffInDays(Carbon::parse($this->licence_end->toDateString(), 'UTC'));
    }

    public function licenceHasEnded(): bool
    {
        return $this->licenceDaysLeft() < 0;
    }

    public function licenceEndedMessage(): string
    {
        return "Your school's licence ended on {$this->licence_end->format('j F Y')}. Please ask your school administrator. Your work is saved.";
    }

    public function studentCount(): int
    {
        return $this->users()->where('role', UserRole::Student)->where('status', 'active')->count();
    }

    /** How many more students the licence allows; null when it sets no limit (0). */
    public function placesLeft(): ?int
    {
        return $this->student_cap > 0 ? max(0, $this->student_cap - $this->studentCount()) : null;
    }

    /**
     * What the school's administrators are told in advance: the end of the licence, from
     * 30 days before, and the number of students, from 90 percent of the allowed number.
     *
     * @return array<int, array{text: string, urgent: bool}>
     */
    public function licenceReminders(): array
    {
        $reminders = [];
        $days = $this->licenceDaysLeft();
        $end = $this->licence_end->format('j F Y');

        if ($days < 0) {
            $reminders[] = ['urgent' => true, 'text' => "Your licence ended on {$end}. Students and teachers cannot sign in until it is renewed. Nothing has been deleted."];
        } elseif ($days <= self::REMIND_DAYS) {
            $left = match ($days) {
                0 => 'today',
                1 => 'tomorrow',
                default => "in {$days} days",
            };
            $reminders[] = ['urgent' => $days <= 7, 'text' => "Your licence ends {$left}, on {$end}. After that day students and teachers cannot sign in."];
        }

        if ($this->student_cap > 0) {
            $count = $this->studentCount();

            if ($count >= $this->student_cap * 0.9) {
                $reminders[] = [
                    'urgent' => $count >= $this->student_cap,
                    'text' => "You have {$count} active students. Your licence allows {$this->student_cap}."
                        .($count >= $this->student_cap ? ' No more can be added until the licence is increased.' : ''),
                ];
            }
        }

        return $reminders;
    }
}
