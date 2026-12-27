#!/usr/bin/env bash
# 把前端唯一真源 shared/www 同步到 docs/，供 GitHub Pages 托管网页版（iOS 的 PWA 走这里）
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
rm -rf "$here/docs"
mkdir -p "$here/docs"
cp -R "$here/shared/www"/. "$here/docs"/
touch "$here/docs/.nojekyll"
echo "docs synced"
