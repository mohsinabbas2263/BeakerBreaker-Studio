<?php

namespace App\Models;

use App\Jobs\SendPushNotification;
use App\Services\FcmService;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Notification extends Model
{
    use HasFactory;

    public $timestamps = false;

    protected $fillable = [
        'user_id', 'notification_type', 'subject', 'body', 'payload', 'created_at', 'read_at',
    ];

    protected function casts(): array
    {
        return ['payload' => 'array', 'created_at' => 'datetime', 'read_at' => 'datetime'];
    }

    /**
     * FR-09.6: every new notification is also pushed to the student's phone once FCM
     * is set up. After the commit, so the job never looks for a row that a rolled
     * back transaction took away.
     */
    protected static function booted(): void
    {
        static::created(function (Notification $notification) {
            if (app(FcmService::class)->configured()) {
                SendPushNotification::dispatch($notification->id)->afterCommit();
            }
        });
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
