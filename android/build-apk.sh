#!/usr/bin/env bash
# 编译安卓 APK（无 Gradle：aapt2 + javac + d8 + apksigner）
set -e
export JAVA_HOME=/home/user/tools/jdk-17.0.13+11
SDK=/home/user/tools/sdk
BT=$SDK/bt/android-14
PLATFORM=$SDK/platforms/android.jar
APP=$(cd "$(dirname "$0")/app" && pwd)
ROOT=$(cd "$(dirname "$0")/.." && pwd)
node "$ROOT/scripts/stamp-version.mjs" || exit 1
OUT=$ROOT/dist
NAME="小鱼陪你打游戏"
VERSION="2.9.12"
VERSION_CODE="73"
# 用法：bash android/build-apk.sh            → 标准版 APK（不含模型，首次启用时联网下载）
#       bash android/build-apk.sh offline    → 离线版 APK（自带 Qwen3-0.6B + Qwen3-1.7B 两档模型，不用下载）
# 标准版和离线版是两个独立的应用：包名不同（com.xiaoyu.gamepet / com.xiaoyu.gamepet.offline）、应用名不同，
# 可以同时装、各自有自己的数据/权限/桌面图标；版本号同步。
# 注意：离线版包名不同但 Java 类仍在 com.xiaoyu.gamepet 下，所以用 aapt2 的 --rename-manifest-package
#      （只改 applicationId，组件类名保持原包，不然启动就 ClassNotFound）。
MODE="${1:-standard}"
if [ "$MODE" = "offline" ]; then
  OUT_NAME="${NAME}-v${VERSION}-离线版.apk"
  APP_LABEL="${NAME}·离线版"
  APP_ID="com.xiaoyu.gamepet.offline"
  VERSION_NAME="Offline Ver-${VERSION}"
else
  OUT_NAME="${NAME}-v${VERSION}.apk"
  APP_LABEL=""
  APP_ID="com.xiaoyu.gamepet"
  VERSION_NAME="${VERSION}"
fi

cd "$APP"

# 1. 前端资源
rm -rf assets
rm -rf assets/www                      # 先清空：cp 不会删掉上一版留下的文件（老 webm 就是这么混进 APK 的）
mkdir -p assets/www
cp -r "$ROOT/shared/www/." assets/www/

# 2. 资源编译
rm -rf build
mkdir -p build/gen build/classes build/dex
MANIFEST=./AndroidManifest.xml
RES_SRC=./res
LINK_ID_ARGS=()
if [ -n "$APP_LABEL" ]; then
  # 离线版：应用名带「离线版」，applicationId 换成 .offline，和标准版是并存的两个应用
  sed -e "s/android:label=\"小鱼陪你打游戏\"/android:label=\"$APP_LABEL\"/" -e "s/android:versionName=\"[^\"]*\"/android:versionName=\"$VERSION_NAME\"/" ./AndroidManifest.xml > ./build/AndroidManifest.offline.xml
  MANIFEST=./build/AndroidManifest.offline.xml
  LINK_ID_ARGS=(--rename-manifest-package "$APP_ID")
  # 资源里的 app_name / 无障碍服务名也带上「离线版」，通知、系统无障碍列表里能和标准版区分
  cp -r ./res ./build/res-offline
  sed -i "s#>小鱼陪你打游戏<#>$APP_LABEL<#; s#>小鱼 · Agent 操控<#>小鱼·Agent 操控（离线版）<#" ./build/res-offline/values/strings.xml
  RES_SRC=./build/res-offline
fi
"$BT/aapt2" compile --dir "$RES_SRC" -o ./build/res.zip
"$BT/aapt2" link -o ./build/app-unsigned.apk \
  -I "$PLATFORM" \
  --manifest "$MANIFEST" \
  -R ./build/res.zip \
  --java ./build/gen \
  --min-sdk-version 26 --target-sdk-version 34 \
  --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" \
  "${LINK_ID_ARGS[@]}" \
  -A ./assets \
  --auto-add-overlay

# 2.5 关键资源哈希（native 启动时比对，防篡改）
IDX_SHA=$(sha256sum assets/www/index.html | cut -d' ' -f1)
GY_SHA=$(sha256sum assets/www/js/gongyi.js | cut -d' ' -f1)
mkdir -p build/gen/com/xiaoyu/gamepet
cat > build/gen/com/xiaoyu/gamepet/ResHash.java <<JEOF
package com.xiaoyu.gamepet;
public final class ResHash {
  public static final String INDEX = "$IDX_SHA";
  public static final String GONGYI = "$GY_SHA";
}
JEOF

# 3. Java
find src build/gen -name "*.java" > build/sources.txt
"$JAVA_HOME/bin/javac" --release 11 -encoding UTF-8 -classpath "$PLATFORM" -d build/classes @build/sources.txt

# 4. dex
find build/classes -name "*.class" > build/classes.txt
"$BT/d8" --lib "$PLATFORM" --min-api 26 --release --output build/dex @build/classes.txt

