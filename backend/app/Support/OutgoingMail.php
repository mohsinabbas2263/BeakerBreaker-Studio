<?php

namespace App\Support;

/**
 * Whether this server sends email at all. A school's own server and the free cloud
 * server do not (MAIL_MAILER=log): there, administrators hand out sign-in codes, and
 * making a password link for each imported student would be slow work for nobody.
 */
final class OutgoingMail
{
    /** @return array<int, string> notification channels */
    public static function channels(): array
    {
        return app()->isProduction() && in_array(config('mail.default'), ['log', 'null', null], true) ? [] : ['mail'];
    }
}
