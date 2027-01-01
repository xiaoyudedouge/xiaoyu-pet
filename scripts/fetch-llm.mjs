#!/usr/bin/env node
/* 取内置本地小模型需要的运行库 + 模型文件（大二进制不入库，打包前跑一次）。
 *
 * 放好的位置（.gitignore 已忽略）：
 *   native/llm/linux/             llama.cpp llama-server + 依赖库（Linux x64）
 *   native/llm/win/               llama-server.exe + DLL + VC 运行库三件套（Windows x64）
 *   native/llm/android/arm64-v8a/ 瘦身后的 .so（llama-server 改名 libllama_server.so，$ORIGIN rpath）
 *   native/llm/model/             Qwen3-0.6B / Qwen3-1.7B 的 Q4_K_M GGUF（只在本地验证/测试用；客户端运行时自己下载）
 *
 * 用法：node scripts/fetch-llm.mjs [--no-model]
 * 依赖：curl、tar、unzip（Windows 三件套 VC 运行库若不齐，脚本会提示放哪几个 DLL）。
 * Android 瘦身需要 NDK 的 llvm-strip（自动找 $ANDROID_NDK_HOME 或 /home/user/tools/android-ndk-*），
 * rpath 需要 patchelf（pip install patchelf；没有就跳过，Java 侧还有 LD_LIBRARY_PATH 兜底）。
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const N = path.join(ROOT, 'native', 'llm');
const TMP = path.join('/tmp', 'xiaoyu-llm-fetch');
const REL = process.env.LLAMA_RELEASE || 'b13880';
const GH = `https://github.com/ggml-org/llama.cpp/releases/download/${REL}`;
const MODELS = [
  { file: 'Qwen3-0.6B-Q4_K_M.gguf', size: 396705472,
    urls: ['https://hf-mirror.com/unsloth/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q4_K_M.gguf',
           'https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q4_K_M.gguf'] },
  { file: 'Qwen3-1.7B-Q4_K_M.gguf', size: 1107409472,
    urls: ['https://hf-mirror.com/unsloth/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q4_K_M.gguf',
           'https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q4_K_M.gguf'] }
];
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ['ignore', 'inherit', 'inherit'], ...opts });
const get = (url, out) => { if (fs.existsSync(out) && fs.statSync(out).size > 1000) return; console.log('[fetch]', url); run('curl', ['-sL', '--retry', '3', '-o', out, url]); };
const copy = (src, dst) => fs.copyFileSync(src, dst);
const globCpu = dir => fs.readdirSync(dir).filter(f => /^libggml-cpu-.*\.so$/.test(f));
const globCpuWin = dir => fs.readdirSync(dir).filter(f => /^ggml-cpu-.*\.dll$/.test(f));

fs.mkdirSync(TMP, { recursive: true });
fs.mkdirSync(path.join(N, 'linux'), { recursive: true });
fs.mkdirSync(path.join(N, 'win'), { recursive: true });
fs.mkdirSync(path.join(N, 'android', 'arm64-v8a'), { recursive: true });
fs.mkdirSync(path.join(N, 'model'), { recursive: true });

/* 1) Linux */
if (!fs.existsSync(path.join(N, 'linux', 'llama-server'))) {
  const tgz = path.join(TMP, `llama-${REL}-bin-ubuntu-x64.tar.gz`);
  get(`${GH}/llama-${REL}-bin-ubuntu-x64.tar.gz`, tgz);
  const d = path.join(TMP, `ux-${REL}`);
  fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true });
  run('tar', ['xzf', tgz, '-C', d]);
  const src = path.join(d, `llama-${REL}`);
  const keep = ['llama-server', 'LICENSE', 'libggml-base.so.1', 'libggml.so.1', 'libllama-common.so.1', 'libllama.so.1', 'libmtmd.so.1', 'libllama-server-impl.so', ...globCpu(src)];
  for (const f of keep) copy(path.join(src, f), path.join(N, 'linux', f));
  for (const [a, b] of [['libggml-base.so.1', 'libggml-base.so'], ['libggml.so.1', 'libggml.so'], ['libllama-common.so.1', 'libllama-common.so'], ['libllama.so.1', 'libllama.so'], ['libmtmd.so.1', 'libmtmd.so']]) {
    copy(path.join(N, 'linux', a), path.join(N, 'linux', b));
  }
  fs.chmodSync(path.join(N, 'linux', 'llama-server'), 0o755);
  console.log('[ok] linux 运行库就绪');
}

