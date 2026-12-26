@echo off
chcp 65001 >nul 2>&1
setlocal
set "OUT=%USERPROFILE%\Desktop\DSH插件诊断.txt"
if exist "%OUT%" del "%OUT%"

call :log "================ DSH 插件安装诊断 ================"
call :log "时间: %date% %time%"
call :log "用户目录: %USERPROFILE%"
call :log ""

call :log "===== 1. 命令探测（哪个不存在，就是断裂点） ====="
call :log "--- where dsh ---"
where dsh >>"%OUT%" 2>&1
call :log "--- dsh --version ---"
dsh --version >>"%OUT%" 2>&1
call :log "--- where node ---"
where node >>"%OUT%" 2>&1
call :log "--- node -v ---"
node -v >>"%OUT%" 2>&1
call :log "--- where npm ---"
where npm >>"%OUT%" 2>&1
call :log "--- where pnpm ---"
where pnpm >>"%OUT%" 2>&1
call :log "--- where git ---"
where git >>"%OUT%" 2>&1
call :log "--- git --version ---"
git --version >>"%OUT%" 2>&1
call :log "--- git 代理配置 ---"
git config --global --get http.proxy >>"%OUT%" 2>&1
git config --global --get https.proxy >>"%OUT%" 2>&1
call :log "--- npm registry ---"
npm config get registry >>"%OUT%" 2>&1
call :log ""

call :log "===== 2. 疑似 DSH 安装目录 ====="
call :log "--- LOCALAPPDATA\Programs ---"
if exist "%LOCALAPPDATA%\Programs" dir /b "%LOCALAPPDATA%\Programs" >>"%OUT%" 2>&1
call :log "--- APPDATA 中含 dsh/deepseek/harness 的目录 ---"
if exist "%APPDATA%" dir /b "%APPDATA%" 2>nul | findstr /i "dsh deepseek harness xiaoyu" >>"%OUT%" 2>&1
call :log "--- 用户目录下的 .dsh ---"
if exist "%USERPROFILE%\.dsh" dir /s /b "%USERPROFILE%\.dsh" >>"%OUT%" 2>&1
call :log ""

call :log "===== 3. DSH 现有配置 ====="
call :log "--- dsh --profile desktop --dump-config ---"
dsh --profile desktop --dump-config >>"%OUT%" 2>&1
call :log ""

call :log "===== 4. 实际尝试安装到 desktop profile ====="
call :log "[命令] dsh plugin --profile desktop add github:17637973293cntw-wq/dsh-xiaoyu-plugin"
call :log "提示：这一步之前请把 DSH 桌面端完全退出"
dsh plugin --profile desktop add github:17637973293cntw-wq/dsh-xiaoyu-plugin >>"%OUT%" 2>&1
call :log "[退出码] %ERRORLEVEL%"
call :log ""

call :log "===== 5. 安装后校验 ====="
dsh --profile desktop --dump-config 2>nul | findstr /i "xiaoyu" >>"%OUT%" 2>&1
call :log ""

call :log "================ 诊断结束 ================"
echo.
echo 结果已保存到: %OUT%
echo 把这个 txt 整个发回来，就能定位到具体是哪一步断的。
start notepad "%OUT%"
pause
exit /b

:log
>>"%OUT%" echo %~1
exit /b
