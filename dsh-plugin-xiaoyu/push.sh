#!/usr/bin/env sh
# 把插件推到你的 GitHub。
# 用法：./push.sh <仓库名> [提交说明]
# 第一次用前先做两件事：
#   1) git config --global user.name "你的名字" / user.email "你的邮箱"
#   2) 在 GitHub 建一个空仓库（不要勾 README / .gitignore / License）
set -eu
cd "$(cd "$(dirname "$0")" && pwd)"

REPO="${1:-xiaoyu-dsh}"
MSG="${2:-chore: 更新小鱼 DSH 插件}"
GH_USER="${GH_USER:-}"

if [ ! -d .git ]; then
  git init -b main
fi
git add -A
git commit -m "$MSG" || echo "（没有新改动需要提交）"

if [ -n "$GH_USER" ]; then
  git remote remove origin 2>/dev/null || true
  git remote add origin "git@github.com:${GH_USER}/${REPO}.git"
  git push -u origin main
else
  echo
  echo "还没设 GH_USER，先补一条再跑："
  echo "  GH_USER=<你的GitHub用户名> ./push.sh ${REPO}"
  echo
  echo "或者手动三步："
  echo "  git remote add origin git@github.com:<你的用户名>/${REPO}.git"
  echo "  git branch -M main"
  echo "  git push -u origin main"
fi
