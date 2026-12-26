@echo off
chcp 65001 >nul 2>&1
cd /d "%~dp0"
title 小鱼 DSH 插件（独立模式）

echo ============================================
echo   小鱼 DSH 插件 - 独立启动
echo   不用装进 DSH，直接跑在 8000 端口
echo ============================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [缺少 Node.js]
  echo 请先装 Node.js 18 或更高版本，装完重新双击本文件。
  echo 国内镜像下载: https://npmmirror.com/mirrors/node/v22.14.0/node-v22.14.0-x64.msi
  echo.
  pause
  exit /b 1
)

for /f "delims=" %%v in ('node -v') do echo Node 版本: %%v
echo.

if not exist "config.json" (
  copy /y "config.example.json" "config.json" >nul
  echo 已生成 config.json（默认连本机 DSH: 127.0.0.1:8080）
  echo 如果你的 DSH 端口不是 8080，用记事本改 config.json 里的 upstream_base
  echo.
)

echo 正在启动... 看到 "listening" 就是成功了，窗口别关。
echo 桌宠那边点「识别电脑 DSH」会自动发现它。
echo.
node index.js

echo.
echo 插件已退出。把上面最后几行报错截图发群里。
pause
