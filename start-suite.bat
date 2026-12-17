@echo off
rem Unified Windows launcher for KeyTrace Suite (KeyTrace collector + KeyTrace Web).
rem Pure ASCII only: Windows cmd.exe parses .bat files using ANSI/OEM codepages.
setlocal EnableExtensions

for %%I in ("%~dp0.") do set "REPO=%%~fI"
cd /d "%REPO%"

where node >nul 2>nul
if errorlevel 1 goto :no_node

node -e "const [a,b]=process.versions.node.split('.').map(Number);if(Math.min(22005,a*1000+b)!==22005)process.exit(1)"
if errorlevel 1 goto :old_node

if not exist "%REPO%\root\index.js" goto :no_bundle

if not exist "%REPO%\data" mkdir "%REPO%\data"

set "KT_EXE="
if exist "%REPO%\keytrace\keytrace.exe" set "KT_EXE=%REPO%\keytrace\keytrace.exe"
if not defined KT_EXE if exist "%REPO%\..\keytrace\src\KeyTrace\bin\Release\net8.0-windows\win-x64\publish\keytrace.exe" set "KT_EXE=%REPO%\..\keytrace\src\KeyTrace\bin\Release\net8.0-windows\win-x64\publish\keytrace.exe"
if not defined KT_EXE if exist "%REPO%\..\keytrace\src\KeyTrace\bin\Release\net8.0-windows\keytrace.exe" set "KT_EXE=%REPO%\..\keytrace\src\KeyTrace\bin\Release\net8.0-windows\keytrace.exe"
if not defined KT_EXE if exist "%LOCALAPPDATA%\KeyTrace\keytrace.exe" set "KT_EXE=%LOCALAPPDATA%\KeyTrace\keytrace.exe"

if not defined SERVER_PORT set "SERVER_PORT=18300"
if not defined SERVER_PORT_WS set "SERVER_PORT_WS=18301"

if not defined KT_EXE goto :no_kt

echo [KeyTrace] Found desktop collector: %KT_EXE%
node -e "const fs=require('fs'),p=require('path'),os=require('os');const dir=p.join(os.homedir(),'.keytrace');fs.mkdirSync(dir,{recursive:true});const f=p.join(dir,'config.json');const url='http://localhost:'+process.env.SERVER_PORT;let c={};try{const parsed=JSON.parse(fs.readFileSync(f,'utf8'));if(parsed)c=parsed}catch{}if(!c.webPracticeUrl||c.webPracticeUrl==='http://localhost:3000'){c.webPracticeUrl=url;fs.writeFileSync(f,JSON.stringify(c,null,2)+'\n');console.log('[KeyTrace] Linked webPracticeUrl -> '+url);}"
tasklist /FI "IMAGENAME eq keytrace.exe" 2>nul | find /I "keytrace.exe" >nul
if not errorlevel 1 goto :kt_running
echo [KeyTrace] Starting background tray collector...
start "" "%KT_EXE%" run
goto :start_web

:kt_running
echo [KeyTrace] Collector is already running.
goto :start_web

:no_kt
echo [KeyTrace] keytrace.exe not found locally; starting in Web-only auto mode.
echo [Tip] Use scripts\install-suite.ps1 or GitHub Releases KeyTrace-Suite zip for 1-click desktop + web bundle.

:start_web
echo [Web] Opening http://localhost:%SERVER_PORT%/ shortly...
start "" /min cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:%SERVER_PORT%/"
call "%REPO%\keybr-server.bat"
goto :eof

:no_node
echo [Error] Node.js is not installed. Node.js 24+ or 26 LTS is required.
echo Install via winget:
echo   winget install -e --id OpenJS.NodeJS.LTS
pause
exit /b 1

:old_node
echo [Error] Node.js ^>= 22.5 is required for built-in node:sqlite.
node -v
pause
exit /b 1

:no_bundle
echo [Error] Built bundle root\index.js not found.
echo Run the following commands first:
echo   npm install ^&^& npm run compile ^&^& npm run build
pause
exit /b 1
