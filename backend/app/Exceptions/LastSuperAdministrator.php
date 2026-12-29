<?php

namespace App\Exceptions;

use RuntimeException;

/** Without a super administrator nobody could onboard a school or reach a locked one. */
class LastSuperAdministrator extends RuntimeException
{
    public function __construct()
    {
        parent::__construct('Make another super admin first. Then this one can be changed, suspended or deleted.');
    }
}
