<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Licensing (decided by Rabail, 24 Dec 2026): once a school's last licensed day is over,
 * its students and teachers are stopped at once, also those already signed in. The 401
 * makes the portal and the phone app go to the sign-in page, where AuthController::login
 * gives the reason. Nothing is deleted: a new date in Schools opens everything again.
 *
 * Administrators are not stopped, so the school can still read the notice and take its
 * reports and certificates (FR-10.5, FR-10.7).
 */
class EnsureLicence
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($request->user()?->stoppedByLicence()) {
            return response()->json([
                'code' => 'licence_ended',
                'message' => $request->user()->school->licenceEndedMessage(),
            ], 401);
        }

        return $next($request);
    }
}
