# Laravel 12 API and Filament admin, PHP 8.3 FPM. Built from the repository root:
#   docker compose -f deploy/docker-compose.yml build
# Target "app" serves three roles (app, queue, scheduler); the command differs.
# Target "school-web" is the same with the web portal inside (docs/school-server.md).
# Target "web" is nginx with a fresh copy of public/ from the same build, so the
# admin panel's assets are never stale after a deploy.

FROM composer:2.8 AS vendor
WORKDIR /app
COPY backend/composer.json backend/composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --prefer-dist --no-interaction --ignore-platform-reqs

FROM php:8.3-fpm-alpine AS app

RUN apk add --no-cache icu-dev libzip-dev oniguruma-dev libpq-dev $PHPIZE_DEPS \
 && docker-php-ext-install pdo_mysql pdo_pgsql intl zip opcache bcmath pcntl \
 && pecl install redis \
 && docker-php-ext-enable redis \
 && apk del $PHPIZE_DEPS

# Production PHP: no error display, OPcache on (NFR-01).
RUN cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
 && printf 'opcache.enable=1\nopcache.memory_consumption=192\nopcache.max_accelerated_files=20000\nopcache.validate_timestamps=0\nexpose_php=Off\nmemory_limit=256M\n' \
    > "$PHP_INI_DIR/conf.d/zz-beaker.ini"

WORKDIR /var/www/html
COPY --from=composer:2.8 /usr/bin/composer /usr/bin/composer
COPY --from=vendor /app/vendor ./vendor
COPY backend/ ./

# filament:upgrade publishes the admin panel's CSS and JS into public/.
RUN composer dump-autoload --optimize --no-dev \
 && php artisan package:discover --ansi \
 && php artisan filament:upgrade \
 && chown -R www-data:www-data storage bootstrap/cache

USER www-data
CMD ["php-fpm"]

FROM nginx:stable-alpine AS web
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=app /var/www/html/public /var/www/html/public

# The web portal as plain files, built for the address it is served from ("/api").
FROM node:22-alpine AS portal
WORKDIR /web
ENV NEXT_TELEMETRY_DISABLED=1
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build:school

# docker-compose.school.yml: the portal, the API and the admin panel on one address.
FROM web AS school-web
COPY deploy/nginx.school.conf /etc/nginx/conf.d/default.conf
COPY deploy/nginx.front.login.conf /etc/nginx/front.conf
COPY --from=portal /web/school-headers.conf /etc/nginx/school-headers.conf
COPY --from=portal /web/out /var/www/portal

# The free cloud server (docs/free-cloud.md): nginx and PHP in one container, because a
# free plan gives one container. It is the last target, so it is what Render builds.
FROM app AS free
USER root
RUN apk add --no-cache nginx
COPY deploy/free/nginx.conf /etc/nginx/nginx.conf
COPY deploy/free/php-fpm.conf /usr/local/etc/php-fpm.d/zzz-free.conf
COPY deploy/free/start.sh /usr/local/bin/start-free
USER www-data
EXPOSE 10000
CMD ["sh", "/usr/local/bin/start-free"]
