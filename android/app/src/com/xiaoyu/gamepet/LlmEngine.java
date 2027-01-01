package com.xiaoyu.gamepet;

import android.content.Context;
import android.content.res.AssetFileDescriptor;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.nio.channels.FileChannel;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/**
 * 内置本地小模型（llama.cpp + Qwen3，完全跑在手机本机，两档可选）。
 *
 * 给没有 DSH / DSHA 的用户用：APK 里带 llama.cpp 的 llama-server（MIT 许可，放在 lib/arm64-v8a 里当
 * libllama_server.so，装完会被解到 nativeLibraryDir）；Qwen3 小模型（Apache-2.0）两档：
 *   fast   = Qwen3-0.6B（极速，约 378MB）
 *   better = Qwen3-1.7B（好一点，约 1.03GB，中文更顺）
 * 离线版 APK 的两档模型随安装包自带（assets/models/，zip 不压缩存放）；首次启用选哪档就把哪档从 APK 释放到
 * App 私有目录（不用联网，只一次），之后完全离线在本机推理，说话不上传。
 * 标准版 APK 不带模型：首次启用走网络下载（只下一次，选哪档下哪档），之后同样完全本机离线。
 * 启动带 --reasoning-budget 0 + enable_thinking=false，不让 Qwen3 一直「想」，直接出话。
 * 启动后在 127.0.0.1:18082 提供 OpenAI 兼容接口（model = xiaoyu-local），客户端里明确标注「本地模型」。
 * 整个进程共用一个实例（主界面和悬浮窗两个 WebView 查到的是同一个引擎）。
 */
public class LlmEngine {
    public interface Sink { void onEvent(String json); }

    static final int PORT = 18082;
    static final String MODEL_ID = "xiaoyu-local";
    static final String RELEASE_TAG = "v2.9.3";

    static final String[] TIER_IDS = { "fast", "better" };
    static final String[] TIER_NAMES = { "Qwen3-0.6B", "Qwen3-1.7B" };
    static final String[] TIER_FILES = { "Qwen3-0.6B-Q4_K_M.gguf", "Qwen3-1.7B-Q4_K_M.gguf" };
    static final long[] TIER_SIZES = { 396705472L, 1107409472L };
    static final String[] TIER_SHAS = {
        "ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a",
        "b139949c5bd74937ad8ed8c8cf3d9ffb1e99c866c823204dc42c0d91fa181897"
    };
    static final String[][] TIER_URLS = {
        {
            "https://github.com/xiaoyudedouge/xiaoyu-pet/releases/download/" + RELEASE_TAG + "/xiaoyu-local-model-qwen3-0.6b-q4_k_m.gguf",
            "https://hf-mirror.com/unsloth/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q4_K_M.gguf",
            "https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/main/Qwen3-0.6B-Q4_K_M.gguf"
        },
        {
            "https://github.com/xiaoyudedouge/xiaoyu-pet/releases/download/" + RELEASE_TAG + "/xiaoyu-local-model-qwen3-1.7b-q4_k_m.gguf",
            "https://hf-mirror.com/unsloth/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q4_K_M.gguf",
            "https://huggingface.co/unsloth/Qwen3-1.7B-GGUF/resolve/main/Qwen3-1.7B-Q4_K_M.gguf"
        }
    };

    private static int tierIndex(String id) { return "better".equals(id) ? 1 : 0; }

    private static LlmEngine inst;
    private final Context ctx;
    private volatile Process proc;
    private volatile int runTier = -1;         // 正在跑的档位
    private volatile Sink sink;
    private volatile String phase = "idle";
    private volatile int progress = -1;
    private volatile String error = "";
    private volatile String logTail = "";
    private final Object lock = new Object();
    private boolean busy = false;

    private LlmEngine(Context c) { this.ctx = c.getApplicationContext(); }

    public static synchronized LlmEngine get(Context c) {
        if (inst == null) inst = new LlmEngine(c);
        return inst;
    }

