@echo off
setlocal DisableDelayedExpansion
rem ==========================================================
rem  Beaker Breakers Studio - ek click se sab kuch start
rem  Backend (Laravel)  : http://localhost:8000
rem  Web (Next.js)      : http://localhost:3000
rem  Is file ko project ke main folder mein hi rehne dein.
rem ==========================================================
set "ROOT=%~dp0"
if "%~1"=="_bbsrun" goto run_%~2

title Beaker Breakers Studio
cd /d "%ROOT%"
echo.
echo  ============================================
echo     BEAKER BREAKERS STUDIO - start ho raha hai
echo  ============================================
echo.

if not exist "%ROOT%backend\artisan" goto err_folder
if not exist "%ROOT%web\package.json" goto err_folder

rem ---- PHP 8.3+ dhoondo (Laragon, phir PATH) ----
set "PHP="
set "OLDPHP="
for /d %%D in (C:\laragon\bin\php\php-8*) do call :tryphp "%%D\php.exe"
if not defined PHP for /f "delims=" %%P in ('where php.exe 2^>nul') do call :tryphp "%%P"
if not defined PHP goto err_php
echo  [OK] PHP:  %PHP%

rem ---- Node dhoondo ----
where node.exe >nul 2>nul
if errorlevel 1 set "PATH=C:\Program Files\nodejs;%PATH%"
where node.exe >nul 2>nul
if errorlevel 1 goto err_node
echo  [OK] Node mil gaya

if not exist "%ROOT%backend\vendor\autoload.php" goto err_vendor
if not exist "%ROOT%backend\.env" goto err_env
if not exist "%ROOT%backend\database\database.sqlite" goto err_db

rem ---- Web packages: sirf pehli dafa ----
if exist "%ROOT%web\node_modules\.package-lock.json" goto packages_ok
echo.
echo  Pehli dafa: web packages install ho rahe hain.
echo  Internet on rakhein. Kuch minute lag sakte hain, window band na karein...
echo.
cd /d "%ROOT%web"
call npm.cmd ci
if errorlevel 1 goto err_npm
cd /d "%ROOT%"
:packages_ok
echo  [OK] Web packages ready
echo.

rem ---- Backend ----
curl.exe -s -m 20 http://127.0.0.1:8000/ 2>nul | find "Beaker Breakers" >nul
if not errorlevel 1 goto backend_up
curl.exe -s -o nul -m 20 http://127.0.0.1:8000/ 2>nul
if not errorlevel 7 goto err_port8000
if errorlevel 8 goto err_port8000
rem Redis (leaderboard ke liye) Laragon ke andar hota hai. Na mile to leaderboard database se chalta hai.
set "REDIS="
if exist "C:\laragon\bin\redis\redis-server.exe" set "REDIS=C:\laragon\bin\redis\redis-server.exe"
for /d %%D in (C:\laragon\bin\redis\*) do if exist "%%D\redis-server.exe" set "REDIS=%%D\redis-server.exe"
netstat -ano -p tcp 2>nul | find ":6379 " | find "LISTENING" >nul
if not errorlevel 1 goto redis_up
if not defined REDIS goto redis_none
start "Beaker Breakers - Redis" /min cmd /c call "%~f0" _bbsrun redis
:redis_up
echo  [OK] Redis (leaderboard)
goto redis_done
:redis_none
echo  [i] Redis nahi mila, leaderboard database se chalega
:redis_done
echo  Backend start ho raha hai...
start "Beaker Breakers - Backend" /min cmd /c call "%~f0" _bbsrun backend
start "Beaker Breakers - Queue" /min cmd /c call "%~f0" _bbsrun queue
start "Beaker Breakers - Schedule" /min cmd /c call "%~f0" _bbsrun schedule
call :waitfor http://127.0.0.1:8000/up
if errorlevel 1 goto err_backend
:backend_up
echo  [OK] Backend chal raha hai

rem ---- Web ----
curl.exe -s -L -m 60 http://127.0.0.1:3000/login 2>nul | find "Beaker Breakers" >nul
if not errorlevel 1 goto web_up
curl.exe -s -o nul -m 20 http://127.0.0.1:3000/ 2>nul
if not errorlevel 7 goto err_port3000
if errorlevel 8 goto err_port3000
cd /d "%ROOT%web"
rem Code badla ho to web ko dobara tayyar karo. Tayyar web dev mode se kai guna tez chalti hai.
if not exist ".next\BUILD_ID" goto web_build
powershell -NoProfile -Command "$b = Get-Item '.next\BUILD_ID' -ErrorAction SilentlyContinue; if (-not $b) { exit 1 }; $n = Get-ChildItem app,components,lib,public,package.json,next.config.js,tailwind.config.ts,.env.local -Recurse -File | Where-Object { $_.LastWriteTime -gt $b.LastWriteTime } | Select-Object -First 1; if ($n) { exit 1 }; exit 0"
if not errorlevel 1 goto web_built
:web_build
echo  Naya code mila: web tayyar ho rahi hai. Ek do minute lagte hain...
if exist ".next\BUILD_ID" del ".next\BUILD_ID"
call npm.cmd run build >"%TEMP%\bb-build.log" 2>&1
if errorlevel 1 echo  [!] Web tayyar nahi ho saki, is liye dev mode mein chalegi. Wajah: %TEMP%\bb-build.log
:web_built
cd /d "%ROOT%"
echo  Web start ho rahi hai...
start "Beaker Breakers - Web" /min cmd /c call "%~f0" _bbsrun web
call :waitfor http://127.0.0.1:3000/login
if errorlevel 1 goto err_web
:web_up
echo  [OK] Web chal rahi hai

