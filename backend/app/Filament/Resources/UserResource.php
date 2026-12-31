<?php

namespace App\Filament\Resources;

use App\Enums\UserRole;
use App\Exceptions\LastSuperAdministrator;
use App\Exceptions\StudentLimitReached;
use App\Filament\AdminScope;
use App\Filament\Resources\UserResource\Pages;
use App\Models\AuditLog;
use App\Models\SchoolClass;
use App\Models\StudentProfile;
use App\Models\User;
use App\Services\SignInCodeService;
use Filament\Forms;
use Filament\Forms\Form;
use Filament\Notifications\Notification;
use Filament\Resources\Resource;
use Filament\Tables;
use Filament\Support\Exceptions\Halt;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

/**
 * FR-01.5 and FR-10.1: the only place an account comes into existence.
 * FR-01.6 holds because this panel is the administrator's, and the API has no
 * equivalent route. SR-04: a school administrator works on its own school only.
 */
class UserResource extends Resource
{
    /**
     * The form's word for an administrator with no school. Not a role in the database:
     * there a super administrator is an administrator whose school_id is null.
     */
    public const SUPER = 'super_administrator';

    protected static ?string $model = User::class;

    protected static ?string $navigationIcon = 'heroicon-o-users';

    protected static ?string $navigationGroup = 'People';

    protected static ?int $navigationSort = 1;

    public static function form(Form $form): Form
    {
        return $form->schema([
            // live(): the school and class pickers below follow this choice. "Super admin"
            // is a choice of its own, so nobody becomes one because a school was forgotten.
            Forms\Components\Select::make('role')
                ->options(fn () => [
                    UserRole::Student->value => 'Student',
                    UserRole::Teacher->value => 'Teacher',
                    UserRole::Administrator->value => 'School admin',
                ] + (AdminScope::isTeam() ? [self::SUPER => 'Super admin (all schools)'] : []))
                // Checked on the server too: only the choices shown may be sent.
                ->in(fn (Forms\Components\Select $component) => array_keys($component->getOptions()))
                ->required()
                ->native(false)
                ->live(),

            // SR-04: only the project team chooses a school. A school
            // administrator's accounts always land in its own (forceSchool).
            Forms\Components\Select::make('school_id')
                ->relationship('school', 'name')
                ->label('School')
                ->searchable()
                ->preload()
                ->live()
                ->required()
                ->visible(fn (Forms\Get $get) => AdminScope::isTeam() && $get('role') !== self::SUPER)
                ->helperText('This person works in this school only.'),

            Forms\Components\Checkbox::make('confirm_super')
                ->label('Yes, this person may see and change every school')
                ->helperText('A super admin sees the students of all schools, sets licences and can make other super admins. For the project team only.')
                ->accepted()
                ->validationMessages(['accepted' => 'Tick this to make a super admin.'])
                ->dehydrated(false)
                ->visible(fn (Forms\Get $get, ?User $record) => $get('role') === self::SUPER && ! $record?->isTeamAdministrator()),

            Forms\Components\TextInput::make('display_name')
                ->required()
                ->maxLength(60),

            Forms\Components\Select::make('avatar_key')
                ->label('Avatar')
                ->options(User::AVATARS)
                ->placeholder('Chosen by the student')
                ->native(false)
                ->helperText('Leave empty: a student chooses at the first sign-in, and can change it later on their profile.'),

            Forms\Components\TextInput::make('email')
                ->email()
                ->required()
                ->unique(ignoreRecord: true),

            // SR-01: hashed here. Left blank on create, the new account is sent a
            // welcome email with a link to choose its own password (UC-18), so the
            // administrator never knows it. Left blank on edit, the hash is kept.
            Forms\Components\TextInput::make('password')
                ->password()
                ->revealable()
                ->dehydrateStateUsing(fn (?string $state) => filled($state) ? Hash::make($state) : null)
                ->dehydrated(fn (?string $state) => filled($state))
                ->minLength(8)
                ->helperText(fn (string $operation) => $operation === 'create'
                    ? 'Leave blank to email them a link where they choose their own password. For someone with no email, leave it blank too and give them a sign-in code from the list.'
                    : 'Leave blank to keep the current password.'),

            Forms\Components\Select::make('status')
                ->options(['active' => 'Active', 'suspended' => 'Suspended'])
                ->default('active')
                ->required()
                ->native(false)
                ->helperText('Suspending an account invalidates its tokens on the next request (SR-05).'),

            // FR-10.1: a student belongs to a class, which drives the class
            // leaderboard (FR-07.1) and the teacher's reach (FR-09.1). Saved onto
            // the student profile by ManageUsers, not onto the users table.
            Forms\Components\Select::make('class_id')
                ->label('Class (students only)')
                ->options(fn (Forms\Get $get) => SchoolClass::query()
                    ->when(AdminScope::schoolId() ?? $get('school_id'), fn (Builder $q, $schoolId) => $q->where('school_id', $schoolId))
                    ->orderBy('title')
                    ->pluck('title', 'id'))
                ->searchable()
                ->visible(fn (Forms\Get $get) => self::isStudentRole($get('role'))),
        ]);
    }

