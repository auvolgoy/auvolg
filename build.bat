@echo off
setlocal EnableExtensions
cd /d "%~dp0"

set "BUN_EXE="
for /f "delims=" %%I in ('where bun.exe 2^>nul') do (
	set "BUN_EXE=%%I"
	goto :found_bun
)
if exist "%USERPROFILE%\.bun\bin\bun.exe" (
	set "BUN_EXE=%USERPROFILE%\.bun\bin\bun.exe"
	goto :found_bun
)
echo ERROR: bun.exe was not found. Install Bun or add it to PATH.
exit /b 1

:found_bun
if exist "dist" rmdir /s /q "dist"
mkdir "dist\assets"

echo Building minified script...
"%BUN_EXE%" build "src\script.ts" --outfile=dist\script.js --target browser --format iife --minify
if errorlevel 1 exit /b 1

echo Building minified stylesheet...
"%BUN_EXE%" build "src\styles.css" --outfile=dist\styles.css --minify
if errorlevel 1 exit /b 1

echo Copying assets...
xcopy /e /i /y "src\assets" "dist\assets" >nul
copy /y "src\favicon.ico" "dist\favicon.ico" >nul
if errorlevel 1 exit /b 1

echo Minifying HTML...
for %%F in (src\*.html) do (
	"%BUN_EXE%" x html-minifier-terser --collapse-whitespace --remove-comments --remove-redundant-attributes --remove-script-type-attributes --remove-style-link-type-attributes --use-short-doctype --minify-css true --minify-js true -o "dist\%%~nxF" "%%F"
	if errorlevel 1 exit /b 1
)

echo Built minified site in dist
exit /b 0
