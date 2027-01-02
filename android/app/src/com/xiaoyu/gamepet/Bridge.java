package com.xiaoyu.gamepet;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.Socket;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/** 网页 JS 与安卓原生之间的桥梁 */
public class Bridge {
    private final Context ctx;      // application context，用于全局服务
    private final Context host;     // 创建它的那一层（MainActivity / PetService），用于 instanceof
    private final WebView web;
    private final Handler main = new Handler(Looper.getMainLooper());
    private PetService service;

    private SpeechRecognizer sr;
    private boolean listening = false, wantListen = false, speaking = false;
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private float ttsRate = 1.0f;
    private String pendingSpeak = null;
    private Locale curVoice = null;

    private DanmuServer danmu;
    private Thread clipThread;
    private volatile boolean clipOn = false;
    private String lastClip = "";

    /** speech=false 时这个实例完全不碰麦克风和 TTS（悬浮窗用，避免两个 SpeechRecognizer 抢麦） */
    private final boolean speech;

    public Bridge(Context ctx, WebView web) { this(ctx, web, true); }

    public Bridge(Context ctx, WebView web, boolean speech) {
        this.host = ctx;
        this.ctx = ctx.getApplicationContext();
        this.web = web;
        this.speech = speech;
        // TTS 改成懒加载：以前每次进 App/起悬浮窗都绑一次系统 TTS 引擎，冷启动白等几百毫秒
    }

    void setService(PetService s) { this.service = s; }

    void js(String code) {
        try { web.post(() -> web.evaluateJavascript(code, null)); } catch (Throwable t) {}
    }

    void emit(String kind, String json) {
        js("window.__nativeEvent(" + JSONObject.quote(kind) + "," + json + ");");
    }

    /* ---------------- 平台 ---------------- */
    @JavascriptInterface
    public String platform() { return "android"; }

    /** 当前这份 WebView 是不是桌面悬浮窗服务里的（PetService 才会 setService） */
    @JavascriptInterface
    public boolean isOverlay() { return service != null; }

    @JavascriptInterface
    public String version() { return "2.4.3"; }

    /* ---------------- DeepSeek 账号登录（WebView 登录 + 自动取 Key） ---------------- */

    /** 打开账号登录窗口（用户在里面用手机号/邮箱正常登录） */
    @JavascriptInterface
    public void openDsLogin() {
        try {
            Intent i = new Intent(ctx, DsLoginActivity.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(i);
        } catch (Throwable ignored) { }
    }

    /** JS 轮询拿登录窗口带回来的 Key；拿到就清掉，保证只消费一次 */
    @JavascriptInterface
    public String takeDsKey() {
        try {
            android.content.SharedPreferences sp =
                ctx.getSharedPreferences(DsLoginActivity.PREF, Context.MODE_PRIVATE);
            String k = sp.getString(DsLoginActivity.KEY_PENDING, "");
            if (k != null && k.length() > 20) {
                sp.edit().remove(DsLoginActivity.KEY_PENDING).apply();
                return k;
            }
        } catch (Throwable ignored) { }
        return "";
    }

    /** 是否已经登录过一次（下次可以直接从网页再取 Key） */
    @JavascriptInterface
    public boolean hasDsLogin() {
        try {
            android.content.SharedPreferences sp =
                ctx.getSharedPreferences(DsLoginActivity.PREF, Context.MODE_PRIVATE);
            return sp.getBoolean("loggedOnce", false);
        } catch (Throwable ignored) { return false; }
    }

    /* ---------------- 局域网探测：找电脑上的 DSH / 手机上的 DSHA ---------------- */

    /** 本机所有可用的 IPv4 地址（不含回环、不含 169.254） */
    private List<String> localIpv4() {
        List<String> out = new ArrayList<>();
        try {
            Enumeration<NetworkInterface> nis = NetworkInterface.getNetworkInterfaces();
            while (nis != null && nis.hasMoreElements()) {
                NetworkInterface ni = nis.nextElement();
                if (ni == null || !ni.isUp() || ni.isLoopback()) continue;
                Enumeration<InetAddress> addrs = ni.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress a = addrs.nextElement();
                    if (!(a instanceof Inet4Address)) continue;
                    String ip = a.getHostAddress();
                    if (ip == null || ip.startsWith("169.254.")) continue;
                    if (!out.contains(ip)) out.add(ip);
                }
            }
        } catch (Throwable ignored) { }
        return out;
    }

    @JavascriptInterface
    public String localIps() {
        StringBuilder sb = new StringBuilder("[");
        for (String ip : localIpv4()) {
            if (sb.length() > 1) sb.append(',');
            sb.append(JSONObject.quote(ip));
        }
        return sb.append(']').toString();
    }

