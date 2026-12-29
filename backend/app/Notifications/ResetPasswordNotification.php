<?php

namespace App\Notifications;

use App\Support\OutgoingMail;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeEncrypted;
use Illuminate\Contracts\Queue\ShouldQueue;

/**
 * FR-01.3: Laravel's reset email, sent by the queue worker. Encrypted, because the
 * waiting job holds the reset token itself.
 */
class ResetPasswordNotification extends ResetPassword implements ShouldBeEncrypted, ShouldQueue
{
    use Queueable;

    public function via($notifiable): array
    {
        return OutgoingMail::channels();
    }
}
