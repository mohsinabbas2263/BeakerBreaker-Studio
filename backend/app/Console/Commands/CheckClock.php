<?php

namespace App\Console\Commands;

use App\Services\ClockGuard;
use Illuminate\Console\Command;

/** Every hour on a school's own server; by hand after its clock was corrected. */
class CheckClock extends Command
{
    protected $signature = 'clock:check';

    protected $description = "Check that the clock of a school's own server was not turned back";

    public function handle(ClockGuard $clock): int
    {
        if (! $clock->enabled()) {
            $this->info('The clock check is off on this server.');

            return self::SUCCESS;
        }

        $internet = $clock->checkWithInternet();
        $back = $clock->turnedBack();

        $this->line('Clock of this computer: '.now()->toDateTimeString().' UTC');
        $this->line('Latest time seen:       '.$clock->latestSeen()->toDateTimeString().' UTC');
        $this->line('Compared with internet: '.$internet);

        if ($back) {
            $this->error('The clock is behind. Students and teachers are stopped until it is right.');

            return self::FAILURE;
        }

        $this->info('The clock is accepted.');

        return self::SUCCESS;
    }
}
