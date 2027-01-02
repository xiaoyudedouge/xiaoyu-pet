package com.xiaoyu.gamepet;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.view.WindowManager;
import android.webkit.GeolocationPermissions;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {
    /** 日历权限的 request code，别和麦克风(11)、通知(12) 撞 */
    public static final int REQ_CALENDAR = 13;
    private static MainActivity CUR = null;
    public static MainActivity get() { return CUR; }
    private WebView web;
    private Bridge bridge;
    private static final int REQ_GEO = 13;
    private GeolocationPermissions.Callback geoCb = null;
    private String geoOrigin = null;
    private boolean rendererDead = false;
    private boolean resumed = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        CUR = this;

        // 防篡改自检：签名证书指纹 + 关键资源哈希（只做门检，不封 root）
        try {
            if (!SigCheck.check(this)) {
                android.widget.Toast.makeText(this, "签名校验未通过：这可能不是官方安装包，已停用远端内容更新", android.widget.Toast.LENGTH_LONG).show();
            }
        } catch (Throwable ignored) {}

        web = new WebView(this);
        web.setBackgroundColor(0xFF0D1830);   // 不透明兜底：WebView 恢复慢时也不会黑一下
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setTextZoom(100);
        try { s.setGeolocationEnabled(true); } catch (Throwable ignored) {}

        bridge = new Bridge(this, web);
        web.addJavascriptInterface(bridge, "AndroidBridge");
        web.setWebViewClient(new WebViewClient() {
            // WebView 渲染进程在后台被系统回收：旧 WebView 只剩一张死图、点也点不动。
            // 返回 true 接住，然后重建界面（本地页面，重开很快）。
            @Override
            public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
                // 不要 finish()：在后台被回收渲染进程时 finish 会把整个任务从最近任务里清掉，用户回来 App 就没了
                rendererDead = true;
                try {
                    if (resumed && hasWindowFocus()) {
                        rendererDead = false;
                        recreate();
                    }
                } catch (Throwable t) {}
                return true;
            }
        });
        // 公益页「用我的定位推荐」：网页申请定位时弹系统权限，允许后才把定位交回给网页
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (Build.VERSION.SDK_INT < 23
                        || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                    callback.invoke(origin, true, false);
                } else {
                    geoCb = callback; geoOrigin = origin;
                    requestPermissions(new String[]{
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_GEO);
                }
            }
        });
        // 不强制 LAYER_TYPE_HARDWARE：全屏 WebView 强制硬件层会每帧重传整页纹理，反而掉帧
        // 不让系统无障碍去遍历这个 WebView（DOM 上千节点 + 动画，一开无障碍就卡整机）
        web.setImportantForAccessibility(android.view.View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        web.setOverScrollMode(android.view.View.OVER_SCROLL_NEVER);
        if (Build.VERSION.SDK_INT >= 29) {
            try { s.setForceDark(WebSettings.FORCE_DARK_OFF); } catch (Throwable t) {}   // 别让系统把玻璃改成灰板
        }
        web.loadUrl("file:///android_asset/www/index.html");

        setContentView(web);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        askMic();
        maybeOverlay();
        maybeAccess();
    }

    private void askMic() {
        if (Build.VERSION.SDK_INT >= 23 &&
                checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 11);
        }
        if (Build.VERSION.SDK_INT >= 33 &&
                checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 12);
        }
    }

    private void maybeOverlay() {
        if (Build.VERSION.SDK_INT < 23) return;
        new android.os.Handler(getMainLooper()).postDelayed(() -> {
            if (!Settings.canDrawOverlays(this)) {
                GlassDialog.show(this,
                        "把小鱼放到桌面上",
                        "要让它待在你手机桌面上（看别的 App 时也陪你），需要「显示在其他应用上层」权限。\n\n开了之后小鱼只占角色那一小块，屏幕其他地方照常点。",
                        "去开启", () -> {
                            try {
                                Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                                        Uri.parse("package:" + getPackageName()));
                                startActivity(i);
                            } catch (Throwable t) {}
                        },
                        "只在 App 里玩", null);
            } else {
                startPetService();
            }
        }, 1200);
    }

    /** 无障碍被系统关掉时用玻璃弹窗再问一次 */
    private void maybeAccess() {
        if (AccessUtil.has(this)) return;
        android.content.SharedPreferences sp = getSharedPreferences("xiaoyu", MODE_PRIVATE);
        if (sp.getBoolean("accAsked", false)) return;   // 只烦一次，之后靠界面上的提示条
        sp.edit().putBoolean("accAsked", true).apply();
        new android.os.Handler(getMainLooper()).postDelayed(() -> {
            if (isFinishing()) return;
            GlassDialog.show(this,
                    "让小鱼有自己的手",
                    "开「无障碍」后，小鱼才能替你点别的 App 里的按钮、按返回、回桌面。\n\n系统（尤其小米/华为）过一阵会自己关掉它，关掉了回来点一次就行。",
                    "去开启", () -> {
                        try {
                            Intent i = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
                            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(i);
                        } catch (Throwable t) {}
                    },
                    "先不开", null);
        }, 600);
    }

    private void startPetService() {
        try {
            Intent i = new Intent(this, PetService.class);
            if (Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i);
        } catch (Throwable t) {}
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        if (code == 11 && res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED) {
            web.evaluateJavascript("window.__nativeEvent('log','麦克风已授权')", null);
        } else if (code == REQ_CALENDAR) {
            boolean ok = res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED;
            web.evaluateJavascript("window.__nativeEvent('calendarPerm','" + ok + "')", null);
        } else if (code == REQ_GEO) {
            boolean ok = res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED;
            if (geoCb != null) { try { geoCb.invoke(geoOrigin, ok, false); } catch (Throwable ignored) {} }
            geoCb = null; geoOrigin = null;
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (!hasFocus || Build.VERSION.SDK_INT < 23 || !Settings.canDrawOverlays(this)) return;
        // 用户主动关掉过悬浮窗就别再拉起来，否则「关掉」永远关不干净
        boolean want = getSharedPreferences("xiaoyu", MODE_PRIVATE).getBoolean("wantOverlay", true);
        if (want && PetService.get() == null) startPetService();
    }

    private long lastBackAt = 0;
    /** JS 报上来的可返回层级：设置面板、提示条、弹窗等各算 1 */
    private int uiDepth = 0;

    public void setUiDepth(int n) { uiDepth = n < 0 ? 0 : n; }

    /**
     * 返回键分级：面板/提示 > 网页历史 > 「再按一次退出」。
     * 以前这里直接 moveTaskToBack，用户按一下就以为应用被杀了。
     */
    @Override protected void onPause() {
        super.onPause();
        resumed = false;
        PetService.appForeground = false;
        // 进后台先停掉主界面这层动画/视频，别和桌面悬浮窗两份同时解码把 WebView 渲染进程撑崩
        try { if (web != null) web.evaluateJavascript("(window.Pet&&Pet.pauseAll&&Pet.pauseAll())", null); } catch (Throwable t) {}
        // 离开 App 立刻把悬浮窗亮出来，不再等无障碍窗口事件或 60 秒兜底轮询
        try {
            new android.os.Handler(getMainLooper()).postDelayed(() -> {
                try {
                    if (!PetService.appForeground && !isFinishing() && !isDestroyed()) {
                        PetService svc = PetService.get();
                        if (svc != null) svc.setPetVisible(true);
                    }
                } catch (Throwable t) {}
            }, 80);
        } catch (Throwable t) {}
        // 不调用 web.onPause()：个别 ROM 上暂停后 onResume 不恢复渲染，界面就成一张死图
    }

    @Override protected void onResume() {
        super.onResume();
        resumed = true;
        if (rendererDead) {
            rendererDead = false;
            try { recreate(); return; } catch (Throwable t) {}
        }
        try { if (web != null) web.onResume(); } catch (Throwable t) { }
        // 通知网页「回前台了」：把被系统停掉的桌宠动画视频续播
        try { if (web != null) web.evaluateJavascript("(window.Pet&&Pet.resumeAll&&Pet.resumeAll());window.__nativeEvent && window.__nativeEvent('resume','')", null); } catch (Throwable t) { }
        // 从别的界面回来强制重绘一次，避免 WebView 表面被系统回收后一片黑
        try { web.postInvalidateOnAnimation(); } catch (Throwable t) { }
        // 回到自己界面时把桌面那只收起来：屏幕上一只就够，少一层合成
        PetService.appForeground = true;
        try { if (PetService.get() != null) PetService.get().setPetVisible(false); } catch (Throwable t) { }
    }

    @Override
    public void onBackPressed() {
        if (web == null) { doubleBackToExit(); return; }
        // 用 JS 主动报上来的层级数判断，不依赖 evaluateJavascript 的回调（回调在某些 ROM 上不回来，就会像卡死）
        if (uiDepth > 0) {
            try { web.evaluateJavascript("(window.__onBack && window.__onBack());", null); } catch (Throwable t) { }
            return;
        }
        afterUiBack();
    }

    private void afterUiBack() {
        if (web != null && web.canGoBack()) { web.goBack(); return; }
        doubleBackToExit();
    }

    private void doubleBackToExit() {
        long now = System.currentTimeMillis();
        if (now - lastBackAt < 2000) { finish(); return; }
        lastBackAt = now;
        try {
            android.widget.Toast.makeText(this, L10n.t("再按一次返回，退出小鱼", "再按一次返回，結束小魚", "再按一次返回，結束小魚", "もう一度戻ると小魚を終了します", "Press back again to quit Xiaoyu"), android.widget.Toast.LENGTH_SHORT).show();
        } catch (Throwable t) { }
    }

    @Override
    protected void onDestroy() {
        if (CUR == this) CUR = null;
        try { if (web != null) web.destroy(); } catch (Throwable t) {}
        super.onDestroy();
    }
}
