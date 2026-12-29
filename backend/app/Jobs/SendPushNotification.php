<?php

namespace App\Jobs;

use App\Models\Notification;
use App\Services\FcmService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/**
 * FR-09.6: a new notification also goes to the student's phone, through FCM.
 *
 * Queued, so a teacher assigning a task to forty students is not kept waiting for
 * forty calls to Google. The queue worker picks it up within a second or two, well
 * inside the 60 seconds FR-09.6 allows.
 */
class SendPushNotification implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public function __construct(public int $notificationId) {}

    public function handle(FcmService $fcm): void
    {
        $notification = Notification::find($this->notificationId);

        if (! $notification) {
            return;
        }

        $fcm->sendToUser($notification->user_id, $notification->subject, $notification->body, [
            'notification_id' => $notification->id,
            'type' => $notification->notification_type,
            'url' => '/notifications',
        ]);
    }
}
