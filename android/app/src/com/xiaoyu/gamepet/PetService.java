package com.xiaoyu.gamepet;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.PixelFormat;
import android.os.Build;
import android.os.IBinder;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** 桌面悬浮窗：把同一套网页宠物放到桌面上 */
public class PetService extends Service {
    private WindowManager wm;
    private WebView web;
    private WindowManager.LayoutParams lp;
    private static PetService inst;
    /** 只在桌面/本应用显示（别的 App 前台时自动收起，省掉每帧跨窗口合成） */
    public static boolean onlyDesktop = true;
    /** 本应用在前台时不要把悬浮窗也画出来：两个 WebView 叠加会让合成翻倍 */
    public static boolean appForeground = false;
    private static String homePkg = null;
    private boolean touchThrough = false;
    private boolean lastAccess = false;
    private android.os.Handler guard;
    private Bridge bridge;
    private int sw, sh;

    @Override
    public void onCreate() {
        super.onCreate();
        startForegroundNotif();
        registerScreenRx();
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        android.util.DisplayMetrics dm = getResources().getDisplayMetrics();
        sw = dm.widthPixels;
        sh = dm.heightPixels;

        web = new WebView(this);
        web.setBackgroundColor(0x00000000);
        // 悬浮窗同理，交回 WebView 自身分块合成
        // 不让系统无障碍去遍历这个 WebView（DOM 上千节点 + 动画，一开无障碍就卡整机）
        web.setImportantForAccessibility(android.view.View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        WebSettings s = web.getSettings();
        if (Build.VERSION.SDK_INT >= 29) {
            try { s.setForceDark(WebSettings.FORCE_DARK_OFF); } catch (Throwable t) {}
        }
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        if (Build.VERSION.SDK_INT >= 21) s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);

        bridge = new Bridge(this, web, false);   // 悬浮窗不碰麦克风/TTS，语音只由主界面那一份负责
        bridge.setService(this);
        web.addJavascriptInterface(bridge, "AndroidBridge");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean onRenderProcessGone(android.webkit.WebView view, android.webkit.RenderProcessGoneDetail detail) {
                // 悬浮窗的渲染进程被回收：销毁旧 WebView，稍后重启服务换一个新的
                rebuildLater();
                return true;
            }
        });
        web.loadUrl("file:///android_asset/www/index.html?overlay=1");

        // 窗口只包住角色本身，别拿一大块透明矩形挡住别的 App
        int petPx = getSharedPreferences("xiaoyu", MODE_PRIVATE).getInt("petPx", 220);
        int w = (int) (Math.max(190, petPx * 1.34) * dm.density);
        int h = (int) ((petPx + 62) * dm.density);
        int type = Build.VERSION.SDK_INT >= 26
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;
        lp = new WindowManager.LayoutParams(w, h, type,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                        | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH
                        | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.BOTTOM | Gravity.END;
        lp.x = (int) (10 * dm.density);
        lp.y = (int) (110 * dm.density);

        // 默认「不挡操作」：整个悬浮窗不接收触摸，别的 App 照常点
        touchThrough = getSharedPreferences("xiaoyu", MODE_PRIVATE).getBoolean("through", false);
        onlyDesktop = getSharedPreferences("xiaoyu", MODE_PRIVATE).getBoolean("onlyDesktop", true);
        if (touchThrough) lp.flags |= WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;

        getSharedPreferences("xiaoyu", MODE_PRIVATE).edit().putBoolean("wantOverlay", true).apply();
        inst = this;
        // 2.9.11：App 在前台时启动悬浮窗先藏起来，别叠在主界面上变成两层桌宠
        if (appForeground) web.setVisibility(View.GONE);
        try { wm.addView(web, lp); } catch (Throwable t) { t.printStackTrace(); }
        startAccessGuard();

        // 长按打开完整界面
        web.setOnLongClickListener(v -> {
            bringApp();
            return true;
        });
    }

    /** 点穿：整个悬浮窗变成不接收触摸，屏幕上其他地方完全不受影响 */
    public void setTouchThrough(boolean on) {
        touchThrough = on;
        if (lp == null || web == null) return;
        if (on) lp.flags |= WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
        else lp.flags &= ~WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
        try { wm.updateViewLayout(web, lp); } catch (Throwable t) {}
    }

    public boolean isTouchThrough() { return touchThrough; }

    /** 静态入口：App 内也能切换「点穿透」，并记住选择 */
    public static void setThrough(Context ctx, boolean on) {
        ctx.getSharedPreferences("xiaoyu", MODE_PRIVATE).edit().putBoolean("through", on).apply();
        if (inst != null) inst.setTouchThrough(on);
    }

    /** 桌宠大小变了：窗口跟着收紧，别留一大块透明区域 */
    public static void setPx(Context ctx, int px) {
        ctx.getSharedPreferences("xiaoyu", MODE_PRIVATE).edit().putInt("petPx", px).apply();
        if (inst != null) inst.applySize(px);
    }

    public void applySize(int petPx) {
        if (lp == null || wm == null || web == null) return;
        float d = getResources().getDisplayMetrics().density;
        lp.width = (int) (Math.max(190, petPx * 1.34) * d);
        lp.height = (int) ((petPx + 62) * d);
        try { wm.updateViewLayout(web, lp); } catch (Throwable t) {}
    }

    public static boolean isThroughOn(Context ctx) {
        return ctx.getSharedPreferences("xiaoyu", MODE_PRIVATE).getBoolean("through", false);
    }

    public static PetService get() { return inst; }

    /** 横竖屏切换：窗口收紧，并把方向告诉网页（网页自己也会用传感器算一遍，双保险） */
    @Override public void onConfigurationChanged(android.content.res.Configuration cfg) {
        super.onConfigurationChanged(cfg);
        try {
            boolean land = cfg.orientation == android.content.res.Configuration.ORIENTATION_LANDSCAPE;
            int petPx = getSharedPreferences("xiaoyu", MODE_PRIVATE).getInt("petPx", 220);
            float d = getResources().getDisplayMetrics().density;
            if (lp != null && wm != null && web != null) {
                if (land) {
                    lp.width = (int) (Math.max(190, petPx * 1.34) * d);
                    lp.height = (int) ((petPx * 0.78 + 52) * d);
                    lp.y = (int) (26 * d);
                } else {
                    lp.width = (int) (Math.max(190, petPx * 1.34) * d);
                    lp.height = (int) ((petPx + 62) * d);
                    lp.y = (int) (110 * d);
                }
                wm.updateViewLayout(web, lp);
                final String o = land ? "landscape" : "portrait";
                web.post(new Runnable() { @Override public void run() {
                    try { web.evaluateJavascript("window.__nativeEvent&&__nativeEvent('orientation','" + o + "')", null); } catch (Throwable t) {}
                } });
            }
        } catch (Throwable t) { }
    }

    /** 无障碍被系统/安全软件关掉时，发条通知让用户一键重开 */
    private void startAccessGuard() {
        guard = new android.os.Handler(getMainLooper());
        lastAccess = AccessUtil.has(this);
        guard.postDelayed(new Runnable() {
            @Override public void run() {
                boolean now = AccessUtil.has(PetService.this);
                // 权限掉了就收不到窗口事件了，别让它一直藏着，恢复常显
                if (!now && !appForeground) setPetVisible(true);
                if (lastAccess && !now) notifyAccessLost();
                if (!lastAccess && now) cancelAccessLost();
                lastAccess = now;
                guard.postDelayed(this, 60000);
            }
        }, 60000);
    }

    private void notifyAccessLost() {
        try {
            String ch = "xiaoyu_sys";
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (Build.VERSION.SDK_INT >= 26) {
                NotificationChannel c = new NotificationChannel(ch, L10n.t("权限提醒", "權限提醒", "權限提醒", "権限の通知", "Permission alert"), NotificationManager.IMPORTANCE_HIGH);
                nm.createNotificationChannel(c);
            }
            Intent i = new Intent(android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            PendingIntent pi = PendingIntent.getActivity(this, 7, i,
                    Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
            Notification.Builder b = Build.VERSION.SDK_INT >= 26
                    ? new Notification.Builder(this, ch) : new Notification.Builder(this);
            b.setSmallIcon(android.R.drawable.ic_menu_compass)
                    .setContentTitle("小鱼的无障碍被系统关了")
                    .setContentText("点一下重新打开，它才能继续替你点按钮")
                    .setAutoCancel(true).setContentIntent(pi);
            nm.notify(7001, b.build());
        } catch (Throwable t) { }
    }

    private void cancelAccessLost() {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            nm.cancel(7001);
        } catch (Throwable t) { }
    }

    private void startForegroundNotif() {
        String ch = "xiaoyu_pet";
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            NotificationChannel channel = new NotificationChannel(ch, L10n.t("桌宠", "桌寵", "桌寵", "デスクトップペット", "Desktop pet"), NotificationManager.IMPORTANCE_LOW);
            channel.setShowBadge(false);
            nm.createNotificationChannel(channel);
        }
        Intent i = new Intent(this, MainActivity.class);
        PendingIntent pi = PendingIntent.getActivity(this, 0, i,
                Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, ch) : new Notification.Builder(this);
        b.setContentTitle("小鱼在桌面上")
                .setContentText("点开可以改设置、说话、看直播评论")
                .setSmallIcon(android.R.drawable.ic_menu_compass)
                .setOngoing(true)
                .setContentIntent(pi);
        startForeground(1001, b.build());
    }

    public void moveBy(int dx, int dy) {
        if (lp == null) return;
        lp.x = Math.max(-lp.width + 100, Math.min(sw - 80, lp.x + dx));
        lp.y = Math.max(-100, Math.min(sh - 80, lp.y + dy));
        try { wm.updateViewLayout(web, lp); } catch (Throwable t) {}
    }

    /** JS 调过来：按 dp 改悬浮窗大小，保持右下角不动 */
    public void resizeWindow(int wdp, int hdp) {
        if (lp == null) return;
        float dens = getResources().getDisplayMetrics().density;
        int w = (int) (wdp * dens);
        int h = (int) (hdp * dens);
        w = Math.max((int) (200 * dens), Math.min(sw, w));
        h = Math.max((int) (260 * dens), Math.min(sh, h));
        if (w == lp.width && h == lp.height) return;
        lp.x = lp.x + (lp.width - w);
        lp.y = lp.y + (lp.height - h);
        if (lp.x < -w + 100) lp.x = Math.max(0, sw - w);
        if (lp.y < 0) lp.y = Math.max(0, sh - h);
        lp.width = w;
        lp.height = h;
        try { wm.updateViewLayout(web, lp); } catch (Throwable t) {}
    }

    /** 供无障碍服务在窗口切换时回调：非白名单就把悬浮窗整个 GONE 掉 */
    public static void onForegroundPkg(Context ctx, String pkg) {
        PetService s = inst;
        if (s == null || pkg == null) return;
        boolean show = !onlyDesktop || pkg.equals(homePkgOf(ctx));
        if (pkg.equals(ctx.getPackageName())) show = false;   // 回到自己界面就收起来，别叠两层
        s.setPetVisible(show);
    }

    private static String homePkgOf(Context ctx) {
        if (homePkg != null) return homePkg;
        try {
            Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
            android.content.pm.ResolveInfo ri = ctx.getPackageManager().resolveActivity(home, 0);
            homePkg = (ri != null && ri.activityInfo != null) ? ri.activityInfo.packageName : "";
        } catch (Throwable t) { homePkg = ""; }
        return homePkg;
    }

    public void setPetVisible(final boolean show) {
        if (web == null) return;
        web.post(new Runnable() { @Override public void run() {
            try {
                int want = show ? View.VISIBLE : View.GONE;
                if (web.getVisibility() != want) web.setVisibility(want);
                // 收起时让网页里的动画也彻底停（GONE 只是不画，rAF/定时器还在跑）
                web.evaluateJavascript(show
                        ? "(window.Pet&&Pet.resumeAll&&Pet.resumeAll())"
                        : "(window.Pet&&Pet.pauseAll&&Pet.pauseAll())", null);
            } catch (Throwable t) { }
        } });
    }

    public void hideOverlay() {
        try { if (web != null) web.setVisibility(View.GONE); } catch (Throwable t) {}
        stopSelf();
    }

    private boolean rebuilding = false;
    private void rebuildLater() {
        if (rebuilding) return;
        rebuilding = true;
        try { if (web != null) { wm.removeView(web); web.destroy(); } } catch (Throwable t) { }
        web = null;
        stopSelf();
        try {
            new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> {
                rebuilding = false;
                try { startService(new Intent(this, PetService.class)); } catch (Throwable t) { }
            }, 400);
        } catch (Throwable t) { rebuilding = false; }
    }

    private void bringApp() {
        try {
            Intent i = new Intent(this, MainActivity.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            startActivity(i);
        } catch (Throwable t) {}
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) { return START_STICKY; }

    /** 熄屏时直接停掉 WebView 渲染，别在兜里空转 GPU */
    private android.content.BroadcastReceiver screenRx = new android.content.BroadcastReceiver() {
        @Override public void onReceive(android.content.Context c, Intent i) {
            try {
                if (web == null) return;
                if (Intent.ACTION_SCREEN_OFF.equals(i.getAction())) web.onPause();
                else {
                    web.onResume();
                    web.evaluateJavascript("window.__nativeEvent && window.__nativeEvent('resume','')", null);
                }
            } catch (Throwable t) { }
        }
    };

    private void registerScreenRx() {
        try {
            IntentFilter f = new IntentFilter();
            f.addAction(Intent.ACTION_SCREEN_OFF);
            f.addAction(Intent.ACTION_SCREEN_ON);
            registerReceiver(screenRx, f);
        } catch (Throwable t) { }
    }

    @Override
    public void onDestroy() {
        try { unregisterReceiver(screenRx); } catch (Throwable t) {}
        try { if (web != null) { wm.removeView(web); web.destroy(); } } catch (Throwable t) {}
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