    /**
     * 并发扫同网段（/24，最多 3 个网段）里哪些 host:port 是通的。
     * 只做 TCP 握手，不做 HTTP，验证交给 JS（它知道 /pet/info 长什么样）。
     */
    @JavascriptInterface
    public void lanScanAsync(final String portsCsv, final String timeoutMs, final String id) {
        final int to = Math.max(120, Math.min(parseInt(timeoutMs, 350), 1500));
        new Thread(() -> {
            List<String> ips = localIpv4();
            List<Integer> ports = new ArrayList<>();
            if (portsCsv != null) {
                for (String p : portsCsv.split(",")) {
                    try { int v = Integer.parseInt(p.trim()); if (v > 0 && v < 65536 && !ports.contains(v)) ports.add(v); } catch (Throwable ignored) {}
                }
            }
            if (ports.isEmpty()) { ports.add(8000); ports.add(8080); }

            Set<String> hosts = new LinkedHashSet<>();
            int segs = 0;
            for (String ip : ips) {
                int idx = ip.lastIndexOf('.');
                if (idx <= 0) continue;
                if (++segs > 3) break;
                String pre = ip.substring(0, idx + 1);
                for (int i = 1; i <= 254; i++) hosts.add(pre + i);
            }

            final List<String> hits = java.util.Collections.synchronizedList(new ArrayList<>());
            int threads = Math.min(64, Math.max(8, hosts.size() / 4));
            ExecutorService pool = Executors.newFixedThreadPool(threads);
            final CountDownLatch latch = new CountDownLatch(hosts.size() * ports.size());
            for (final String h : hosts) {
                for (final int port : ports) {
                    pool.execute(() -> {
                        Socket s = null;
                        try {
                            s = new Socket();
                            s.connect(new java.net.InetSocketAddress(h, port), to);
                            hits.add(h + ":" + port);
                        } catch (Throwable ignored) {
                        } finally {
                            try { if (s != null) s.close(); } catch (Throwable ignored) {}
                            latch.countDown();
                        }
                    });
                }
            }
            try { latch.await(12, TimeUnit.SECONDS); } catch (Throwable ignored) {}
            pool.shutdownNow();

            StringBuilder sb = new StringBuilder("{\"hosts\":[");
            boolean first = true;
            synchronized (hits) {
                for (String h : hits) {
                    if (!first) sb.append(',');
                    sb.append(JSONObject.quote(h));
                    first = false;
                }
            }
            sb.append("],\"localIps\":[");
            first = true;
            for (String ip : ips) {
                if (!first) sb.append(',');
                sb.append(JSONObject.quote(ip));
                first = false;
            }
            sb.append("]}");
            js("window.__nativeScanResult(" + JSONObject.quote(id) + "," + JSONObject.quote(sb.toString()) + ");");
        }).start();
    }

