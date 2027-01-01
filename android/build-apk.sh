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
# 用法：bash android/build-apk.sh            → 标准版 APK（不含模型，首次启用时联网下载）
#       bash android/build-apk.sh offline    → 离线版 APK（自带 Qwen3-0.6B + Qwen3-1.7B 两档模型，不用下载）
MODE="${1:-standard}"
if [ "$MODE" = "offline" ]; then
  OUT_NAME="${NAME}-v2.9.4-离线版.apk"
  APP_LABEL="${NAME}·离线版"
else
  OUT_NAME="${NAME}-v2.9.4.apk"
  APP_LABEL=""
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
if [ -n "$APP_LABEL" ]; then
  # 离线版的应用名带「离线版」，和标准版一眼区分开
  sed "s/android:label=\"小鱼陪你打游戏\"/android:label=\"$APP_LABEL\"/" ./AndroidManifest.xml > ./build/AndroidManifest.offline.xml
  MANIFEST=./build/AndroidManifest.offline.xml
fi
"$BT/aapt2" compile --dir ./res -o ./build/res.zip
"$BT/aapt2" link -o ./build/app-unsigned.apk \
  -I "$PLATFORM" \
  --manifest "$MANIFEST" \
  -R ./build/res.zip \
  --java ./build/gen \
  --min-sdk-version 26 --target-sdk-version 34 \
  --version-code 65 --version-name 2.9.4 \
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
#    所以真正生效的是 app/AndroidManifest.xml，这里强制核对，不一致就报错。
BADGING=$("$BT/aapt2" dump badging "$OUT/$OUT_NAME" 2>/dev/null | head -1)
echo "$BADGING"
if ! echo "$BADGING" | grep -q "versionName='2.9.4'"; then
  echo "!! 版本号不对：文件名是 2.9.4，但包内是上面这个。请改 app/AndroidManifest.xml 的 versionCode/versionName。" >&2
  exit 1
fi
echo "版本自检通过：versionName 2.9.4（$MODE）"
# 离线版自检：assets/models 里必须有两档模型（不压缩）
if [ "$MODE" = "offline" ]; then
  unzip -lv "$OUT/$OUT_NAME" assets/models/Qwen3-0.6B-Q4_K_M.gguf assets/models/Qwen3-1.7B-Q4_K_M.gguf | grep -E "Qwen3|Length" || true
  unzip -lv "$OUT/$OUT_NAME" assets/models/Qwen3-1.7B-Q4_K_M.gguf | grep -q "Stored" || { echo "!! 离线版模型不是 Stored 存放" >&2; exit 1; }
  echo "离线版自检通过：两档模型已不压缩打进 APK"
fi