    public static function isStudentRole(mixed $role): bool
    {
        return ($role instanceof UserRole ? $role->value : $role) === UserRole::Student->value;
    }

    /**
     * SR-04: a school administrator's accounts belong to its school, whatever the form sent.
     * The project team's belong to the school chosen, or to none for a super administrator.
     */
    public static function forceSchool(array $data): array
    {
        $super = ($data['role'] ?? null) === self::SUPER;

        if ($super) {
            $data['role'] = UserRole::Administrator->value;
        }

        if (AdminScope::schoolId() !== null) {
            $data['school_id'] = AdminScope::schoolId();
        } elseif ($super) {
            $data['school_id'] = null;
        } elseif (blank($data['school_id'] ?? null)) {
            throw ValidationException::withMessages(['school_id' => 'Choose a school.']);
        }

        return $data;
    }

    /**
     * Saves in one transaction. At the licence's student limit nothing is saved, the form
     * stays open and the administrator reads why (User::booted).
     */
    public static function withinLimit(\Closure $save): mixed
    {
        try {
            return DB::transaction($save);
        } catch (StudentLimitReached $e) {
            Notification::make()->title('Student limit reached')->body($e->getMessage())->danger()->persistent()->send();

            throw new Halt;
        } catch (LastSuperAdministrator $e) {
            Notification::make()->title('This is the last super admin')->body($e->getMessage())->danger()->persistent()->send();

            throw new Halt;
        }
    }

    /**
     * Writes the form's class choice onto the student's profile. Every student
     * gets a profile, with or without a class.
     */
    public static function syncStudentClass(User $user, mixed $classId): void
    {
        if (! $user->isStudent()) {
            return;
        }

        // SR-04: a student joins a class of their own school only, whatever the request carried.
        if (filled($classId) && ! SchoolClass::whereKey($classId)->where('school_id', $user->school_id)->exists()) {
            throw ValidationException::withMessages(['class_id' => "That class is not in this student's school."]);
        }

        StudentProfile::updateOrCreate(
            ['user_id' => $user->id],
            ['class_id' => filled($classId) ? (int) $classId : null],
        );
    }

