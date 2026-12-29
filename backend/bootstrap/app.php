<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\MethodNotAllowedHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware) {
        // SR-04: role checks run on the server, never in the client.
        $middleware->alias([
            'role' => \App\Http\Middleware\EnsureRole::class,
            'licence' => \App\Http\Middleware\EnsureLicence::class,
        ]);

        // SR-02: security headers on every response, HSTS in production.
        $middleware->append(\App\Http\Middleware\SecurityHeaders::class);

        // Behind the TLS proxy (deploy/Caddyfile) the app sees plain HTTP from the proxy;
        // trusting it is what makes request URLs and secure cookies come out as https.
        // The path prefix header is left out: this app is never served under one, and a
        // forged prefix ends up inside generated links.
        $middleware->trustProxies(at: '*', headers: Request::HEADER_X_FORWARDED_FOR
            | Request::HEADER_X_FORWARDED_HOST
            | Request::HEADER_X_FORWARDED_PORT
            | Request::HEADER_X_FORWARDED_PROTO);

        // SR-03: the API has no sign-in page to send a visitor to; it answers 401. Without
        // this, a request that did not ask for JSON looked for one and got an error 500.
        $middleware->redirectGuestsTo(fn (Request $request) => $request->is('api/*') ? null : '/admin/login');
    })
    ->withExceptions(function (Exceptions $exceptions) {
        // Every API answer is JSON, whatever the caller asked for.
        $exceptions->shouldRenderJsonWhen(fn (Request $request) => $request->is('api/*') || $request->expectsJson());

        // The panel's forms are sent by its script. On a slow connection someone can press
        // the button before the script is there; the browser then posts the form to the page
        // itself, which was an error 405. Show the page again. Nothing that was sent is read.
        $exceptions->render(fn (MethodNotAllowedHttpException $e, Request $request) => $request->isMethod('POST') && $request->is('admin', 'admin/*') && ! $request->expectsJson()
            ? redirect()->to($request->url(), 303)
            : null);
    })->create();