    /* ---------------- 网络（异步，回到 JS） ---------------- */
    @JavascriptInterface
    public void httpAsync(final String url, final String method, final String headersJson,
                          final String body, final String timeout, final String id) {
        new Thread(() -> {
            String out;
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                c.setRequestMethod(method == null || method.isEmpty() ? "GET" : method);
                c.setConnectTimeout(15000);
                c.setReadTimeout(parseInt(timeout, 60000));
                c.setRequestProperty("Accept", "application/json, text/plain, */*");
                if (headersJson != null && headersJson.length() > 2) {
                    JSONObject h = new JSONObject(headersJson);
                    for (java.util.Iterator<String> it = h.keys(); it.hasNext(); ) {
                        String k = it.next();
                        c.setRequestProperty(k, h.optString(k));
                    }
                }
                if (body != null && !body.isEmpty() && !"GET".equalsIgnoreCase(method)) {
                    c.setDoOutput(true);
                    c.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                    OutputStream os = c.getOutputStream();
                    os.write(body.getBytes(StandardCharsets.UTF_8));
                    os.flush(); os.close();
                }
                int code = c.getResponseCode();
                InputStream is = code >= 400 ? c.getErrorStream() : c.getInputStream();
                String text = readAll(is);
                out = "{\"status\":" + code + ",\"text\":" + JSONObject.quote(text) + "}";
                c.disconnect();
            } catch (Throwable t) {
                out = "{\"status\":0,\"text\":\"\",\"error\":" + JSONObject.quote(String.valueOf(t.getMessage())) + "}";
            }
            js("window.__nativeHttpResult(" + JSONObject.quote(id) + "," + JSONObject.quote(out) + ");");
        }).start();
    }

    /* ---------------- 内置本地小模型（llama.cpp + Qwen2.5-0.5B-Instruct，本机跑） ---------------- */
    /** 同步查状态：引擎在不在、模型下没下、跑没跑 */
    @JavascriptInterface
    public String llmStatus() {
        try { return LlmEngine.get(ctx).statusJson(); } catch (Throwable t) { return "{\"supported\":false,\"error\":\"LLM_STATUS_FAIL\"}"; }
    }

    /** 下载模型（如果还没下）+ 启动本机引擎；进度和结果都回 JS */
    @JavascriptInterface
    public void llmStartAsync(final String id, final String tier) {
        new Thread(() -> {
            String out;
            try {
                out = LlmEngine.get(ctx).ensureAndStart(tier, json -> emit("llm", json));
            } catch (Throwable t) {
                out = "{\"ok\":false,\"error\":" + JSONObject.quote(String.valueOf(t.getMessage() == null ? t : t.getMessage())) + "}";
            }
            js("window.__nativeLlmResult && window.__nativeLlmResult(" + JSONObject.quote(id) + "," + JSONObject.quote(out) + ");");
        }).start();
    }

    @JavascriptInterface
    public void llmStop() {
        try { LlmEngine.get(ctx).stop(); } catch (Throwable ignored) { }
    }

    /* ---------------- 手机日历（异步，回到 JS） ---------------- */
    /** 读未来 40 天 + 过去 25 天的日历事件标题，够认节日了；没权限就顺手申请一次 */
    @JavascriptInterface
    public void calendarAsync(final String id) {
        final android.app.Activity act = MainActivity.get();
        if (act == null) {
            js("window.__nativeCalendarResult(" + JSONObject.quote(id) + "," + JSONObject.quote("{\"ok\":false,\"need\":false,\"events\":[]}") + ");");
            return;
        }
        boolean granted = act.checkSelfPermission(android.Manifest.permission.READ_CALENDAR)
                == android.content.pm.PackageManager.PERMISSION_GRANTED;
        if (!granted) {
            act.runOnUiThread(() -> act.requestPermissions(
                    new String[]{android.Manifest.permission.READ_CALENDAR}, MainActivity.REQ_CALENDAR));
            js("window.__nativeCalendarResult(" + JSONObject.quote(id) + "," + JSONObject.quote("{\"ok\":false,\"need\":true,\"events\":[]}") + ");");
            return;
        }
        new Thread(() -> {
            org.json.JSONArray arr = new org.json.JSONArray();
            long now = System.currentTimeMillis();
            long from = now - 25L * 86400000L, to = now + 40L * 86400000L;
            android.database.Cursor c = null;
            try {
                c = act.getContentResolver().query(
                        android.provider.CalendarContract.Events.CONTENT_URI,
                        new String[]{"TITLE", "DTSTART", "ALL_DAY", "CALENDAR_DISPLAY_NAME"},
                        "DTSTART >= ? AND DTSTART <= ?", new String[]{String.valueOf(from), String.valueOf(to)},
                        "DTSTART ASC");
                if (c != null) {
                    while (c.moveToNext() && arr.length() < 400) {
                        org.json.JSONObject o = new org.json.JSONObject();
                        o.put("title", c.getString(0) == null ? "" : c.getString(0));
                        o.put("start", c.getLong(1));
                        o.put("allDay", c.getInt(2) == 1);
                        o.put("cal", c.getString(3) == null ? "" : c.getString(3));
                        arr.put(o);
                    }
                }
            } catch (Throwable t) {
                js("window.__nativeCalendarResult(" + JSONObject.quote(id) + "," + JSONObject.quote(
                        "{\"ok\":false,\"need\":false,\"events\":[],\"error\":" + JSONObject.quote(String.valueOf(t.getMessage())) + "}") + ");");
                return;
            } finally {
                if (c != null) try { c.close(); } catch (Throwable t) {}
            }
            String out = "{\"ok\":true,\"need\":false,\"events\":" + arr.toString() + "}";
            js("window.__nativeCalendarResult(" + JSONObject.quote(id) + "," + JSONObject.quote(out) + ");");
        }).start();
    }

    @JavascriptInterface
    public void transcribeAsync(final String base, final String key, final String model,
                                final String b64, final String id) {
        new Thread(() -> {
            String text = "", err = "";
            try {
                byte[] wav = android.util.Base64.decode(b64, android.util.Base64.DEFAULT);
                String boundary = "----xiaoyu" + System.currentTimeMillis();
                ByteArrayOutputStream bo = new ByteArrayOutputStream();
                String head = "--" + boundary + "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"speech.wav\"\r\nContent-Type: audio/wav\r\n\r\n";
                bo.write(head.getBytes(StandardCharsets.UTF_8));
                bo.write(wav);
                bo.write(("\r\n--" + boundary + "\r\nContent-Disposition: form-data; name=\"model\"\r\n\r\n" + model + "\r\n").getBytes(StandardCharsets.UTF_8));
                bo.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"language\"\r\n\r\nzh\r\n").getBytes(StandardCharsets.UTF_8));
                bo.write(("--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));

                HttpURLConnection c = (HttpURLConnection) new URL(base.replaceAll("/+$", "") + "/audio/transcriptions").openConnection();
                c.setRequestMethod("POST");
                c.setDoOutput(true);
                c.setConnectTimeout(15000);
                c.setReadTimeout(90000);
                c.setRequestProperty("Content-Type", "multipart/form-data; boundary=" + boundary);
                if (key != null && !key.isEmpty()) c.setRequestProperty("Authorization", "Bearer " + key);
                OutputStream os = c.getOutputStream();
                os.write(bo.toByteArray()); os.flush(); os.close();
                String res = readAll(c.getInputStream());
                try { text = new JSONObject(res).optString("text", ""); }
                catch (Throwable t) { text = res == null ? "" : res.trim(); }
            } catch (Throwable t) { err = String.valueOf(t.getMessage()); }
            String out = "{\"text\":" + JSONObject.quote(text) + ",\"error\":" + JSONObject.quote(err) + "}";
            js("window.__nativeHttpResult(" + JSONObject.quote(id) + "," + JSONObject.quote(out) + ");");
        }).start();
    }

    /* ---------------- 窗口 ---------------- */
    @JavascriptInterface
    public void moveWindow(final int dx, final int dy) {
        if (service != null) main.post(() -> service.moveBy(dx, dy));
    }

    @JavascriptInterface
    public void resizeWindow(final int wdp, final int hdp) {
        final PetService sv = service;
        if (sv != null) main.post(() -> { try { sv.resizeWindow(wdp, hdp); } catch (Throwable t) {} });
    }

    @JavascriptInterface public void setAlwaysTop(boolean f) { }
    @JavascriptInterface public void setPetSize(int px) { }
    @JavascriptInterface public void setIgnoreMouse(boolean f) { }

    @JavascriptInterface
    public void hideWindow() {
        if (service != null) main.post(() -> service.hideOverlay());
    }

    @JavascriptInterface
    public void quit() {
        main.post(() -> {
            try { if (service != null) service.stopSelf(); } catch (Throwable t) {}
            try { if (host instanceof MainActivity) ((MainActivity) host).finish(); } catch (Throwable t) {}
            android.os.Process.killProcess(android.os.Process.myPid());
        });
    }

    @JavascriptInterface
    public void openPanel() {
        main.post(() -> {
            try {
                Intent i = new Intent(ctx, MainActivity.class);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                ctx.startActivity(i);
            } catch (Throwable t) {}
        });
    }

    @JavascriptInterface
    public void startOverlay() {
        main.post(() -> {
            try {
                ctx.getSharedPreferences("xiaoyu", Context.MODE_PRIVATE).edit().putBoolean("wantOverlay", true).apply();
                if (PetService.get() != null) return;   // 已有悬浮窗服务，别重复拉起/叠 WebView
                Intent i = new Intent(ctx, PetService.class);
                if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i); else ctx.startService(i);
            } catch (Throwable t) {}
        });
    }

    /** 悬浮窗网页首帧画好后回调：PetService 收到后才把 alpha 0 的 WebView 亮相 */
    @JavascriptInterface
    public void overlayReady() {
        main.post(() -> {
            try {
                PetService svc = PetService.get();
                if (svc != null) svc.onOverlayReady();
            } catch (Throwable t) {}
        });
    }

    @JavascriptInterface
    public void stopOverlay() {
        main.post(() -> {
            // 记住「用户主动关掉了」，否则回到 App 时 onWindowFocusChanged 又把它拉起来
            ctx.getSharedPreferences("xiaoyu", Context.MODE_PRIVATE).edit().putBoolean("wantOverlay", false).apply();
            try { ctx.stopService(new Intent(ctx, PetService.class)); } catch (Throwable t) {}
        });
    }

    @JavascriptInterface
    public boolean canOverlay() {
        if (Build.VERSION.SDK_INT >= 23) return android.provider.Settings.canDrawOverlays(ctx);
        return true;
    }

    /* ---------------- 系统 ---------------- */
    @JavascriptInterface
    public void setTouchThrough(final boolean on) {
        main.post(new Runnable() { @Override public void run() {
            try {
                PetService svc = PetService.get();
                if (svc != null) svc.setTouchThrough(on);
                else PetService.storeTouchThrough(ctx, on);
            } catch (Throwable t) {}
        }});
    }

    @JavascriptInterface
    public boolean isOfficial() {
        return SigCheck.official;
    }

    @JavascriptInterface
    public boolean isTouchThrough() {
        PetService svc = PetService.get();
        return svc != null && svc.isTouchThrough();
    }

    /** 官方 QQ 群：优先用 QQ 的群卡片协议（不需要官网 key），失败就复制群号 */
    @JavascriptInterface
    public void copyText(String t) {
        try {
            android.content.ClipboardManager cm =
                    (android.content.ClipboardManager) ctx.getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("text", t == null ? "" : t));
            toast(L10n.t("已复制", "已複製", "已複製", "コピーしました", "Copied"));
        } catch (Throwable e) { }
    }

    @JavascriptInterface
    public void openQQGroup(final String code) {
        final String uin = (code == null || code.trim().isEmpty()) ? "477256988" : code.trim();
        try {
            android.content.ClipboardManager cm =
                    (android.content.ClipboardManager) ctx.getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("QQ群号", uin));
        } catch (Throwable t) { }

        String[] urls = {
                "mqqapi://card/show_pslcard?src_type=internal&version=1&uin=" + uin
                        + "&card_type=group&source=external",
                "mqqapi://card/show_pslcard?src_type=internal&version=1&uin=" + uin + "&card_type=group"
        };
        for (String u : urls) {
            try {
                Intent it = new Intent(Intent.ACTION_VIEW, Uri.parse(u));
                it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(it);
                return;
            } catch (Throwable ignore) { }
        }
        // 没装 QQ / 被拦：退到网页，同时群号已经在剪贴板里
        try {
            Intent it = new Intent(Intent.ACTION_VIEW, Uri.parse("https://qun.qq.com/"));
            it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(it);
            toast(L10n.t("没跳起 QQ，群号 ", "未能開啟 QQ，群號 ", "未能開啟 QQ，群號 ", "QQ を開けませんでした。グループ番号 ", "Couldn't open QQ — group number ") + uin + L10n.t(" 已复制，去 QQ 搜一下", " 已複製，去 QQ 搜尋", " 已複製，去 QQ 搜尋", " をコピーしました。QQ で検索してください", " copied, search it in QQ"));
        } catch (Throwable t) {
            toast(L10n.t("群号 ", "群號 ", "群號 ", "グループ番号 ", "Group number ") + uin + L10n.t(" 已复制到剪贴板", " 已複製到剪貼簿", " 已複製到剪貼簿", " をコピーしました", " copied to clipboard"));
        }
    }

    @JavascriptInterface
    public void setClickThrough(final boolean on) {
        // 和 setTouchThrough 一样切回主线程；在 JavaBridge 线程直接 updateViewLayout 会抛 CalledFromWrongThread，个别 ROM 上会直接带走进程
        main.post(() -> { try { PetService.setThrough(ctx, on); } catch (Throwable t) {} });
    }

    @JavascriptInterface
    public void setPetPx(final int px) { main.post(() -> { try { PetService.setPx(ctx, px); } catch (Throwable t) {} }); }

    @JavascriptInterface
    public boolean getClickThrough() { return PetService.isThroughOn(ctx); }

    @JavascriptInterface
    public void openBrowser(String url) {
        try {
            Intent it = new Intent(ctx, BrowserActivity.class);
            it.putExtra("url", url == null ? "" : url);
            it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(it);
        } catch (Throwable t) { toast(L10n.t("打不开浏览器：", "開不到瀏覽器：", "無法開啟瀏覽器：", "ブラウザを開けません：", "Can't open the browser: ") + t.getMessage()); }
    }

    @JavascriptInterface
    public void openUrl(String url) {
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(i);
        } catch (Throwable t) { toast(L10n.t("打不开：", "開不到：", "無法開啟：", "開けません：", "Can't open: ") + url); }
    }

    /** 插件市场：唤起 DSHA 的原生安装入口（dsha://install?url=...&name=...&version=...） */
    @JavascriptInterface
    public String installDshPlugin(String url, String name, String version) {
        String u = url == null ? "" : url.trim();
        if (u.isEmpty()) return "{\"ok\":false,\"code\":\"BAD_SPEC\"}";
        try {
            StringBuilder sb = new StringBuilder("dsha://install?url=").append(Uri.encode(u));
            if (name != null && !name.trim().isEmpty()) sb.append("&name=").append(Uri.encode(name.trim()));
            if (version != null && !version.trim().isEmpty()) sb.append("&version=").append(Uri.encode(version.trim()));
            final Intent it = new Intent(Intent.ACTION_VIEW, Uri.parse(sb.toString()));
            it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            if (it.resolveActivity(ctx.getPackageManager()) == null) {
                return "{\"ok\":false,\"code\":\"NO_DSHA\"}";
            }
            main.post(() -> {
                try { ctx.startActivity(it); }
                catch (Throwable t) { toast(L10n.t("打不开 DSHA：", "開不到 DSHA：", "無法開啟 DSHA：", "DSHA を開けません：", "Can't open DSHA: ") + t.getMessage()); }
            });
            return "{\"ok\":true}";
        } catch (Throwable t) {
            return "{\"ok\":false,\"code\":\"ERROR\",\"msg\":" + JSONObject.quote(String.valueOf(t.getMessage())) + "}";
        }
    }

    @JavascriptInterface
    public String launchApp(String name) {
        String pkg = mapPkg(name);
        try {
            Intent i = ctx.getPackageManager().getLaunchIntentForPackage(pkg);
            if (i == null) {
                i = new Intent(Intent.ACTION_MAIN);
                i.addCategory(Intent.CATEGORY_LAUNCHER);
                i.setPackage(pkg);
            }
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(i);
            return "{\"ok\":true,\"pkg\":" + JSONObject.quote(pkg) + "}";
        } catch (Throwable t) {
            return "{\"ok\":false,\"msg\":" + JSONObject.quote("找不到这个应用：" + name) + "}";
        }
    }

    private String mapPkg(String name) {
        String n = name == null ? "" : name.trim();
        String low = n.toLowerCase(Locale.ROOT);
        Map<String, String> m = new HashMap<>();
        m.put("微信", "com.tencent.mm");
        m.put("wechat", "com.tencent.mm");
        m.put("qq", "com.tencent.mobileqq");
        m.put("抖音", "com.ss.android.ugc.aweme");
        m.put("douyin", "com.ss.android.ugc.aweme");
        m.put("b站", "tv.danmaku.bili");
        m.put("哔哩哔哩", "tv.danmaku.bili");
        m.put("bilibili", "tv.danmaku.bili");
        m.put("三角洲", "com.tencent.tmgp.dfm");
        m.put("三角洲行动", "com.tencent.tmgp.dfm");
        m.put("相机", "com.android.camera");
        m.put("设置", "com.android.settings");
        m.put("浏览器", "com.android.chrome");
        if (m.containsKey(n)) return m.get(n);
        if (m.containsKey(low)) return m.get(low);
        return n.contains(".") ? n : n;
    }

    @JavascriptInterface
    public void toast(final String msg) {
        main.post(() -> Toast.makeText(ctx, msg, Toast.LENGTH_SHORT).show());
    }

    @JavascriptInterface
    public void notify(String title, String body) { toast(title + " " + body); }

    @JavascriptInterface
    public String clipboardRead() {
        try {
            ClipboardManager cm = (ClipboardManager) ctx.getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm != null && cm.hasPrimaryClip()) {
                ClipData cd = cm.getPrimaryClip();
                if (cd != null && cd.getItemCount() > 0) {
                    CharSequence t = cd.getItemAt(0).coerceToText(ctx);
                    return t == null ? "" : t.toString();
                }
            }
        } catch (Throwable t) {}
        return "";
    }

    @JavascriptInterface
    public void clipboardWatch(boolean on) {
        clipOn = on;
        if (!on) return;
        if (clipThread != null && clipThread.isAlive()) return;
        clipThread = new Thread(() -> {
            lastClip = clipboardRead();
            while (clipOn) {
                try { Thread.sleep(1200); } catch (InterruptedException e) { break; }
                String t = clipboardRead();
                if (t != null && !t.isEmpty() && !t.equals(lastClip)) {
                    lastClip = t;
                    String[] lines = t.split("\n");
                    int from = Math.max(0, lines.length - 5);
                    for (int i = from; i < lines.length; i++) {
                        String line = lines[i].trim();
                        if (line.isEmpty()) continue;
                        emit("danmu", "{\"text\":" + JSONObject.quote(line) + ",\"user\":\"弹幕\"}");
                    }
                }
            }
        });
        clipThread.start();
    }

    @JavascriptInterface
    public void danmuBridge(boolean on, int port) {
        if (danmu != null) { danmu.stop(); danmu = null; }
        if (!on) return;
        danmu = new DanmuServer(port <= 0 ? 47653 : port, (text, user) ->
                emit("danmu", "{\"text\":" + JSONObject.quote(text) + ",\"user\":" + JSONObject.quote(user) + "}"));
        danmu.start();
    }

    @JavascriptInterface
    public void saveConfig(String json) { }

    /* ---------- Agent 操控权限（无障碍） ---------- */
    @JavascriptInterface
    public boolean hasAccess() { return AccessUtil.has(ctx); }

    @JavascriptInterface
    public void setUiDepth(int n) {
        if (host instanceof MainActivity) ((MainActivity) host).setUiDepth(n);
    }

    @JavascriptInterface
    public void setOnlyDesktop(boolean on) {
        PetService.onlyDesktop = on;
        ctx.getSharedPreferences("xiaoyu", Context.MODE_PRIVATE).edit().putBoolean("onlyDesktop", on).apply();
        if (!on) {
            PetService sv = PetService.get();
            if (sv != null) sv.setPetVisible(true);
        }
    }

    @JavascriptInterface
    public void openAccessSettings() {
        // 系统设置页本身就是毛玻璃 UI，小鱼再浮在上面每帧都要多合成一次，直接先收起来
        try { PetService sv = PetService.get(); if (sv != null) sv.setPetVisible(false); } catch (Throwable t) { }
        try {
            Intent it = new Intent(android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS);
            it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(it);
        } catch (Throwable t) { toast(L10n.t("打不开无障碍设置：", "開不到無障礙設定：", "無法開啟無障礙設定：", "アクセシビリティ設定を開けません：", "Can't open accessibility settings: ") + t.getMessage()); }
    }

    /** 回调式点击：立刻返回，做完再调 JS，绝不阻塞 WebView 的桥线程 */
    private static android.os.HandlerThread tapThread;
    private static android.os.Handler tapHandler;

    private static synchronized android.os.Handler tapLooper() {
        if (tapHandler == null) {
            tapThread = new android.os.HandlerThread("xy-tap");
            tapThread.start();
            tapHandler = new android.os.Handler(tapThread.getLooper());
        }
        return tapHandler;
    }

    @JavascriptInterface
    public void tapText(final String text, final String cbId) {
        final AgentService svc = AgentService.get();
        if (svc == null) { postTap(cbId, false, "无障碍没开"); return; }
        // 遍历上千个节点放在后台线程：主线程一旦卡住，整个界面就「点不动」
        tapLooper().post(new Runnable() {
            @Override public void run() {
                String r;
                try { r = svc.tapByText(text); } catch (Throwable t) { r = "fail: " + t.getMessage(); }
                boolean ok = r != null && !r.startsWith("fail");
                postTap(cbId, ok, ok ? r : (r == null ? "失败" : r.replaceFirst("^fail: ?", "")));
            }
        });
    }

    private void postTap(final String cbId, final boolean ok, final String msg) {
        if (web == null || cbId == null) return;
        final String js = "window.__agentResult && window.__agentResult(" + JSONObject.quote(cbId)
                + "," + ok + "," + JSONObject.quote(msg == null ? "" : msg) + ")";
        main.post(new Runnable() { @Override public void run() {
            try { web.evaluateJavascript(js, null); } catch (Throwable t) { }
        } });
    }

    @JavascriptInterface
    public String getOrientation() {
        try {
            int r = ctx.getResources().getConfiguration().orientation;
            return r == android.content.res.Configuration.ORIENTATION_LANDSCAPE ? "landscape" : "portrait";
        } catch (Throwable t) { return "portrait"; }
    }

    @JavascriptInterface
    public String navBack() {
        AgentService svc = AgentService.get();
        if (svc == null) return "fail: 无障碍没开";
        return svc.back() ? "已返回" : "fail: 返回失败";
    }

    @JavascriptInterface
    public String navHome() {
        AgentService svc = AgentService.get();
        if (svc == null) return "fail: 无障碍没开";
        return svc.home() ? "已回到桌面" : "fail: 回桌面失败";
    }

    /* ---------------- 语音 ---------------- */
    private boolean ttsInit = false;
    private void ensureTts() {
        if (ttsInit || !speech) return;
        ttsInit = true;
        initTts();
    }

    private void initTts() {
        tts = new TextToSpeech(ctx, status -> {
            if (status == TextToSpeech.SUCCESS) {
                ttsReady = true;
                try {
                    int r = tts.setLanguage(L10n.loc());
                    if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) tts.setLanguage(Locale.getDefault());
                    tts.setPitch(1.12f);
                } catch (Throwable t) {}
                if (pendingSpeak != null) { String s = pendingSpeak; pendingSpeak = null; speak(s, ttsRate); }
            }
        });
        try {
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { speaking = true; }
                @Override public void onDone(String id) { speaking = false; resumeAsr(); }
                @Override public void onError(String id) { speaking = false; resumeAsr(); }
            });
        } catch (Throwable t) {}
    }

    /** 界面切了语言 → 原生 Toast / 通知 / 朗读音色跟着换 */
    @JavascriptInterface
    public void setLang(String code) { L10n.setLang(code); }

    @JavascriptInterface
    public void tts(final String text, float rate) {
        if (!speech) return;
        ttsRate = rate <= 0 ? 1.0f : rate;
        main.post(() -> speak(text, ttsRate));
    }

    private void speak(String text, float rate) {
        if (text == null || text.isEmpty() || !speech) return;
        ensureTts();
        if (!ttsReady) { pendingSpeak = text; return; }
        try {
            Locale want = L10n.loc();
            if (curVoice == null || !want.equals(curVoice)) {
                int r = tts.setLanguage(want);
                if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) tts.setLanguage(Locale.getDefault());
                curVoice = want;
            }
            if (listening && sr != null) { wantListen = true; sr.cancel(); listening = false; }
            tts.setSpeechRate(rate);
            Bundle p = new Bundle();
            tts.speak(text, TextToSpeech.QUEUE_FLUSH, p, "xy" + System.currentTimeMillis());
        } catch (Throwable t) {}
    }

    @JavascriptInterface
    public void ttsStop() {
        main.post(() -> { try { if (tts != null) tts.stop(); } catch (Throwable t) {} speaking = false; });
    }

    @JavascriptInterface
    public void startASR() {
        if (!speech) {
            emit("asr", "{\"text\":\"\",\"final\":false,\"error\":\"悬浮窗不占用麦克风\"}");
            return;
        }
        main.post(() -> {
            wantListen = true;
            if (ServicePerm.hasMic(ctx)) startListening();
            else emit("asr", "{\"text\":\"\",\"final\":false,\"error\":\"没有麦克风权限\"}");
        });
    }

    private int asrFail = 0;

    @JavascriptInterface
    public void stopASR() {
        main.post(() -> {
            wantListen = false;
            try { if (sr != null) sr.cancel(); } catch (Throwable t) {}
            listening = false;
        });
    }

    private void resumeAsr() {
        if (wantListen && !listening) main.postDelayed(this::startListening, 400);
    }

    private void startListening() {
        if (speaking) return;
        try {
            if (sr == null) {
                if (!SpeechRecognizer.isRecognitionAvailable(ctx)) {
                    emit("asr", "{\"text\":\"\",\"final\":false,\"error\":\"此手机没有系统语音识别\"}");
                    return;
                }
                sr = SpeechRecognizer.createSpeechRecognizer(ctx);
                sr.setRecognitionListener(new RecognitionListener() {
                    @Override public void onReadyForSpeech(Bundle params) {}
                    @Override public void onBeginningOfSpeech() {}
                    @Override public void onRmsChanged(float rmsdB) {}
                    @Override public void onBufferReceived(byte[] buffer) {}
                    @Override public void onEndOfSpeech() {}
                    @Override public void onError(int error) {
                        listening = false;
                        if (wantListen && error != SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
                            // 退避：失败越多等越久，别让识别器 700ms 一次死循环把 CPU 占满
                            asrFail++;
                            int delay = Math.min(30000, 700 * (1 << Math.min(asrFail, 5)));
                            main.postDelayed(Bridge.this::startListening, delay);
                        }
                    }
                    @Override public void onResults(Bundle results) {
                        listening = false;
                        asrFail = 0;
                        ArrayList<String> list = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        String text = (list != null && !list.isEmpty()) ? list.get(0) : "";
                        if (!text.isEmpty()) emit("asr", "{\"text\":" + JSONObject.quote(text) + ",\"final\":true}");
                        if (wantListen) main.postDelayed(Bridge.this::startListening, 500);
                    }
                    @Override public void onPartialResults(Bundle partial) {
                        ArrayList<String> list = partial.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        if (list != null && !list.isEmpty() && list.get(0).length() > 0) {
                            emit("asr", "{\"text\":" + JSONObject.quote(list.get(0)) + ",\"final\":false}");
                        }
                    }
                    @Override public void onEvent(int eventType, Bundle params) {}
                });
            }
            Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "zh-CN");
            i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            sr.startListening(i);
            listening = true;
        } catch (Throwable t) {
            listening = false;
        }
    }

    /* ---------------- 工具 ---------------- */
    static String readAll(InputStream is) throws Exception {
        if (is == null) return "";
        BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8));
        StringBuilder sb = new StringBuilder();
        String line;
        while ((line = br.readLine()) != null) sb.append(line).append('\n');
        br.close();
        return sb.toString();
    }

    static int parseInt(String s, int def) {
        try { return Integer.parseInt(s.trim()); } catch (Throwable t) { return def; }
    }
}
