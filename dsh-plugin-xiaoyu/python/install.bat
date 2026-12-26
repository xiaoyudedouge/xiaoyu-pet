@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

where python >nul 2>&1
if errorlevel 1 (
  echo 没找到 Python。先去 python.org 装一个，安装时勾选 "Add python.exe to PATH"。
  pause
  exit /b 1
)

python -c "import sys;sys.exit(0 if sys.version_info>=(3,8) else 1)" >nul 2>&1
if errorlevel 1 (
  echo Python 版本太老，需要 3.8 以上：
  python -V
  pause
  exit /b 1
)

rem 配置就放在本目录（server.py 第一个就找这里），改完存盘重开即可生效
set "CFG=%~dp0config.json"
if not exist "%CFG%" (
  copy /y "%~dp0config.example.json" "%CFG%" >nul
  echo.
  echo 已生成配置：%CFG%
  echo 把里面的 upstream_base 改成你要用的模型地址，存盘，再双击一次本文件。
  echo.
)

echo 配置：%CFG%
echo 启动小鱼 DSH 插件（关掉这个黑框就停）...
echo.
python -m xiaoyu_dsh %*
pause
