#!/usr/bin/env bash
# 在 macOS 上编译 iOS 版。需要 Xcode 15+（App Store 装 Xcode，或 brew install --cask xcode）。
# 用法：
#   bash ios/build.sh              # 只编译，产出未签名的 .app / .xcarchive
#   TEAM=ABCDE12345 bash ios/build.sh   # 带上自己的开发者 Team，产出可直接装机的 archive
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
cd "$here"

if [ "$(uname -s)" != "Darwin" ]; then
  echo "编译 iOS 必须在 macOS 上跑（需要 Xcode 和 iOS SDK）。当前系统：$(uname -s)" >&2
  exit 1
fi

bash sync-www.sh

if [ -n "${TEAM:-}" ]; then
  xcodebuild -project XiaoyuPet.xcodeproj \
    -scheme XiaoyuPet \
    -configuration Release \
    -sdk iphoneos \
    -destination 'generic/platform=iOS' \
    -archivePath build/XiaoyuPet.xcarchive \
    DEVELOPMENT_TEAM="$TEAM" \
    CODE_SIGN_STYLE=Automatic \
    archive
  echo "archive 在 ios/build/XiaoyuPet.xcarchive，用 Xcode → Organizer 导成 ipa"
else
  echo "未指定 TEAM：只做无签名编译检查（产物不能直接装到手机）"
  xcodebuild -project XiaoyuPet.xcodeproj \
    -scheme XiaoyuPet \
    -configuration Debug \
    -sdk iphonesimulator \
    -destination 'generic/platform=iOS Simulator' \
    CODE_SIGNING_ALLOWED=NO \
    build
fi
