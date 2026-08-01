@echo off
title Avito Catalog v1.7.5
cd /d "%~dp0"

echo ============================================
echo   Avito Catalog v1.7.1 - запуск программы
echo ============================================
echo.

REM Проверяем, установлен ли Node.js
where node >nul 2>nul
if errorlevel 1 (
    echo [ОШИБКА] Node.js не найден на этом компьютере!
    echo.
    echo Установите Node.js с сайта https://nodejs.org/ - версия LTS,
    echo затем запустите этот файл снова.
    echo.
    echo Или выполните в PowerShell: winget install OpenJS.NodeJS.LTS
    echo.
    pause
    exit /b 1
)

REM При первом запуске устанавливаем зависимости
if not exist node_modules (
    echo Первый запуск: устанавливаю зависимости, подождите 1-2 минуты...
    echo.
    call npm install
    if errorlevel 1 (
        echo.
        echo [ОШИБКА] npm install не удался. Проверьте интернет и повторите.
        echo.
        pause
        exit /b 1
    )
    echo.
)

echo Запускаю Avito Catalog...
echo.
call npm start

if errorlevel 1 (
    echo.
    echo [ОШИБКА] Программа завершилась с ошибкой.
    pause
)
