@echo off
chcp 65001 >nul
echo ================================
echo  服装文案智能体 - 打包脚本
echo ================================

cd /d "%~dp0backend"

echo [1/3] 清理旧构建...
if exist "dist" rmdir /s /q "dist"
if exist "build" rmdir /s /q "build"

echo [2/3] 开始打包...
pyinstaller --onedir ^
    --name "服装文案智能体" ^
    --add-data "static;static" ^
    --add-data ".env.example;." ^
    --hidden-import "uvicorn" ^
    --hidden-import "uvicorn.logging" ^
    --hidden-import "uvicorn.loops" ^
    --hidden-import "uvicorn.loops.auto" ^
    --hidden-import "uvicorn.protocols" ^
    --hidden-import "uvicorn.protocols.http" ^
    --hidden-import "uvicorn.protocols.http.auto" ^
    --hidden-import "uvicorn.middleware" ^
    --hidden-import "uvicorn.middleware.cors" ^
    --hidden-import "dashscope" ^
    --hidden-import "PIL" ^
    --hidden-import "PIL._imaging" ^
    --hidden-import "pydantic" ^
    --hidden-import "dotenv" ^
    --hidden-import "multipart" ^
    main.py

if %ERRORLEVEL% NEQ 0 (
    echo [错误] 打包失败！
    pause
    exit /b 1
)

echo [3/3] 创建发布目录...
if not exist "..\dist" mkdir "..\dist"
if exist "..\dist\服装文案智能体" rmdir /s /q "..\dist\服装文案智能体"
move "dist\服装文案智能体" "..\dist\" >nul

echo ================================
echo  打包完成！
echo  输出目录: ..\dist\服装文案智能体\
echo  启动文件: ..\dist\服装文案智能体\服装文案智能体.exe
echo ================================
pause
