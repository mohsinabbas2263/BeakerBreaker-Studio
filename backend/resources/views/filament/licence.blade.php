{{-- The school's licence reminders, on every page of the panel (AdminPanelProvider). --}}
@if (\App\Filament\AdminScope::user() && app(\App\Services\ClockGuard::class)->turnedBack())
    <div role="alert" style="margin-top:1rem;padding:.75rem 1rem;border-radius:.75rem;font-weight:600;color:#2D3748;background:#FFD6C8">
        The date on this computer is wrong: it says {{ now()->timezone(config('app.display_timezone'))->format('j F Y, g:i a') }}. Students and teachers cannot sign in until it is corrected. Nothing has been deleted.
    </div>
@endif
@foreach (\App\Filament\AdminScope::user()?->school?->licenceReminders() ?? [] as $reminder)
    <div role="status" style="margin-top:1rem;padding:.75rem 1rem;border-radius:.75rem;font-weight:600;color:#2D3748;background:{{ $reminder['urgent'] ? '#FFD6C8' : '#FFF9C4' }}">
        {{ $reminder['text'] }}
    </div>
@endforeach
