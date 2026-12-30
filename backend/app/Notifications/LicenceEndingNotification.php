<?php

namespace App\Notifications;

use App\Models\User;
use App\Support\OutgoingMail;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** The same reminders the panel shows, by email, where the server sends email. */
class LicenceEndingNotification extends Notification implements ShouldQueue
{
    use Queueable;

    public function via(object $notifiable): array
    {
        return OutgoingMail::channels();
    }

    public function toMail(object $notifiable): MailMessage
    {
        /** @var User $notifiable */
        $mail = (new MailMessage)
            ->subject('Your Beaker Breakers Studio licence')
            ->greeting("Assalam o Alaikum, {$notifiable->display_name}!");

        foreach ($notifiable->school->licenceReminders() as $reminder) {
            $mail->line($reminder['text']);
        }

        return $mail->line('Please contact the Beaker Breakers team to renew.');
    }
}
