@echo off
chcp 65001 >nul
title WinCleaner Studio - 原生 Windows EXE 与免安装便携版打包向导

echo ========================================================
echo     WinCleaner Studio - 原生 EXE / 免安装版打包工具
echo ========================================================
echo.
echo [1/4] 检查 Node.js 环境...
node -v >nul 2>&1
if %errorlevel% neq 0 (
    echo [错误] 未检测到 Node.js，请先访问 https://nodejs.org 安装 Node.js 18 或更高版本。
    pause
    exit /b 1
)

echo [2/4] 编译前端静态资源与内嵌后端 (dist/ + dist/server.cjs)...
call npm run build
if %errorlevel% neq 0 (
    echo [错误] 生产编译失败，请检查报错日志。
    pause
    exit /b 1
)

echo.
echo [3/4] 请选择打包方案:
echo   1. 仅打包免安装绿色便携版 (Portable.exe 单文件 + Green.zip 解压即用，速度最快，推荐)
echo   2. 完整打包全部版本 (Portable.exe + Green.zip + Setup.exe 安装包)
echo   3. Tauri 2.0 轻量原生版 (Rust + WebView2，需本机已装 Rust)
echo.
set /p choice=请输入数字选择 (默认 1): 
if "%choice%"=="" set choice=1

if "%choice%"=="1" (
    echo.
    echo 正在准备 Electron 打包工具链...
    call npm install --no-save electron@35 electron-builder@26
    echo 正在编译免安装便携版 (Portable EXE + Green ZIP)...
    npx electron-builder --win portable zip --x64 --publish never
    echo.
    echo ========================================================
    echo [完成] 免安装版本已输出至: dist-electron\ 目录！
    echo   - WinCleaner-Studio-*-win-x64-Portable.exe (单文件免安装版)
    echo   - WinCleaner-Studio-*-win-x64-Green.zip    (绿色解压即用版)
    echo ========================================================
    pause
    exit /b 0
)

if "%choice%"=="2" (
    echo.
    echo 正在准备 Electron 打包工具链...
    call npm install --no-save electron@35 electron-builder@26
    echo 正在编译全部 Windows 发行版 (Portable + ZIP + Setup)...
    npx electron-builder --win portable zip nsis --x64 --publish never
    echo.
    echo ========================================================
    echo [完成] 全部发行文件已输出至: dist-electron\ 目录！
    echo ========================================================
    pause
    exit /b 0
)

if "%choice%"=="3" (
    echo.
    echo [提示] 正在使用 Tauri 2.0 CLI 进行编译...
    npx @tauri-apps/cli build
    echo.
    echo [完成] Tauri 原生 EXE 已输出至: src-tauri\target\release\
    pause
    exit /b 0
)

pause
