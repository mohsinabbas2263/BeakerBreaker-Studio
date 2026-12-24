<?php

namespace App\Filament\Resources\UserResource\Pages;

use App\Filament\AdminScope;
use App\Filament\Pages\ImportStudents;
use App\Filament\Resources\UserResource;
use App\Models\AuditLog;
use App\Models\SchoolClass;
use App\Models\User;
use App\Notifications\WelcomeNotification;
use App\Services\SchoolReportService;
use Filament\Actions;
use Filament\Forms;
use Filament\Notifications\Notification;
use Filament\Resources\Pages\ManageRecords;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ManageUsers extends ManageRecords
{
    protected static string $resource = UserResource::class;

    /** The codes of a class's students who have never signed in, to print and cut up. */
    private function signInCodesAction(): Actions\Action
    {
        // SR-04: the classes, and below the students, of the administrator's own school.
        $classes = fn () => AdminScope::bySchoolColumn(SchoolClass::query())->with('school:id,name')->orderBy('title');

        return Actions\Action::make('signInCodes')
            ->label('Sign-in codes')
            ->icon('heroicon-o-key')
            ->color('gray')
            ->modalDescription('A file with one code for each student of the class who has not signed in yet, for students with no email. Each code works once. Keep the file private and delete it once the codes are handed out.')
            ->modalSubmitActionLabel('Download')
            ->form([
                Forms\Components\Select::make('class_id')
                    ->label('Class')
                    ->options(fn () => $classes()->get()->mapWithKeys(fn (SchoolClass $c) => [
                        $c->id => AdminScope::isTeam() ? "{$c->title} ({$c->school?->name})" : $c->title,
                    ]))
                    ->required()
                    ->searchable(),
            ])
            ->action(function (array $data) use ($classes): ?StreamedResponse {
                $class = $classes()->findOrFail($data['class_id']);

                $students = User::query()
                    ->where('role', 'student')
                    ->where('status', 'active')
                    ->where('school_id', $class->school_id)
                    ->whereNull('last_login_at')
                    ->whereHas('profile', fn ($q) => $q->where('class_id', $class->id))
                    ->orderBy('display_name')
                    ->get();

                if ($students->isEmpty()) {
                    Notification::make()->title('Every student of this class has already signed in.')->warning()->send();

                    return null;
                }

                AuditLog::record(auth()->id(), 'users.sign_in_codes', "class:{$class->id}", [
                    'count' => $students->count(),
                ], request()->ip());

                $csv = app(SchoolReportService::class)->signInCodesCsv($class, $students);

                return response()->streamDownload(
                    fn () => print ($csv),
                    'sign-in-codes-'.str($class->title)->slug().'-'.now()->format('Y-m-d').'.csv',
                    ['Content-Type' => 'text/csv; charset=UTF-8'],
                );
            });
    }

    protected function getHeaderActions(): array
    {
        return [
            // wf_S17: [ CSV Import <= 500 rows ] beside [ + Enrol ].
            Actions\Action::make('import')
                ->label('CSV import')
                ->icon('heroicon-o-arrow-up-tray')
                ->color('gray')
                ->url(ImportStudents::getUrl()),

            $this->signInCodesAction(),

            Actions\CreateAction::make()
                ->using(function (array $data): User {
                    $data = UserResource::forceSchool($data);

                    // class_id belongs on the student profile, not the users table.
                    $classId = Arr::pull($data, 'class_id');

                    // No password typed: the account gets one nobody knows, and the
                    // welcome email lets its owner choose a real one (UC-18).
                    $welcome = blank($data['password'] ?? null);
                    if ($welcome) {
                        $data['password'] = Hash::make(Str::random(40));
                    }

                    $record = DB::transaction(function () use ($data, $classId): User {
                        $record = User::create($data);
                        UserResource::syncStudentClass($record, $classId);

                        // FR-10.8: an account creation is an auditable event.
                        AuditLog::record(auth()->id(), 'user.created', "user:{$record->id}", [
                            'role' => $record->role->value,
                        ]);

                        return $record;
                    });

                    if ($welcome) {
                        $record->notify(new WelcomeNotification);
                    }

                    return $record;
                }),
        ];
    }
}
