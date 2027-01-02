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
    /** 页面首帧画出来之前整个 WebView alpha=0，避免露出默认白底（白块闪一下） */
    private boolean pageReady = false;
    private boolean wantShow = true;
    private android.os.Handler guard;
    private Bridge bridge;
    private int sw, sh;
    /** 状态栏/导航栏/刘海等系统安全区内缩：悬浮窗必须留在安全区里，不能被拖到屏幕外或压在导航条下面 */
    private int inLeft = 0, inTop = 0, inRight = 0, inBottom = 0;
    /** 悬浮窗里桌宠是主界面 65% 大小：默认 220dp → 143dp，窗口也一起收紧，不占大半个屏幕 */
    private static final float OVERLAY_SCALE = 0.65f;
    /** 悬浮窗窗口在密度间移动的余数，避免 2.75x 屏每个小步都被四舍五入吃掉/放大 */
    private double moveResX = 0, moveResY = 0;

    @Override
    public void onCreate() {
        super.onCreate();
        if (!startForegroundNotif()) { stopSelf(); return; }
        registerScreenRx();
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        refreshScreenSize();

        web = new WebView(this);
        web.setBackgroundColor(0x00000000);
        // 先完全透明加载：等悬浮页双 rAF 后回调 overlayReady() 再淡入；加载失败/慢也不会先露出白块
        try { web.setAlpha(0f); } catch (Throwable t) {}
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
        wantShow = !appForeground;
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                // 兜底通知：app.js 自己也会在双 rAF 后调 overlayReady，这里重复调无害（幂等）
                try {
                    view.evaluateJavascript("(function(){function s(){try{window.AndroidBridge&&AndroidBridge.overlayReady&&AndroidBridge.overlayReady()}catch(e){}}if(document.readyState==='complete')requestAnimationFrame(function(){requestAnimationFrame(s)});else window.addEventListener('load',function(){requestAnimationFrame(function(){requestAnimationFrame(s)})});})()", null);
                } catch (Throwable t) {}
            }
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
        boolean land = getResources().getConfiguration().orientation == android.content.res.Configuration.ORIENTATION_LANDSCAPE;
        int[] sz = overlayWindowSize(petPx, land);
        int w = sz[0], h = sz[1];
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
        float dens = getResources().getDisplayMetrics().density;
        lp.x = (int) (10 * dens);
        lp.y = (int) (110 * dens);
        clampInset();

        // 默认「不挡操作」：整个悬浮窗不接收触摸，别的 App 照常点
        touchThrough = getSharedPreferences("xiaoyu", MODE_PRIVATE).getBoolean("through", false);
        onlyDesktop = getSharedPreferences("xiaoyu", MODE_PRIVATE).getBoolean("onlyDesktop", true);
        if (touchThrough) lp.flags |= WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;

        getSharedPreferences("xiaoyu", MODE_PRIVATE).edit().putBoolean("wantOverlay", true).apply();
        inst = this;
        // 先保持 VISIBLE + alpha 0 让网页正常布局/跑 rAF 报 ready；ready 后按 wantShow 决定显示或 GONE
        try { wm.addView(web, lp); } catch (Throwable t) { t.printStackTrace(); }
        startAccessGuard();

        // 长按打开完整界面
        web.setOnLongClickListener(v -> {
            bringApp();
            return true;
        });
    }

    /** 点穿：整个悬浮窗变成不接收触摸，屏幕上其他地方完全不受影响 */
    public void setTouchThrough(final boolean on) {
        if (android.os.Looper.myLooper() != android.os.Looper.getMainLooper()) {
            new android.os.Handler(android.os.Looper.getMainLooper()).post(new Runnable() {
                @Override public void run() { try { setTouchThrough(on); } catch (Throwable t) {} }
            });
            return;
        }
        touchThrough = on;
        if (lp == null) return;
        if (on) lp.flags |= WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
        else lp.flags &= ~WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE;
        // WebView 已销毁/没挂在窗口上时只改 lp，等下次 addView/updateViewLayout 生效，别对死窗口调 WindowManager
        if (wm == null || web == null) return;
        try {
            if (web.isAttachedToWindow()) wm.updateViewLayout(web, lp);
        } catch (Throwable t) {}
    }

    public boolean isTouchThrough() { return touchThrough; }

    /** 静态入口：App 内也能切换「点穿透」，并记住选择 */
    public static void storeTouchThrough(Context ctx, boolean on) {
        try { ctx.getSharedPreferences("xiaoyu", MODE_PRIVATE).edit().putBoolean("through", on).apply(); } catch (Throwable t) {}
    }

    public static void setThrough(final Context ctx, final boolean on) {
        storeTouchThrough(ctx, on);
        final PetService s = inst;
        if (s != null) s.setTouchThrough(on);
    }

    /** 桌宠大小变了：窗口跟着收紧，别留一大块透明区域 */
    public static void setPx(Context ctx, int px) {
        try { ctx.getSharedPreferences("xiaoyu", MODE_PRIVATE).edit().putInt("petPx", px).apply(); } catch (Throwable t) {}
        final PetService s = inst;
        if (s == null) return;
        final int v = px;
        if (android.os.Looper.myLooper() == android.os.Looper.getMainLooper()) { try { s.applySize(v); } catch (Throwable t) {} }
        else new android.os.Handler(android.os.Looper.getMainLooper()).post(new Runnable() {
            @Override public void run() { try { s.applySize(v); } catch (Throwable t) {} }
        });
    }

    /** 按当前屏幕方向算悬浮窗尺寸（px）：竖屏是窄竖窗，横屏交换宽高给网页旋转 90° 留位置 */
    private int[] overlayWindowSize(int basePetPx, boolean land) {
        float d = getResources().getDisplayMetrics().density;
        int px = Math.max(120, Math.round(basePetPx * OVERLAY_SCALE));
        int w = (int) (Math.max(150, Math.round(px * 1.18f)) * d);
        int h = (int) ((px + 60) * d);
        return land ? new int[]{h, w} : new int[]{w, h};
    }

    private void refreshScreenSize() {
        try {
            android.util.DisplayMetrics dm = new android.util.DisplayMetrics();
            if (wm != null) wm.getDefaultDisplay().getRealMetrics(dm);
            else dm = getResources().getDisplayMetrics();
            sw = dm.widthPixels;
            sh = dm.heightPixels;
        } catch (Throwable t) {
            android.util.DisplayMetrics dm = getResources().getDisplayMetrics();
            sw = dm.widthPixels; sh = dm.heightPixels;
        }
        refreshInsets();
    }

    private void refreshInsets() {
        inLeft = inTop = inRight = inBottom = 0;
        try {
            if (Build.VERSION.SDK_INT >= 30 && wm != null) {
                android.view.WindowMetrics wmtr = wm.getCurrentWindowMetrics();
                android.view.WindowInsets wi = wmtr.getWindowInsets();
                android.graphics.Insets ins = wi.getInsets(android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.displayCutout());
                inLeft = ins.left; inTop = ins.top; inRight = ins.right; inBottom = ins.bottom;
            } else if (Build.VERSION.SDK_INT >= 23) {
                int resId = getResources().getIdentifier("status_bar_height", "dimen", "android");
                if (resId > 0) inTop = getResources().getDimensionPixelSize(resId);
                int navId = getResources().getIdentifier("navigation_bar_height", "dimen", "android");
                if (navId > 0) inBottom = getResources().getDimensionPixelSize(navId);
            }
        } catch (Throwable t) { inLeft = inTop = inRight = inBottom = 0; }
    }

    /** 把悬浮窗坐标夹进系统安全区（BOTTOM|END 重力下 x/y 越大越往左/上，x=0 贴右、y=0 贴底） */
    private void clampInset() {
        if (lp == null) return;
        int minX = inRight;
        int maxX = Math.max(minX, sw - lp.width - inLeft);
        int minY = inBottom;
        int maxY = Math.max(minY, sh - lp.height - inTop);
        lp.x = Math.max(minX, Math.min(maxX, lp.x));
        lp.y = Math.max(minY, Math.min(maxY, lp.y));
    }

    private void clampPos() {
        clampInset();
    }

    public void applySize(int petPx) {
        if (lp == null || wm == null || web == null) return;
        boolean land = getResources().getConfiguration().orientation == android.content.res.Configuration.ORIENTATION_LANDSCAPE;
        int[] sz = overlayWindowSize(petPx, land);
        if (android.os.Looper.myLooper() != android.os.Looper.getMainLooper()) {
            new android.os.Handler(android.os.Looper.getMainLooper()).post(new Runnable() {
                @Override public void run() { try { applySize(petPx); } catch (Throwable t) {} }
            });
            return;
        }
        lp.width = sz[0];
        lp.height = sz[1];
        clampPos();
        try { if (web.isAttachedToWindow()) wm.updateViewLayout(web, lp); } catch (Throwable t) {}
        final int base = petPx;
        try {
            web.post(new Runnable() { @Override public void run() {
                try { web.evaluateJavascript("window.Pet&&window.Pet.applySize(" + base + ")", null); } catch (Throwable t) {}
            } });
        } catch (Throwable t) {}
    }

    public static boolean isThroughOn(Context ctx) {
        return ctx.getSharedPreferences("xiaoyu", MODE_PRIVATE).getBoolean("through", false);
    }

    public static PetService get() { return inst; }

    /** 横竖屏切换：窗口改成对应方向的大小并交换宽高，通知网页把桌宠一起转 90° */
    @Override public void onConfigurationChanged(android.content.res.Configuration cfg) {
        super.onConfigurationChanged(cfg);
        try {
            boolean land = cfg.orientation == android.content.res.Configuration.ORIENTATION_LANDSCAPE;
            if (lp != null && wm != null && web != null) {
                refreshScreenSize();
                int petPx = getSharedPreferences("xiaoyu", MODE_PRIVATE).getInt("petPx", 220);
                int[] sz = overlayWindowSize(petPx, land);
                lp.width = sz[0];
                lp.height = sz[1];
                clampPos();
                try { if (web.isAttachedToWindow()) wm.updateViewLayout(web, lp); } catch (Throwable t) {}
                final String o = land ? "landscape" : "portrait";
                web.postDelayed(new Runnable() { @Override public void run() {
                    try { web.evaluateJavascript("window.__nativeEvent&&__nativeEvent('orientation','" + o + "')", null); } catch (Throwable t) {}
                } }, 120);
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
                guard.postDelayed(this, 5000);
            }
        }, 1500);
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

    private boolean startForegroundNotif() {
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
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                // 悬浮窗不用麦克风：改用 specialUse 前台服务类型，避免 Android 14+ 按 microphone 类型校验 RECORD_AUDIO 时抛 SecurityException 直接带走进程
                startForeground(1001, b.build(), android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            } else {
                startForeground(1001, b.build());
            }
            return true;
        } catch (Throwable t) {
            return false;   // 通知权限/后台启动受限等：宁可不显示悬浮窗，也别让整个 App 崩掉清后台
        }
    }

    public void moveBy(int dx, int dy) {
        if (lp == null) return;
        float d = getResources().getDisplayMetrics().density;
        // 网页传过来的是 dp（CSS px），原生窗口坐标是物理 px；不乘 density 手指拖 1dp 窗口只动 1px（像拖不动）
        double fx = dx * (double) d + moveResX;
        double fy = dy * (double) d + moveResY;
        int ax = (int) Math.round(fx), ay = (int) Math.round(fy);
        moveResX = fx - ax; moveResY = fy - ay;
        // 窗口挂的是 BOTTOM|END：x/y 越大窗口越往左/往上，手指往右/往下拖要反过来减；贴边按系统安全区夹住不出屏
        lp.x = lp.x - ax;
        lp.y = lp.y - ay;
        clampInset();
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
        lp.width = w;
        lp.height = h;
        clampInset();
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

    /** 网页首帧已画好（app.js 双 rAF 后回调）：此时才允许从 alpha 0 淡入，杜绝白块 */
    public void onOverlayReady() {
        if (android.os.Looper.myLooper() != android.os.Looper.getMainLooper()) {
            new android.os.Handler(android.os.Looper.getMainLooper()).post(new Runnable() {
                @Override public void run() { onOverlayReady(); }
            });
            return;
        }
        pageReady = true;
        if (web == null) return;
        if (wantShow) showOverlayNow(); else { try { web.setVisibility(View.GONE); } catch (Throwable t) {} }
    }

    private void showOverlayNow() {
        if (web == null) return;
        try {
            if (web.getVisibility() != View.VISIBLE) web.setVisibility(View.VISIBLE);
            if (web.getAlpha() < 0.99f) {
                web.animate().cancel();
                web.animate().alpha(1f).setDuration(140).start();
            }
        } catch (Throwable t) {}
        try { web.evaluateJavascript("(window.Pet&&Pet.resumeAll&&Pet.resumeAll())", null); } catch (Throwable t) {}
    }

    public void setPetVisible(final boolean show) {
        if (android.os.Looper.myLooper() != android.os.Looper.getMainLooper()) {
            new android.os.Handler(android.os.Looper.getMainLooper()).post(new Runnable() {
                @Override public void run() { setPetVisible(show); }
            });
            return;
        }
        wantShow = show;
        if (web == null) return;
        // 还没画好先不显示（alpha 0），等 onOverlayReady 再按 wantShow 处理
        if (!pageReady) return;
        web.post(new Runnable() { @Override public void run() {
            try {
                if (show) {
                    showOverlayNow();
                } else {
                    // 收起时让网页里的动画也彻底停（GONE 只是不画，rAF/定时器还在跑）
                    web.evaluateJavascript("(window.Pet&&Pet.pauseAll&&Pet.pauseAll())", null);
                    try { web.animate().cancel(); web.setAlpha(1f); } catch (Throwable t) {}
                    if (web.getVisibility() != View.GONE) web.setVisibility(View.GONE);
                }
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
        final WebView old = web;
        web = null;
        try { if (old != null) { wm.removeView(old); old.stopLoading(); } } catch (Throwable t) { }
        if (old != null) new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> {
            try { old.destroy(); } catch (Throwable t) {}
        }, 120);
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
        if (inst == this) inst = null;
        try { unregisterReceiver(screenRx); } catch (Throwable t) {}
        try { if (guard != null) guard.removeCallbacksAndMessages(null); } catch (Throwable t) {}
        final WebView old = web;
        web = null;
        // 先摘窗再异步 destroy，别在开关切换的主线程回调里同步销毁 WebView（会卡成白屏/ANR）
        try { if (old != null) { wm.removeView(old); old.stopLoading(); old.setVisibility(View.GONE); } } catch (Throwable t) {}
        if (old != null) {
            try {
                new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> {
                    try { old.destroy(); } catch (Throwable t) {}
                }, 120);
            } catch (Throwable t) {}
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
