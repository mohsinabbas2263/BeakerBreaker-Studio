@echo off
setlocal DisableDelayedExpansion
rem ==========================================================
rem  Beaker Breakers Studio - iPhone (ya kisi bhi phone) par test
rem  Pehle START-BeakerBreakers.bat chalayein, phir yeh file.
rem  Link mein khufia chaabi hoti hai jo har dafa badalti hai.
rem  Yeh link kisi aur ko na bhejein.
rem ==========================================================
title Beaker Breakers - iPhone test
set "ROOT=%~dp0"
set "LOG=%ROOT%backend\storage\logs\phone-tunnel.log"
set "GATELOG=%ROOT%backend\storage\logs\phone-test.log"
set "OUT=%ROOT%backend\storage\logs\phone-tunnel-output.log"
set "PFX=%TEMP%\bb-phone.pfx"
if "%~1"=="_bbphonegate" goto run_gate
if "%~1"=="_bbphone" goto run_tunnel
if "%~1"=="_bbphonewifi" goto run_wifi
echo.
echo  ============================================
echo     BEAKER BREAKERS - iPhone par test
echo  ============================================
echo.

curl.exe -s -o nul -m 20 http://127.0.0.1:3000/login 2>nul
if errorlevel 1 goto err_web
echo  [OK] Project chal raha hai

call :find_cf
if defined CF goto have_cf
echo.
echo  Is kaam ke liye Cloudflare ka free program "cloudflared" chahiye.
echo  Yeh ek dafa install hoga (winget se, Cloudflare ki taraf se).
echo.
choice /C YN /M " Install karun? Y = haan, N = nahi"
if errorlevel 2 goto fail
winget install --id Cloudflare.cloudflared -e
call :find_cf
if not defined CF goto err_cf
:have_cf
echo  [OK] cloudflared ready
echo.

where node.exe >nul 2>nul
if errorlevel 1 set "PATH=C:\Program Files\nodejs;%PATH%"
if not exist "%ROOT%tools\phone-gate.mjs" goto err_gate
set "KEY="
for /f "delims=" %%K in ('node -p "require('crypto').randomBytes(12).toString('hex')"') do set "KEY=%%K"
if not defined KEY goto err_gate
call :stop

if exist "%LOG%" del "%LOG%"
if exist "%OUT%" del "%OUT%"
echo.
echo  Link ban raha hai. Ek do minute lag sakte hain...
start "Beaker Breakers - Phone gate" /min cmd /c call "%~f0" _bbphonegate
start "Beaker Breakers - Phone link" /min cmd /c call "%~f0" _bbphone
set "QR=%TEMP%\bb-phone-link.html"
if exist "%QR%" del "%QR%"
echo.
node "%ROOT%tools\phone-qr.mjs" "%LOG%" "%KEY%" "%QR%" "%OUT%"
if errorlevel 1 goto err_link
:show_link
if exist "%QR%" start "" "%QR%"
echo  ============================================
echo   iPhone ka CAMERA kholein aur browser mein khula QR scan karein.
echo   Ya oopar wala POORA link Safari mein likhein (copy ho chuka hai).
echo  ============================================
echo   Koi email ya code nahi maange ga, seedha app ka login khule ga.
echo   Link kisi aur ko na bhejein.
echo.
echo  Test ke dauran yeh window khuli rakhein.
echo  Khatam ho jaye to koi bhi key dabayein, link band ho jaye ga.
pause >nul
call :stop
if exist "%QR%" del "%QR%"
if exist "%PFX%" del "%PFX%"
exit /b 0

:run_tunnel
call :find_cf
set /a TRIES=0
:tunnel_again
set /a TRIES+=1
"%CF%" tunnel --url http://127.0.0.1:3100 --logfile "%LOG%" 2>>"%OUT%"
rem Link mil chuka tha to naya link na banao: QR purane ka hai.
findstr /R /C:"https://[a-z0-9]*-[a-z0-9-]*\.trycloudflare\.com" "%LOG%" >nul 2>nul
if not errorlevel 1 exit /b 0
if %TRIES% geq 3 goto tunnel_over
ping -n 6 127.0.0.1 >nul
goto tunnel_again
:tunnel_over
echo BB-GAVE-UP>>"%OUT%"
exit /b 1

