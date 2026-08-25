@echo off
REM ===============================================================
REM  Cashapp — atalho para subir o ambiente de desenvolvimento
REM
REM  Este arquivo existe por um motivo especifico do Windows:
REM  a politica de seguranca padrao bloqueia arquivos .ps1, e o
REM  comando "npm" e um deles. Arquivos .cmd nao sao afetados por
REM  essa politica, entao este atalho funciona sempre.
REM
REM  Uso, na pasta do projeto:   .\dev.cmd
REM ===============================================================

cd /d "%~dp0"

if not exist "frontend\node_modules\vite\bin\vite.js" (
    echo.
    echo  As dependencias ainda nao foram instaladas.
    echo  Rode primeiro:  .\instalar.cmd
    echo.
    pause
    exit /b 1
)

node scripts\dev.js

REM Se sair com erro, mantem a janela aberta para voce ler a mensagem.
if errorlevel 1 pause
