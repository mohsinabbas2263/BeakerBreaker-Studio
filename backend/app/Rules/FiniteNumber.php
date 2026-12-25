<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * SR-07: a reading a student could really have made. JSON may carry 1e999, which PHP
 * reads as infinity: it passes `numeric` and then cannot be stored.
 */
class FiniteNumber implements ValidationRule
{
    public const LIMIT = 1_000_000;

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if (is_numeric($value) && abs((float) $value) > self::LIMIT) {
            $fail('That number is out of range.');
        }
    }
}
