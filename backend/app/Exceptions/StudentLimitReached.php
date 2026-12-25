<?php

namespace App\Exceptions;

use App\Models\School;
use RuntimeException;

/** Licensing (decided by Rabail, 25 Dec 2026): no more students than the licence allows. */
class StudentLimitReached extends RuntimeException
{
    public function __construct(School $school)
    {
        parent::__construct(
            "The licence allows {$school->student_cap} active students and the school has {$school->studentCount()}. "
            .'Increase the licence to add more.'
        );
    }
}
