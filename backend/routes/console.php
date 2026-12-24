<?php

use Illuminate\Support\Facades\Schedule;

// FR-09.5: an assignment becomes overdue with no teacher action.
Schedule::command('assignments:mark-overdue')->everyFifteenMinutes();

// Licensing: the school hears before its licence ends, not on the day.
Schedule::command('licence:remind')->dailyAt('09:00')->timezone('Asia/Karachi');