# 5. 组装
cd build
cp app-unsigned.apk app.apk
( cd dex && zip -q -X ../app.apk classes.dex )

# 4.5 内置本地小模型引擎：llama.cpp 的 llama-server（放到 lib/arm64-v8a/libllama_server.so）+ 依赖库
#     清单里 android:extractNativeLibs="true"，安装时会被解到 nativeLibraryDir，Java 侧直接 exec 它
if [ ! -f "$ROOT/native/llm/android/arm64-v8a/libllama_server.so" ]; then
  echo "!! 缺少 native/llm/android/arm64-v8a（先跑 node scripts/fetch-llm.mjs）" >&2
  exit 1
fi
rm -rf libs && mkdir -p libs/lib/arm64-v8a
cp "$ROOT/native/llm/android/arm64-v8a/"*.so libs/lib/arm64-v8a/
( cd libs && zip -q -X -r ../app.apk lib )

# 4.6 离线版：安装包自带两档 GGUF 模型（Qwen3-0.6B 极速 / Qwen3-1.7B 好一点），-0 不压缩存放，
#     安装更快；Java 侧首次启用时从 assets/models 释放所选档位到私有目录，不用联网下载。
#     标准版不带模型（APK 小、首次启用时联网下载）。
if [ "$MODE" = "offline" ]; then
  MODELS="$ROOT/native/llm/model"
  for mf in Qwen3-0.6B-Q4_K_M.gguf Qwen3-1.7B-Q4_K_M.gguf; do
    if [ ! -f "$MODELS/$mf" ]; then
      echo "!! 缺少离线版自带模型 native/llm/model/$mf（先跑 node scripts/fetch-llm.mjs）" >&2
      exit 1
    fi
  done
  rm -rf modelstage && mkdir -p modelstage/assets/models
  cp "$MODELS/Qwen3-0.6B-Q4_K_M.gguf" "$MODELS/Qwen3-1.7B-Q4_K_M.gguf" modelstage/assets/models/
  ( cd modelstage && zip -0 -q -X -r ../app.apk assets )
fi
"$BT/zipalign" -f 4 app.apk aligned.apk

# 6. 签名
KS=../keystore.jks
if [ ! -f "$KS" ]; then
  "$JAVA_HOME/bin/keytool" -genkeypair -v -keystore "$KS" -alias xiaoyu \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass xiaoyu123 -keypass xiaoyu123 \
    -dname "CN=xiaoyu, OU=pet, O=xiaoyu, L=CN, S=CN, C=CN" >/dev/null 2>&1
fi
mkdir -p "$OUT"
"$BT/apksigner" sign --ks "$KS" --ks-pass pass:xiaoyu123 --key-pass pass:xiaoyu123 \
  --ks-key-alias xiaoyu --v1-signing-enabled true --v2-signing-enabled true \
  --out "$OUT/$OUT_NAME" aligned.apk
"$BT/apksigner" verify --print-certs "$OUT/$OUT_NAME" | head -2
ls -lh "$OUT/$OUT_NAME"

# 7. 版本自检：aapt2 的 --version-name 在清单已声明时不会覆盖，
#    所以真正生效的是清单里的 versionName（离线版在 build/AndroidManifest.offline.xml 改成 Offline Ver-x.y.z），这里强制核对。
BADGING_ALL=$("$BT/aapt2" dump badging "$OUT/$OUT_NAME" 2>/dev/null)
BADGING=$(echo "$BADGING_ALL" | head -1)
echo "$BADGING"
if ! echo "$BADGING" | grep -q "versionName='$VERSION_NAME'"; then
  echo "!! 版本号不对：文件名是 $VERSION，期望 versionName=$VERSION_NAME，但包内是上面这个。请改 app/AndroidManifest.xml 的 versionCode/versionName。" >&2
  exit 1
fi
if ! echo "$BADGING" | grep -q "package: name='$APP_ID' "; then
  echo "!! 包名不对（$MODE）：期望 $APP_ID，见上面。离线版必须用 --rename-manifest-package 换成 com.xiaoyu.gamepet.offline。" >&2
  exit 1
fi
echo "组件：$(echo "$BADGING_ALL" | grep -E "^launchable-activity|^package: name" | tr '\n' ' ')"
echo "版本自检通过：versionName $VERSION_NAME / versionCode $VERSION_CODE / 包名 $APP_ID（$MODE，与另一版并存互为独立应用）"
# 离线版自检：assets/models 里必须有两档模型（不压缩）
if [ "$MODE" = "offline" ]; then
  unzip -lv "$OUT/$OUT_NAME" assets/models/Qwen3-0.6B-Q4_K_M.gguf assets/models/Qwen3-1.7B-Q4_K_M.gguf | grep -E "Qwen3|Length" || true
  unzip -lv "$OUT/$OUT_NAME" assets/models/Qwen3-1.7B-Q4_K_M.gguf | grep -q "Stored" || { echo "!! 离线版模型不是 Stored 存放" >&2; exit 1; }
  echo "离线版自检通过：两档模型已不压缩打进 APK"
fi