:run_wifi
node "%ROOT%tools\phone-gate.mjs" 3443 3000 "%KEY%" "%GATELOG%" "%PFX%"
exit /b 0

:run_gate
node "%ROOT%tools\phone-gate.mjs" 3100 3000 "%KEY%" "%GATELOG%"
exit /b 0

:find_cf
set "CF="
for /f "delims=" %%P in ('where cloudflared.exe 2^>nul') do if not defined CF set "CF=%%P"
if defined CF exit /b 0
if exist "%ProgramFiles(x86)%\cloudflared\cloudflared.exe" set "CF=%ProgramFiles(x86)%\cloudflared\cloudflared.exe"
if defined CF exit /b 0
if exist "%ProgramFiles%\cloudflared\cloudflared.exe" set "CF=%ProgramFiles%\cloudflared\cloudflared.exe"
if defined CF exit /b 0
if exist "%LOCALAPPDATA%\Microsoft\WinGet\Links\cloudflared.exe" set "CF=%LOCALAPPDATA%\Microsoft\WinGet\Links\cloudflared.exe"
exit /b 0

:stop
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'cmd.exe' -and $_.CommandLine -like '*_bbphone*' } | ForEach-Object { taskkill /PID $_.ProcessId /T /F }" >nul 2>nul
exit /b 0

:err_web
echo  [X] Project band hai. Pehle START-BeakerBreakers.bat chalayein, phir yeh file.
goto fail
:err_cf
echo  [X] cloudflared nahi mila. Yeh window band karke file dobara chalayein.
goto fail
:err_gate
echo  [X] tools\phone-gate.mjs ya Node.js nahi mila.
goto fail
:err_link
echo  [!] Cloudflare se chalne wala link nahi mila. Wajah:
echo.
if exist "%OUT%" findstr /I /C:"failed" /C:"error" /C:" ERR " "%OUT%"
echo.
call :stop
echo  Doosra tareeqa: iPhone aur laptop EK HI Wi-Fi par hon to Cloudflare ki zaroorat nahi.
echo  Windows agar Node.js ke liye poochhe to "Private networks" par Allow dabayein.
echo.
choice /C YN /M " Wi-Fi se chalaun? Y = haan, N = nahi"
if errorlevel 2 goto fail
if exist "%PFX%" del "%PFX%"
if exist "%GATELOG%" del "%GATELOG%"
powershell -NoProfile -Command "$c = New-SelfSignedCertificate -Subject 'CN=Beaker Breakers phone test' -CertStoreLocation Cert:\CurrentUser\My -NotAfter (Get-Date).AddDays(2); Export-PfxCertificate -Cert $c -FilePath $env:PFX -Password (ConvertTo-SecureString $env:KEY -AsPlainText -Force) -CryptoAlgorithmOption AES256_SHA256 | Out-Null; Remove-Item ('Cert:\CurrentUser\My\' + $c.Thumbprint)"
if not exist "%PFX%" goto err_wifi
start "Beaker Breakers - Phone Wi-Fi" /min cmd /c call "%~f0" _bbphonewifi
ping -n 5 127.0.0.1 >nul
findstr /C:"READY" "%GATELOG%" >nul 2>nul
if errorlevel 1 goto err_wifi
echo.
node "%ROOT%tools\phone-qr.mjs" wifi "%KEY%" "%QR%"
if errorlevel 1 goto err_wifi
goto show_link
:err_wifi
echo  [X] Wi-Fi wala link bhi nahi bana. Laptop Wi-Fi se connect hai ya nahi, dekh lein.
if exist "%GATELOG%" type "%GATELOG%"
call :stop
goto fail
:fail
echo.
pause
exit /b 1
