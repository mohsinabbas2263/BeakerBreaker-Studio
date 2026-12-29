<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Api\Concerns\ScopesToTaughtClasses;
use App\Models\SchoolClass;
use App\Services\LiveClassService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * FR-09.3 with FR-09.1: Pusher asks here before a teacher's browser may listen to a
 * class. The answer is the same server-side check every teacher route makes: a
 * teacher not assigned to the class is refused, and the refusal is audited.
 */
class LiveClassController extends Controller
{
    use ScopesToTaughtClasses;

    public function __construct(protected LiveClassService $live) {}

    public function auth(Request $request): JsonResponse
    {
        $data = $request->validate([
            'socket_id' => ['required', 'string', 'max:100', 'regex:/^\d+\.\d+$/'],
            'channel_name' => ['required', 'string', 'max:100', 'regex:/^private-class\.\d+$/'],
        ]);

        if (! $this->live->configured()) {
            return response()->json([
                'message' => 'Live updates are not set up.',
                'code' => 'live_unavailable',
            ], 503);
        }

        $class = SchoolClass::findOrFail((int) substr($data['channel_name'], strlen('private-class.')));
        $this->authorizeClass($request, $class);

        return response()->json([
            'auth' => $this->live->authorizeSocket($data['socket_id'], $data['channel_name']),
        ]);
    }
}