    public static function table(Table $table): Table
    {
        return $table
            ->columns([
                Tables\Columns\TextColumn::make('display_name')->label('Name')->searchable()->sortable(),
                Tables\Columns\TextColumn::make('email')->searchable()->toggleable(),
                Tables\Columns\TextColumn::make('role')->badge()->sortable()
                    ->formatStateUsing(fn (User $record) => match (true) {
                        $record->isTeamAdministrator() => 'Super admin',
                        $record->isAdministrator() => 'School admin',
                        default => ucfirst($record->role->value),
                    }),
                Tables\Columns\TextColumn::make('profile.schoolClass.title')->label('Class')->toggleable(),
                Tables\Columns\TextColumn::make('school.name')->label('School')->toggleable()
                    ->visible(fn () => AdminScope::isTeam()),
                Tables\Columns\TextColumn::make('profile.total_points')->label('Points')->sortable(),
                Tables\Columns\TextColumn::make('status')
                    ->badge()
                    ->color(fn (string $state) => $state === 'active' ? 'success' : 'danger'),
                Tables\Columns\TextColumn::make('last_login_at')->dateTime()->label('Last login')->toggleable(),
                Tables\Columns\TextColumn::make('deleted_at')->dateTime()->label('Deleted')->toggleable(isToggledHiddenByDefault: true),
            ])
            ->filters([
                Tables\Filters\SelectFilter::make('role')->options([
                    'student' => 'Student', 'teacher' => 'Teacher', 'administrator' => 'Administrator',
                ]),
                Tables\Filters\SelectFilter::make('status')->options([
                    'active' => 'Active', 'suspended' => 'Suspended',
                ]),
                Tables\Filters\TrashedFilter::make(),
            ])
            ->actions([
                Tables\Actions\EditAction::make()
                    ->mutateRecordDataUsing(function (array $data, User $record): array {
                        $data['class_id'] = $record->profile?->class_id;

                        if ($record->isTeamAdministrator()) {
                            $data['role'] = self::SUPER;
                        }

                        return $data;
                    })
                    ->using(function (User $record, array $data): User {
                        $data = self::forceSchool($data);
                        $classId = Arr::pull($data, 'class_id');

                        return self::withinLimit(function () use ($record, $data, $classId): User {
                            $record->update($data);
                            self::syncStudentClass($record, $classId);

                            // FR-10.8: every administrative account operation is recorded.
                            AuditLog::record(auth()->id(), 'user.updated', "user:{$record->id}");

                            return $record;
                        });
                    }),
                self::signInCodeAction(),
                // FR-01.5: deletion is a soft delete, recoverable for 30 days.
                Tables\Actions\DeleteAction::make()
                    ->using(fn (User $record) => self::withinLimit(fn () => $record->delete()))
                    ->after(fn (User $record) => AuditLog::record(auth()->id(), 'user.deleted', "user:{$record->id}")),
                Tables\Actions\RestoreAction::make()
                    ->using(fn (User $record) => self::withinLimit(fn () => $record->restore()))
                    ->after(fn (User $record) => AuditLog::record(auth()->id(), 'user.restored', "user:{$record->id}")),
            ])
            ->defaultSort('display_name');
    }

    /**
     * For someone with no email, or who forgot their password where none can be sent:
     * a code to choose a new one. The administrator never sees the password itself.
     */
    public static function signInCodeAction(): Tables\Actions\Action
    {
        return Tables\Actions\Action::make('signInCode')
            ->label('Sign-in code')
            ->icon('heroicon-o-key')
            ->visible(fn (User $record) => $record->isActive() && ! $record->trashed() && $record->id !== auth()->id())
            ->requiresConfirmation()
            ->modalHeading(fn (User $record) => "A sign-in code for {$record->display_name}")
            ->modalDescription('Whoever has this code can choose a new password for the account. Give it to them in person. It works once.')
            ->modalSubmitActionLabel('Show the code')
            ->action(function (User $record): void {
                $codes = app(SignInCodeService::class);

                AuditLog::record(auth()->id(), 'user.sign_in_code', "user:{$record->id}", [], request()->ip());

                Notification::make()
                    ->title($codes->codeFor($record))
                    ->body("For {$record->email}. Portal: Sign in, then \"I have a sign-in code\". Works until {$codes->validUntil()->format('j M Y')}.")
                    ->success()
                    ->persistent()
                    ->send();
            });
    }

    public static function getEloquentQuery(): Builder
    {
        // SR-04: a school administrator lists, edits and deletes its own school's accounts only.
        return AdminScope::bySchoolColumn(parent::getEloquentQuery()->withoutGlobalScopes([
            \Illuminate\Database\Eloquent\SoftDeletingScope::class,
        ]));
    }

    public static function getPages(): array
    {
        return ['index' => Pages\ManageUsers::route('/')];
    }
}
