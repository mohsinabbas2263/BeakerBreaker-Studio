<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Headers every response carries.
 *
 * SR-02: in production the browser is told to use HTTPS only (HSTS), so a student on a
 * school network cannot be dropped to plain HTTP. TLS 1.3 itself is set at the proxy
 * (deploy/Caddyfile). The rest stop the API being framed, sniffed or leaking the URL.
 */
class SecurityHeaders
{
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        $response->headers->set('X-Content-Type-Options', 'nosniff');
        $response->headers->set('X-Frame-Options', 'DENY');
        $response->headers->set('Referrer-Policy', 'strict-origin-when-cross-origin');

        $response->headers->set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
        $response->headers->set('Content-Security-Policy', $this->contentPolicy($request));

        if (app()->isProduction()) {
            $response->headers->set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        }

        return $response;
    }

    /**
     * The API answers with data, so nothing in an answer may load or run. The panel's
     * own scripts (Livewire and Alpine) need inline code and eval, so what its policy
     * mainly does is keep everything on this server: a script that slipped into a page
     * could not load more code from outside, or send what it read to another site.
     */
    private function contentPolicy(Request $request): string
    {
        if ($request->is('api/*')) {
            return "default-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'";
        }

        return implode('; ', [
            "default-src 'self'",
            "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
            "style-src 'self' 'unsafe-inline'",
            "img-src 'self' data: blob:",
            "font-src 'self' data:",
            "connect-src 'self'",
            "worker-src 'self' blob:",
            "object-src 'none'",
            "base-uri 'self'",
            "form-action 'self'",
            "frame-ancestors 'none'",
        ]);
    }
}
