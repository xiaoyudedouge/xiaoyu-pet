#!/usr/bin/env sh
# 小鱼 DSH 插件 · 安装并启动（macOS / Linux）
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
CFG_DIR="${HOME}/.config/xiaoyu-dsh"
DATA_DIR="${HOME}/.xiaoyu-dsh"

PY=""
for c in python3 python; do
  if command -v "$c" >/dev/null 2>&1; then PY="$c"; break; fi
done
if [ -z "$PY" ]; then
  echo "没找到 Python。先装 python3（3.8 以上）再来。"; exit 1
fi
if ! "$PY" -c 'import sys; sys.exit(0 if sys.version_info >= (3,8) else 1)'; then
  echo "Python 版本太老，需要 3.8 以上：$("$PY" -V 2>&1)"; exit 1
fi

mkdir -p "$CFG_DIR" "$DATA_DIR"
if [ ! -f "$CFG_DIR/config.json" ]; then
  cp "$HERE/config.example.json" "$CFG_DIR/config.json"
  echo "已生成配置：$CFG_DIR/config.json（改 upstream_base 指到你的 DSH）"
fi

# --service：装成用户级后台服务
if [ "${1:-}" = "--service" ]; then
  case "$(uname -s)" in
    Darwin)
      PLIST="${HOME}/Library/LaunchAgents/com.xiaoyu.dsh.plist"
      cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.xiaoyu.dsh</string>
  <key>ProgramArguments</key><array><string>$(command -v "$PY")</string><string>-m</string><string>xiaoyu_dsh</string></array>
  <key>WorkingDirectory</key><string>$HERE</string>
  <key>RunAtLoad</key><true/><key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$DATA_DIR/plugin.log</string>
  <key>StandardErrorPath</key><string>$DATA_DIR/plugin.log</string>
</dict></plist>
PL
      launchctl unload "$PLIST" 2>/dev/null || true
      launchctl load "$PLIST"
      echo "已装 launchd 服务：$PLIST"
      ;;
    *)
      UNIT_DIR="${HOME}/.config/systemd/user"; UNIT="$UNIT_DIR/xiaoyu-dsh.service"
      mkdir -p "$UNIT_DIR"
      cat > "$UNIT" <<UNIT_TXT
[Unit]
Description=小鱼 DSH 插件

[Service]
WorkingDirectory=$HERE
ExecStart=$(command -v "$PY") -m xiaoyu_dsh
Restart=on-failure

[Install]
WantedBy=default.target
UNIT_TXT
      systemctl --user daemon-reload
      systemctl --user enable --now xiaoyu-dsh.service
      echo "已装 systemd 用户服务：$UNIT"
      ;;
  esac
  exit 0
fi

cd "$HERE"
exec "$PY" -m xiaoyu_dsh "$@"
