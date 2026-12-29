<?php

namespace App\Providers\Filament;

use App\Filament\InitialsAvatar;
use App\Http\Middleware\FilamentAdminsOnly;
use Filament\FontProviders\LocalFontProvider;
use Filament\Http\Middleware\Authenticate;
use Filament\Http\Middleware\AuthenticateSession;
use Filament\Http\Middleware\DisableBladeIconComponents;
use Filament\Http\Middleware\DispatchServingFilamentEvent;
use Filament\Pages\Dashboard;
use Filament\Panel;
use Filament\PanelProvider;
use Filament\Support\Colors\Color;
use Filament\View\PanelsRenderHook;
use Illuminate\Cookie\Middleware\AddQueuedCookiesToResponse;
use Illuminate\Cookie\Middleware\EncryptCookies;
use Illuminate\Foundation\Http\Middleware\ConvertEmptyStringsToNull;
use Illuminate\Foundation\Http\Middleware\VerifyCsrfToken;
use Illuminate\Routing\Middleware\SubstituteBindings;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\View\Middleware\ShareErrorsFromSession;

class AdminPanelProvider extends PanelProvider
{
    public function panel(Panel $panel): Panel
    {
        return $panel
            ->default()
            ->id('admin')
            ->path('admin')
            ->login(\App\Filament\Pages\Auth\Login::class)
            ->colors([
                'primary' => Color::hex('#4FC3F7'),
                'success' => Color::hex('#4CAF82'),
                'warning' => Color::hex('#FF8A50'),
            ])
            ->brandName('Beaker Breakers Studio')
            ->brandLogo(fn () => view('filament.brand'))
            ->brandLogoHeight('2.5rem')
            // Both from this server: the panel works with no internet, and no outside
            // company learns who opens it.
            ->font('Inter', url: asset('fonts/inter.css'), provider: LocalFontProvider::class)
            ->defaultAvatarProvider(InitialsAvatar::class)
            ->favicon(asset('images/favicon.png'))
            ->discoverResources(in: app_path('Filament/Resources'), for: 'App\\Filament\\Resources')
            ->discoverPages(in: app_path('Filament/Pages'), for: 'App\\Filament\\Pages')
            ->pages([Dashboard::class])
            ->discoverWidgets(in: app_path('Filament/Widgets'), for: 'App\\Filament\\Widgets')
            // The licence's end and the number of students, in advance (School::licenceReminders).
            ->renderHook(PanelsRenderHook::CONTENT_START, fn () => view('filament.licence'))
            ->renderHook(PanelsRenderHook::HEAD_END, fn () => view('filament.wait-for-script'))
            ->middleware([
                EncryptCookies::class,
                AddQueuedCookiesToResponse::class,
                StartSession::class,
                AuthenticateSession::class,
                ShareErrorsFromSession::class,
                // The panel signs in with a session cookie, so every form post on
                // it needs a CSRF token; without this a page on another site could
                // post to the panel's own routes (logout) as the signed-in administrator.
                VerifyCsrfToken::class,
                SubstituteBindings::class,
                DisableBladeIconComponents::class,
                DispatchServingFilamentEvent::class,
                ConvertEmptyStringsToNull::class,
            ])
            ->authMiddleware([
                Authenticate::class,
                // FR-01.1 and SR-04: only an administrator reaches the panel.
                FilamentAdminsOnly::class,
            ]);
    }
}
