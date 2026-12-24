{{-- The school's licence reminders, on every page of the panel (AdminPanelProvider). --}}
@foreach (\App\Filament\AdminScope::user()?->school?->licenceReminders() ?? [] as $reminder)
    <div role="status" style="margin-top:1rem;padding:.75rem 1rem;border-radius:.75rem;font-weight:600;color:#2D3748;background:{{ $reminder['urgent'] ? '#FFD6C8' : '#FFF9C4' }}">
        {{ $reminder['text'] }}
    </div>
@endforeach
