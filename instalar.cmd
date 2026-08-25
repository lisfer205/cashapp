@echo off
REM ===============================================================
REM  Cashapp — instala as dependencias do projeto
REM
REM  Equivalente a "npm run instalar", mas em .cmd para contornar
REM  a politica do Windows que bloqueia scripts .ps1.
REM
REM  Uso, na pasta do projeto:   .\instalar.cmd
REM ===============================================================

cd /d "%~dp0"

echo.
echo  [1/2] Instalando o frontend...
call npm.cmd --prefix frontend install --no-audit --no-fund
if errorlevel 1 goto erro

echo.
echo  [2/2] Instalando a API...
call npm.cmd --prefix api install --no-audit --no-fund
if errorlevel 1 goto erro

echo.
echo  Pronto. Agora rode:  .\dev.cmd
echo.
exit /b 0

:erro
echo.
echo  A instalacao falhou. Copie a mensagem acima para diagnostico.
echo.
pause
exit /b 1