/* 2) Windows */
if (!fs.existsSync(path.join(N, 'win', 'llama-server.exe'))) {
  const zip = path.join(TMP, `llama-${REL}-bin-win-cpu-x64.zip`);
  get(`${GH}/llama-${REL}-bin-win-cpu-x64.zip`, zip);
  const d = path.join(TMP, `wx-${REL}`);
  fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true });
  run('unzip', ['-qo', zip, '-d', d]);
  const keep = ['llama-server.exe', 'llama-server-impl.dll', 'llama-common.dll', 'llama.dll', 'mtmd.dll', 'ggml.dll', 'ggml-base.dll', 'libomp.dll', ...globCpuWin(d)];
  for (const f of keep) copy(path.join(d, f), path.join(N, 'win', f));
  console.log('[ok] windows 运行库就绪');
}
const vc = ['msvcp140.dll', 'vcruntime140.dll', 'vcruntime140_1.dll'];
const miss = vc.filter(f => !fs.existsSync(path.join(N, 'win', f)));
if (miss.length) console.warn('[!] native/llm/win 缺 VC 运行库：' + miss.join(', ') + '（从微软 vc_redist.x64.exe 里解出来放到这里，否则没装 VC++ 的电脑上 llama-server.exe 起不来）');

/* 3) Android arm64 */
if (!fs.existsSync(path.join(N, 'android', 'arm64-v8a', 'libllama_server.so'))) {
  const tgz = path.join(TMP, `llama-${REL}-bin-android-arm64.tar.gz`);
  get(`${GH}/llama-${REL}-bin-android-arm64.tar.gz`, tgz);
  const d = path.join(TMP, `ax-${REL}`);
  fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true });
  run('tar', ['xzf', tgz, '-C', d]);
  const src = path.join(d, `llama-${REL}`);
  const dst = path.join(N, 'android', 'arm64-v8a');
  copy(path.join(src, 'llama-server'), path.join(dst, 'libllama_server.so'));
  copy(path.join(src, 'LICENSE'), path.join(dst, 'LICENSE'));
  for (const f of fs.readdirSync(src)) {
    if (/^lib(llama|mtmd|ggml)/.test(f) && f.endsWith('.so') && !/cli|bench|completion/.test(f)) copy(path.join(src, f), path.join(dst, f));
  }
  // 找 llvm-strip（NDK）
  let strip = process.env.LLVM_STRIP || '';
  if (!strip) {
    const ndkRoot = process.env.ANDROID_NDK_HOME || process.env.ANDROID_NDK_ROOT || '';
    const cands = [];
    if (ndkRoot) cands.push(ndkRoot);
    try { for (const x of fs.readdirSync('/home/user/tools')) if (/^android-ndk/.test(x)) cands.push(path.join('/home/user/tools', x)); } catch {}
    for (const c of cands) { const p = path.join(c, 'toolchains/llvm/prebuilt/linux-x86_64/bin/llvm-strip'); if (fs.existsSync(p)) { strip = p; break; } }
  }
  if (strip) {
    run(strip, ['--strip-unneeded', ...fs.readdirSync(dst).filter(f => f.endsWith('.so')).map(f => path.join(dst, f))]);
    console.log('[ok] android 库已瘦身');
  } else console.warn('[!] 没找到 NDK 的 llvm-strip，安卓库未瘦身（APK 会大 ~270MB，但仍可用）');
  try {
    for (const f of fs.readdirSync(dst).filter(f => f.endsWith('.so'))) run('patchelf', ['--set-rpath', '$ORIGIN', path.join(dst, f)]);
    console.log('[ok] android 库已写 $ORIGIN rpath');
  } catch { console.warn('[!] 没有 patchelf（pip install patchelf），跳过 rpath（Java 侧用 LD_LIBRARY_PATH 兜底）'); }
  console.log('[ok] android 运行库就绪');
}

/* 4) 模型文件（两档 Qwen3：极速 0.6B / 好一点 1.7B；本地验证/测试用，客户端运行时按同样 URL 自己下载） */
if (!process.argv.includes('--no-model')) {
  for (const MODEL of MODELS) {
    const out = path.join(N, 'model', MODEL.file);
    if (!fs.existsSync(out) || fs.statSync(out).size !== MODEL.size) {
      let ok = false, last = '';
      for (const u of MODEL.urls) {
        try {
          const part = out + '.part'; try { fs.unlinkSync(part); } catch {}
          run('curl', ['-sL', '--retry', '3', '-o', part, u]);
          if (fs.statSync(part).size === MODEL.size) { fs.renameSync(part, out); ok = true; break; }
          last = 'size ' + fs.statSync(part).size; try { fs.unlinkSync(part); } catch {}
        } catch (e) { last = String(e.message || e); }
      }
      if (!ok) { console.error('[!] 模型下载失败：' + MODEL.file + ' ' + last); process.exit(1); }
    }
    console.log('[ok] 模型就绪：' + out);
  }
}
console.log('全部完成。');
