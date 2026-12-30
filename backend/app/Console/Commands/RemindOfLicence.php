<?php

namespace App\Console\Commands;

use App\Enums\UserRole;
use App\Models\School;
use App\Models\User;
use App\Notifications\LicenceEndingNotification;
use Illuminate\Console\Command;

/** Runs once a day. Emails a school's administrators 30, 7 and 1 days before the end. */
class RemindOfLicence extends Command
{
    public const DAYS = [30, 7, 1];

    protected $signature = 'licence:remind';

    protected $description = 'Email school administrators whose licence ends in 30, 7 or 1 days';

    public function handle(): int
    {
        $sent = 0;

        foreach (School::all() as $school) {
            if (! in_array($school->licenceDaysLeft(), self::DAYS, true)) {
                continue;
            }

            foreach (User::where('school_id', $school->id)->where('role', UserRole::Administrator)->where('status', 'active')->get() as $admin) {
                $admin->notify(new LicenceEndingNotification);
                $sent++;
            }
        }

        $this->info("{$sent} licence reminder(s).");

        return self::SUCCESS;
    }
}
