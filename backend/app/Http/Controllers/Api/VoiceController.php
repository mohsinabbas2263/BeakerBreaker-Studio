<?php

namespace App\Http\Controllers\Api;

use App\Models\ExperimentStep;
use App\Services\ExperimentAccessService;
use App\Services\VoiceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * The avatar's voice (VoiceService). A student asks for one of the current step's own
 * lines to be spoken and gets back the address of the audio.
 */
class VoiceController extends Controller
{
    public function __construct(
        protected VoiceService $voice,
        protected ExperimentAccessService $access,
    ) {}

    /** POST /steps/{step}/voice  { text }  →  { url } */
    public function step(Request $request, ExperimentStep $step): JsonResponse
    {
        $data = $request->validate(['text' => ['required', 'string', 'max:1000']]);

        // The same gates as the step itself (FR-02.3, licensing).
        $check = $this->access->check($request->user(), $step->experiment);

        if (! $check['allowed']) {
            return response()->json(['message' => $check['reason'], 'code' => $check['code']], 403);
        }

        if (! $this->voice->configured()) {
            return $this->unavailable();
        }

        if (! $this->voice->isLineOf($step, $data['text'])) {
            return response()->json([
                'message' => 'Only the lines of this step can be spoken.',
                'code' => 'not_a_step_line',
            ], 422);
        }

        $url = $this->voice->urlFor($data['text']);

        return $url ? response()->json(['url' => $url]) : $this->unavailable();
    }

    /** GET /voice/{hash}.mp3 — a stored line, from the local disk. */
    public function file(string $hash): Response
    {
        $disk = $this->voice->disk();
        $path = VoiceService::pathFor($hash);

        abort_unless($disk->exists($path), 404);

        // The name is a hash of the voice and the text, so a file never changes.
        return $disk->response($path, "{$hash}.mp3", [
            'Content-Type' => 'audio/mpeg',
            'Cache-Control' => 'public, max-age=31536000, immutable',
        ]);
    }

    private function unavailable(): JsonResponse
    {
        return response()->json([
            'message' => "Beaky's voice is not available right now. The text is on screen.",
            'code' => 'voice_unavailable',
        ], 503);
    }
}