start "" http://localhost:3000
echo.
echo  ============================================
echo   SAB CHAL GAYA!
echo   Student/Teacher : http://localhost:3000
echo   Admin panel     : http://localhost:8000/admin
echo  ============================================
echo.
echo  Kaam ke dauran yeh window khuli rehne dein.
echo  Sab kuch BAND karne ke liye yahan koi bhi key dabayein.
pause >nul
echo.
echo  Band ho raha hai...
call :stopall
exit /b 0

rem ==================== Helpers ====================
:tryphp
if not exist "%~1" exit /b 0
"%~1" -r "exit(PHP_VERSION_ID >= 80300 && extension_loaded('pdo_sqlite') && extension_loaded('mbstring') && extension_loaded('openssl') && extension_loaded('fileinfo') && extension_loaded('intl') ? 0 : 1);" >nul 2>nul
if errorlevel 1 goto tryphp_bad
set "PHP=%~1"
exit /b 0
:tryphp_bad
set "OLDPHP=%~1"
exit /b 0

:waitfor
set /a TRIES=0
:waitloop
curl.exe -s -f -o nul -m 60 %1 2>nul
if not errorlevel 1 exit /b 0
set /a TRIES+=1
if %TRIES% geq 60 exit /b 1
ping -n 3 127.0.0.1 >nul
goto waitloop

:stopall
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'cmd.exe' -and $_.CommandLine -like '*_bbsrun*' } | ForEach-Object { taskkill /PID $_.ProcessId /T /F }" >nul 2>nul
exit /b 0

rem ==================== Chhoti windows ====================
:run_backend
cd /d "%ROOT%backend"
rem Naye tables ya naye quiz sawal hon to database mein shamil karo. Purana data waisa hi rehta hai.
"%PHP%" artisan migrate --force
rem OPcache: PHP code ko yaad rakhta hai, har request par dobara nahi parhta.
rem   Bahut se Windows PHP mein yeh band hota hai, is liye yahan khud on karte hain.
set "FAST="
"%PHP%" -r "exit(extension_loaded('Zend OPcache') ? 0 : 1);" >nul 2>nul
if not errorlevel 1 goto fast_on
"%PHP%" -d zend_extension=opcache -r "exit(extension_loaded('Zend OPcache') ? 0 : 1);" >nul 2>nul
if errorlevel 1 goto fast_ready
set "FAST=-d zend_extension=opcache"
:fast_on
set "FAST=%FAST% -d opcache.enable=1 -d opcache.memory_consumption=192 -d opcache.max_accelerated_files=20000 -d realpath_cache_size=4096K -d realpath_cache_ttl=600"
:fast_ready
cd /d "%ROOT%backend\public"
"%PHP%" %FAST% -S 127.0.0.1:8000 "%ROOT%backend\vendor\laravel\framework\src\Illuminate\Foundation\resources\server.php"
goto run_ended
:run_redis
rem Sirf isi laptop ke liye khula hai. Kuch save nahi karta: asal points database mein hain.
cd /d "%TEMP%"
"%REDIS%" --port 6379 --bind 127.0.0.1 --save "" --appendonly no
goto run_ended
:run_queue
cd /d "%ROOT%backend"
"%PHP%" artisan queue:work --tries=3
goto run_ended
:run_schedule
cd /d "%ROOT%backend"
"%PHP%" artisan schedule:work
goto run_ended
:run_web
cd /d "%ROOT%web"
if exist ".next\BUILD_ID" goto web_fast
call npm.cmd run dev -- -p 3000
goto run_ended
:web_fast
call npm.cmd run start -- -p 3000
goto run_ended
:run_ended
echo.
echo  Yeh hissa ruk gaya hai. Error upar likha hoga.
pause
exit /b 1

rem ==================== Errors ====================
:err_folder
echo  [X] Project nahi mila. Yeh file BeakerBreaker-Studio folder ke andar honi chahiye.
goto fail
:err_php
if defined OLDPHP goto err_phpext
echo  [X] PHP nahi mila. Laragon install hona chahiye (PHP 8.3 ya naya).
goto fail
:err_phpext
echo  [X] PHP mila lekin theek nahi: %OLDPHP%
echo      PHP 8.3+ chahiye aur yeh extensions on: pdo_sqlite, mbstring, openssl, fileinfo, intl
echo      Laragon mein: Menu - PHP - Extensions
goto fail
:err_node
echo  [X] Node.js nahi mila. https://nodejs.org se install karein.
goto fail
:err_vendor
echo  [X] Backend packages nahi hain. backend folder mein "composer install" chalayein.
goto fail
:err_env
echo  [X] backend\.env file nahi mili.
goto fail
:err_db
echo  [X] Database nahi mili: backend\database\database.sqlite
goto fail
:err_npm
echo.
echo  [X] Web packages install nahi huay. Internet check karke dobara chalayein.
goto fail
:err_port8000
echo  [X] Port 8000 par koi aur program chal raha hai. Usay band karke dobara chalayein.
goto fail
:err_port3000
echo  [X] Port 3000 par koi aur program chal raha hai. Usay band karke dobara chalayein.
goto failstop
:err_backend
echo  [X] Backend start nahi hua. Taskbar mein "Beaker Breakers - Backend" window mein error dekhein.
goto failstop
:err_web
echo  [X] Web start nahi hui. Taskbar mein "Beaker Breakers - Web" window mein error dekhein.
goto failstop

:failstop
echo.
echo  Koi key dabayein to sab band ho jaye ga.
pause >nul
call :stopall
exit /b 1
:fail
echo.
pause
exit /b 1
