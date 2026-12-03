<?php

namespace App\Services;

use App\Models\ExperimentStep;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Throwable;

/**
 * The avatar's voice: ElevenLabs speaks a step's own lines.
 *
 * Only lines the step already holds can be spoken (its instruction, its pre-authored
 * guidance and its avatar messages), so the paid voice service cannot be used to read
 * out arbitrary text. Each line is made once and kept on the assets disk, named by a
 * hash of the voice, the model and the text; every later student gets the stored file.
 *
 * The assets disk is 'local' (storage/app, served by GET /api/voice/{hash}.mp3) or
 * 's3' (the AWS bucket, served from AWS_URL, which is the Cloudflare CDN address when
 * Cloudflare is in front). Without ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID the
 * lessons are text only, exactly as before (the text is always on screen).
 */
class VoiceService
{
    public const TIMEOUT_SECONDS = 15;

    public function configured(): bool
    {
        return filled(config('services.elevenlabs.key')) && filled(config('services.elevenlabs.voice_id'));
    }

    /** @return list<string> the lines this step may speak */
    public function linesOf(ExperimentStep $step): array
    {
        $lines = [$step->instruction_text, $step->preauthored_guidance];

        foreach ((array) ($step->messages ?? []) as $message) {
            if (is_string($message)) {
                $lines[] = $message;
            }
        }

        return array_values(array_unique(array_filter(
            array_map(fn ($line) => trim((string) $line), $lines),
            fn (string $line) => $line !== ''
        )));
    }

    public function isLineOf(ExperimentStep $step, string $text): bool
    {
        return in_array(trim($text), $this->linesOf($step), true);
    }

    /**
     * The address of the spoken line, made now if it has never been made.
     *
     * @return string|null null when the voice service did not answer
     */
    public function urlFor(string $text): ?string
    {
        $text = trim($text);
        $hash = $this->hashFor($text);
        $path = self::pathFor($hash);
        $disk = $this->disk();

        if (! $disk->exists($path)) {
            $audio = $this->synthesise($text);

            if ($audio === null) {
                return null;
            }

            $disk->put($path, $audio);
        }

        return $this->onS3() ? $disk->url($path) : route('voice.file', ['hash' => $hash]);
    }

    public function hashFor(string $text): string
    {
        return sha1(implode('|', [
            config('services.elevenlabs.voice_id'),
            config('services.elevenlabs.model_id'),
            trim($text),
        ]));
    }

    public static function pathFor(string $hash): string
    {
        return "voice/{$hash}.mp3";
    }

    public function disk(): FilesystemAdapter
    {
        return Storage::disk($this->diskName());
    }

    public function diskName(): string
    {
        return (string) config('services.assets.disk', 'local');
    }

    public function onS3(): bool
    {
        return config("filesystems.disks.{$this->diskName()}.driver") === 's3';
    }

    /** @return string|null the MP3 bytes, or null on any failure (logged) */
    protected function synthesise(string $text): ?string
    {
        $voice = rawurlencode((string) config('services.elevenlabs.voice_id'));

        try {
            $response = Http::withHeaders([
                'xi-api-key' => (string) config('services.elevenlabs.key'),
                'Accept' => 'audio/mpeg',
            ])->timeout(self::TIMEOUT_SECONDS)->post(
                "https://api.elevenlabs.io/v1/text-to-speech/{$voice}?output_format=mp3_44100_128",
                ['text' => $text, 'model_id' => (string) config('services.elevenlabs.model_id')]
            );
        } catch (Throwable $e) {
            Log::warning('Avatar voice not made: ElevenLabs did not answer.', ['error' => $e->getMessage()]);

            return null;
        }

        if ($response->successful() && $response->body() !== '' && str_contains((string) $response->header('Content-Type'), 'audio')) {
            return $response->body();
        }

        Log::warning('Avatar voice not made: ElevenLabs refused.', [
            'status' => $response->status(),
            'error' => mb_substr((string) ($response->json('detail.message') ?? $response->json('detail') ?? ''), 0, 300),
        ]);

        return null;
    }
}
