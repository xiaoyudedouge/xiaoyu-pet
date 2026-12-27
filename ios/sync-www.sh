#!/usr/bin/env bash
# 把前端唯一真源 shared/www 同步进 iOS 工程（www 是蓝色文件夹引用，整体进 App 包）
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
src="$here/../shared/www"
dst="$here/XiaoyuPet/www"
if [ ! -d "$src" ]; then
  echo "找不到前端目录：$src" >&2
  exit 1
fi
rm -rf "$dst"
mkdir -p "$dst"
cp -R "$src"/. "$dst"/
echo "www synced → $dst"
