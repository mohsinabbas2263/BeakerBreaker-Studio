<?php

namespace App\Jobs;

use App\Models\StudentProfile;
use App\Services\LiveClassService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/**
 * FR-09.3: tells the teachers watching this student's class that the student's row
 * changed. Queued, so a student's move is never slowed by a call to Pusher.
 */
class BroadcastStudentChange implements ShouldQueue
{
    use Queueable;

    public int $tries = 2;

    public function __construct(public int $userId) {}

    public function handle(LiveClassService $live): void
    {
        $classId = StudentProfile::where('user_id', $this->userId)->value('class_id');

        if (! $classId) {
            return;   // a student in no class appears on no monitor
        }

        // Only the id. The teacher's page fetches the row itself, through the same
        // FR-09.1 check as every other request, so no student data goes to Pusher.
        $live->trigger(LiveClassService::channelFor((int) $classId), 'student.updated', [
            'student_id' => $this->userId,
        ]);
    }
}