    private String modelPath(int ti) {
        File d = new File(ctx.getFilesDir(), "models");
        return new File(d, TIER_FILES[ti]).getAbsolutePath();
    }

    private String binDir() {
        String d = ctx.getApplicationInfo().nativeLibraryDir;
        return d == null ? "" : d;
    }

    private File binFile() { return new File(binDir(), "libllama_server.so"); }

    private boolean enginePresent() {
        try { return binFile().exists(); } catch (Throwable t) { return false; }
    }

    private boolean modelPresent(int ti) {
        File f = new File(modelPath(ti));
        return f.isFile() && f.length() == TIER_SIZES[ti];
    }

    private void emit(JSONObject o) {
        Sink s = sink;
        if (s != null) { try { s.onEvent(o.toString()); } catch (Throwable ignored) { } }
    }

    private boolean health() {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL("http://127.0.0.1:" + PORT + "/health").openConnection();
            c.setConnectTimeout(800);
            c.setReadTimeout(900);
            int code = c.getResponseCode();
            if (code != 200) return false;
            InputStream is = c.getInputStream();
            String t = readSmall(is);
            return t.toLowerCase().contains("ok");
        } catch (Throwable t) {
            return false;
        } finally {
            try { if (c != null) c.disconnect(); } catch (Throwable ignored) { }
        }
    }

    public String statusJson() {
        JSONObject o = new JSONObject();
        try {
            boolean eng = enginePresent();
            Process p = proc;
            boolean run = p != null && p.isAlive() && health();
            int cur = run ? runTier : 0;
            if (cur < 0 || cur >= TIER_IDS.length) cur = 0;
            JSONArray arr = new JSONArray();
            boolean anyPresent = false;
            long totalBytes = 0;
            for (int i = 0; i < TIER_IDS.length; i++) {
                JSONObject t = new JSONObject();
                File f = new File(modelPath(i));
                long bytes = f.isFile() ? f.length() : 0;
                boolean bundled = assetPresent(i);
                boolean present = bundled || bytes == TIER_SIZES[i];
                if (present) anyPresent = true;
                totalBytes += bytes;
                t.put("id", TIER_IDS[i]);
                t.put("name", TIER_NAMES[i]);
                t.put("size", TIER_SIZES[i]);
                t.put("license", "Apache-2.0");
                t.put("present", present);
                t.put("bundled", bundled);
                t.put("bytes", bytes);
                arr.put(t);
            }
            o.put("supported", eng);
            o.put("engine", eng);
            o.put("running", run);
            o.put("port", PORT);
            o.put("base", "http://127.0.0.1:" + PORT + "/v1");
            o.put("model", MODEL_ID);
            o.put("tier", TIER_IDS[cur]);
            o.put("tiers", arr);
            o.put("modelName", TIER_NAMES[cur]);
            o.put("modelLicense", "Apache-2.0");
            o.put("runtime", "llama.cpp（MIT）");
            o.put("reasoningBudget", 0);
            o.put("modelFile", TIER_FILES[cur]);
            o.put("modelSize", TIER_SIZES[cur]);
            o.put("modelPresent", anyPresent);
            o.put("modelBundled", assetPresent(0) && assetPresent(1));
            o.put("modelBytes", totalBytes);
            o.put("phase", run ? "running" : (busy ? phase : "idle"));
            o.put("progress", progress);
            o.put("error", error);
        } catch (Throwable t) { }
        return o.toString();
    }

    /** 确保引擎/所选档位模型就绪并启动，返回最终状态 JSON。耗时操作都在调用线程（后台线程）里跑。 */
    public String ensureAndStart(String tierId, Sink s) {
        if (s != null) sink = s;
        final int ti = tierIndex(tierId);
        synchronized (lock) {
            if (busy) return statusJson();
            busy = true;
        }
        try {
            error = "";
            if (!enginePresent()) throw new IllegalStateException("这个安装包没有带本地模型引擎（libllama_server.so 缺失）");
            if (proc != null && proc.isAlive() && runTier == ti && health()) {
                phase = "running";
                return withOk(statusJson(), true);
            }
            stopLocked();
            if (!modelPresent(ti)) {
                boolean fromAsset = extractAsset(ti);
                if (!fromAsset) downloadModel(ti);
            }
            phase = "starting";
            progress = 100;
            emit(new JSONObject().put("phase", "starting").put("tier", TIER_IDS[ti]).put("progress", 100));
            startProcess(ti);
            phase = "running";
            error = "";
            return withOk(statusJson(), true);
        } catch (Throwable t) {
            error = String.valueOf(t.getMessage() == null ? t.toString() : t.getMessage());
            phase = "error";
            try { emit(new JSONObject().put("phase", "error").put("tier", TIER_IDS[ti]).put("error", error)); } catch (Throwable ignored) { }
            return withOk(statusJson(), false);
        } finally {
            busy = false;
        }
    }

    private String withOk(String json, boolean ok) {
        try {
            JSONObject o = new JSONObject(json);
            o.put("ok", ok);
            return o.toString();
        } catch (Throwable t) { return json; }
    }

    public void stop() {
        stopLocked();
        phase = "idle";
    }

    private void stopLocked() {
        Process p = proc;
        proc = null;
        runTier = -1;
        if (p != null) { try { p.destroy(); } catch (Throwable ignored) { } }
    }

    /* ---------------- 从安装包释放自带模型 ---------------- */

    /** 离线版 APK 的 assets/models 里是否带了这个模型（优先 openFd：不压缩存放、整档 >1GB 也安全）。 */
    private boolean assetPresent(int ti) {
        AssetFileDescriptor afd = null;
        try {
            afd = ctx.getAssets().openFd("models/" + TIER_FILES[ti]);
            return afd.getLength() == TIER_SIZES[ti];
        } catch (Throwable ignored) {
        } finally { try { if (afd != null) afd.close(); } catch (Throwable ignored) { } }
        InputStream is = null;
        try { is = ctx.getAssets().open("models/" + TIER_FILES[ti]); return true; }
        catch (Throwable t) { return false; }
        finally { try { if (is != null) is.close(); } catch (Throwable ignored) { } }
    }

    /** 把离线版 APK 自带的那一档模型释放到私有目录（不联网）；资产不存在返回 false 让调用方走下载兜底。 */
    private boolean extractAsset(int ti) throws Exception {
        AssetFileDescriptor afd = null;
        InputStream stream = null;
        try { afd = ctx.getAssets().openFd("models/" + TIER_FILES[ti]); } catch (Throwable t) { afd = null; }
        if (afd == null) {
            try { stream = ctx.getAssets().open("models/" + TIER_FILES[ti]); }
            catch (Throwable t) { return false; }
        }

        File dir = new File(ctx.getFilesDir(), "models");
        if (!dir.exists() && !dir.mkdirs()) throw new IllegalStateException("建不了模型目录：" + dir);
        File out = new File(dir, TIER_FILES[ti]);
        File part = new File(dir, TIER_FILES[ti] + ".part");
        if (part.exists()) part.delete();
        phase = "extract";
        progress = 0;
        try { emit(new JSONObject().put("phase", "extract").put("tier", TIER_IDS[ti]).put("progress", 0).put("total", TIER_SIZES[ti])); } catch (Throwable ignored) { }
        long got = 0, lastEmit = 0;
        long total = TIER_SIZES[ti];
        OutputStream os = new FileOutputStream(part);
        try {
            byte[] buf = new byte[1048576];
            if (afd != null) {
                // 不压缩存放的大 asset：openFd 拿真实文件偏移 + 长度，分段拷贝，不受 AssetManager 单块大小限制
                FileInputStream fis = new FileInputStream(afd.getFileDescriptor());
                try {
                    FileChannel ch = fis.getChannel();
                    ch.position(afd.getStartOffset());
                    long left = afd.getLength();
                    if (left <= 0) left = total;
                    while (left > 0) {
                        int want = (int) Math.min(buf.length, left);
                        int n = fis.read(buf, 0, want);
                        if (n <= 0) break;
                        os.write(buf, 0, n);
                        got += n; left -= n;
                        long now = System.currentTimeMillis();
                        if (now - lastEmit > 400) {
                            lastEmit = now;
                            int pc = (int) Math.min(99, got * 100 / total);
                            progress = pc;
                            try { emit(new JSONObject().put("phase", "extract").put("tier", TIER_IDS[ti]).put("progress", pc).put("received", got).put("total", total)); } catch (Throwable ignored) { }
                        }
                    }
                } finally { try { fis.close(); } catch (Throwable ignored) { } }
            } else {
                InputStream is = stream;
                try {
                    int n;
                    while ((n = is.read(buf)) > 0) {
                        os.write(buf, 0, n);
                        got += n;
                        long now = System.currentTimeMillis();
                        if (now - lastEmit > 400) {
                            lastEmit = now;
                            int pc = (int) Math.min(99, got * 100 / total);
                            progress = pc;
                            try { emit(new JSONObject().put("phase", "extract").put("tier", TIER_IDS[ti]).put("progress", pc).put("received", got).put("total", total)); } catch (Throwable ignored) { }
                        }
                    }
                } finally { try { is.close(); } catch (Throwable ignored) { } }
            }
            os.flush();
        } finally {
            try { os.close(); } catch (Throwable ignored) { }
            try { if (afd != null) afd.close(); } catch (Throwable ignored) { }
        }
        if (got != TIER_SIZES[ti]) {
            try { if (part.exists()) part.delete(); } catch (Throwable ignored) { }
            throw new IllegalStateException("安装包内模型不完整（" + got + " 字节）");
        }
        if (out.exists()) out.delete();
        if (!part.renameTo(out)) throw new IllegalStateException("模型存盘失败");
        progress = 100;
        return true;
    }

    /* ---------------- 模型下载（兜底：安装包没带模型时） ---------------- */

    private void downloadModel(int ti) throws Exception {
        File dir = new File(ctx.getFilesDir(), "models");
        if (!dir.exists() && !dir.mkdirs()) throw new IllegalStateException("建不了模型目录：" + dir);
        File out = new File(dir, TIER_FILES[ti]);
        File part = new File(dir, TIER_FILES[ti] + ".part");
        String lastErr = "";
        for (String u : TIER_URLS[ti]) {
            try {
                if (part.exists()) part.delete();
                phase = "download";
                progress = 0;
                emit(new JSONObject().put("phase", "download").put("tier", TIER_IDS[ti]).put("progress", 0).put("total", TIER_SIZES[ti]).put("url", u));
                long got = fetchTo(u, part, ti, 5);
                if (got != TIER_SIZES[ti]) throw new IllegalStateException("下载不完整（" + got + " 字节）");
                if (!TIER_SHAS[ti].equals(sha256(part))) throw new IllegalStateException("文件校验没通过");
                if (out.exists()) out.delete();
                if (!part.renameTo(out)) throw new IllegalStateException("模型存盘失败");
                progress = 100;
                return;
            } catch (Throwable t) {
                lastErr = String.valueOf(t.getMessage() == null ? t.toString() : t.getMessage());
                try { if (part.exists()) part.delete(); } catch (Throwable ignored) { }
            }
        }
        throw new IllegalStateException("本地模型下载失败：" + lastErr);
    }

    private long fetchTo(String url, File part, int ti, int redirects) throws Exception {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(20000);
            c.setReadTimeout(30000);
            c.setRequestProperty("User-Agent", "xiaoyu-pet-local-model");
            int code = c.getResponseCode();
            if (code >= 300 && code < 400 && redirects > 0) {
                String loc = c.getHeaderField("Location");
                if (loc == null || loc.isEmpty()) throw new IllegalStateException("HTTP " + code + " 没给跳转地址");
                URL base = new URL(url);
                String next = new URL(base, loc).toString();
                return fetchTo(next, part, ti, redirects - 1);
            }
            if (code != 200) throw new IllegalStateException("HTTP " + code);
            InputStream is = c.getInputStream();
            OutputStream os = new FileOutputStream(part);
            byte[] buf = new byte[65536];
            long got = 0, lastEmit = 0;
            int n;
            while ((n = is.read(buf)) > 0) {
                os.write(buf, 0, n);
                got += n;
                long now = System.currentTimeMillis();
                if (now - lastEmit > 400) {
                    lastEmit = now;
                    int pc = (int) Math.min(99, got * 100 / TIER_SIZES[ti]);
                    progress = pc;
                    try { emit(new JSONObject().put("phase", "download").put("tier", TIER_IDS[ti]).put("progress", pc).put("received", got).put("total", TIER_SIZES[ti])); } catch (Throwable ignored) { }
                }
            }
            os.flush();
            os.close();
            is.close();
            return got;
        } finally {
            try { if (c != null) c.disconnect(); } catch (Throwable ignored) { }
        }
    }

    private static String sha256(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        FileInputStream in = new FileInputStream(f);
        try {
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
        } finally { try { in.close(); } catch (Throwable ignored) { } }
        StringBuilder sb = new StringBuilder();
        for (byte b : md.digest()) sb.append(String.format("%02x", b & 0xff));
        return sb.toString();
    }

    /* ---------------- 启动 llama-server ---------------- */

    private void startProcess(int ti) throws Exception {
        File bin = binFile();
        try { bin.setExecutable(true, false); } catch (Throwable ignored) { }
        int cores = Runtime.getRuntime().availableProcessors();
        int threads = Math.max(2, Math.min(4, cores > 2 ? cores - 1 : 2));
        // --reasoning-budget 0 + enable_thinking=false：Qwen3 不要一直「想」，直接出话
        ProcessBuilder pb = new ProcessBuilder(
            bin.getAbsolutePath(),
            "--model", modelPath(ti),
            "--host", "127.0.0.1",
            "--port", String.valueOf(PORT),
            "--alias", MODEL_ID,
            "--ctx-size", "2048",
            "--threads", String.valueOf(threads),
            "--no-webui",
            "--reasoning-budget", "0",
            "--jinja",
            "--chat-template-kwargs", "{\"enable_thinking\":false}"
        );
        pb.directory(ctx.getFilesDir());
        pb.redirectErrorStream(true);
        try {
            String old = pb.environment().get("LD_LIBRARY_PATH");
            pb.environment().put("LD_LIBRARY_PATH", binDir() + (old == null || old.isEmpty() ? "" : ":" + old));
        } catch (Throwable ignored) { }
        logTail = "";
        final Process p = pb.start();
        proc = p;
        runTier = ti;
        Thread rd = new Thread(() -> {
            try {
                BufferedReader br = new BufferedReader(new InputStreamReader(p.getInputStream()));
                String line;
                while ((line = br.readLine()) != null) {
                    String t = logTail + line + "\n";
                    if (t.length() > 4000) t = t.substring(t.length() - 4000);
                    logTail = t;
                }
            } catch (Throwable ignored) { }
        });
        rd.setDaemon(true);
        rd.start();
        long t0 = System.currentTimeMillis();
        while (System.currentTimeMillis() - t0 < 90000) {
            Thread.sleep(500);
            if (!p.isAlive()) {
                throw new IllegalStateException("本地模型退出了（代码 " + p.exitValue() + "）：" + tail(400));
            }
            if (health()) return;
        }
        throw new IllegalStateException("本地模型启动超时：" + tail(300));
    }

    private String tail(int n) {
        String t = logTail;
        if (t == null) return "";
        return t.length() <= n ? t : t.substring(t.length() - n);
    }

    private static String readSmall(InputStream is) {
        StringBuilder sb = new StringBuilder();
        try {
            byte[] b = new byte[512];
            int n, tot = 0;
            while ((n = is.read(b)) > 0 && tot < 2048) { sb.append(new String(b, 0, n, "UTF-8")); tot += n; }
        } catch (Throwable ignored) { }
        try { is.close(); } catch (Throwable ignored) { }
        return sb.toString();
    }
}
