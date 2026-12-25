<?php

namespace App\Filament\Pages\Auth;

use App\Support\LoginThrottle;
use Filament\Http\Responses\Auth\Contracts\LoginResponse;
use Filament\Notifications\Notification;
use Filament\Pages\Auth\Login as BaseLogin;
use Illuminate\Validation\ValidationException;

/**
 * FR-01.4 on the administrator panel too: after 5 failed attempts within 15
 * minutes, further sign-ins to that account from that address are refused. The counter is the
 * same one the API login uses, so failures on the portal and the panel add up.
 * Filament's own limit (5 a minute) stays in place underneath.
 */
class Login extends BaseLogin
{
    public function authenticate(): ?LoginResponse
    {
        $email = $this->data['email'] ?? '';
        $throttle = new LoginThrottle(request()->ip(), is_string($email) ? $email : '');

        if ($seconds = $throttle->blockedFor()) {
            $minutes = (int) ceil($seconds / 60);

            Notification::make()
                ->title('Too many failed attempts')
                ->body("Sign-in to this account is paused. Try again in {$minutes} minute(s).")
                ->danger()
                ->send();

            return null;
        }

        try {
            $response = parent::authenticate();
        } catch (ValidationException $e) {
            $throttle->failed();

            throw $e;
        }

        if ($response !== null) {
            $throttle->succeeded();
        }

        return $response;
    }
}
