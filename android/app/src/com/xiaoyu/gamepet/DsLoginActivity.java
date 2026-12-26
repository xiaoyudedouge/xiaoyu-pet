package com.xiaoyu.gamepet;

import android.app.Activity;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

/**
 * DeepSeek 账号登录窗口。
 *
 * 用系统 WebView 打开 platform.deepseek.com，用户在这里正常用手机号 / 邮箱 / 验证码登录（跟在自己浏览器里一样），
 * 登录后页面上的 API Key 会被定时扫出来，存进 App 私有配置再关窗，回头自动验证。
 * 扫不到（页面把 Key 打了码）就让用户点页面上的「复制」，回 App 点「粘贴」。
 *
 * 登录态用 WebView 自己的 Cookie / localStorage 持久化，下次打开还是登录状态。
 */
public class DsLoginActivity extends Activity {

    public static final String PREF = "xiaoyu_login";
    public static final String KEY_PENDING = "dsKeyPending";

    private static final String HOME = "https://platform.deepseek.com/api_keys";

    private WebView web;
    private TextView tip;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private boolean got = false;
    private int ticks = 0;

    private final Runnable scan = new Runnable() {
        @Override public void run() {
            if (got || web == null) return;
            ticks++;
            try {
                web.evaluateJavascript(
                    "(function(){try{var t=document.body?document.body.innerText:'';" +
                    "var m=t.match(/sk-[A-Za-z0-9_\\-]{20,}/);return m?m[0]:'';}catch(e){return '';}})()",
                    value -> {
                        if (value == null) return;
                        String v = value.replace("\"", "").replace("\\u003d", "=").trim();
                        if (v.startsWith("sk-") && v.length() > 20) {
                            finishWith(v);
                        } else if (ticks == 24 && !got) {
                            tip.setText("登录后停在 API keys 页面就行；看到 sk- 开头的一串会自动带回去。没抓到就点页面上的「复制」，回 App 点「粘贴」。");
                        }
                    });
            } catch (Throwable ignored) { }
            ui.postDelayed(this, 1500);
        }
    };

    private void finishWith(String key) {
        if (got) return;
        got = true;
        try {
            SharedPreferences sp = getSharedPreferences(PREF, MODE_PRIVATE);
            sp.edit().putString(KEY_PENDING, key).putBoolean("loggedOnce", true).apply();
        } catch (Throwable ignored) { }
        try { Toast.makeText(this, "拿到 Key 了，正在验证", Toast.LENGTH_SHORT).show(); } catch (Throwable ignored) { }
        ui.postDelayed(this::finish, 350);
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().setBackgroundDrawableResource(android.R.color.black);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(0xFF0D1830);

        // 顶部提示条
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(14), dp(10), dp(10), dp(10));
        bar.setBackgroundColor(0xFF16305E);

        tip = new TextView(this);
        tip.setText("用你的 DeepSeek 账号登录，登录后自动把 API Key 带回去");
        tip.setTextColor(0xFFEAF1FF);
        tip.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f);
        tip.setTypeface(Typeface.DEFAULT);
        tip.setLineSpacing(dp(2), 1f);
        LinearLayout.LayoutParams tp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        bar.addView(tip, tp);

        Button close = new Button(this);
        close.setText("关闭");
        close.setAllCaps(false);
        close.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f);
        close.setTextColor(0xFF0D1830);
        close.setPadding(dp(12), dp(4), dp(12), dp(4));
        GradientDrawable gd = new GradientDrawable();
        gd.setCornerRadius(dp(16));
        gd.setColor(0xFF8FB8FF);
        close.setBackground(gd);
        close.setOnClickListener(v -> finish());
        bar.addView(close);
        root.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        web = new WebView(this);
        web.setBackgroundColor(0xFF0D1830);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setTextZoom(100);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setSupportZoom(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setUserAgentString(s.getUserAgentString() + " XiaoyuPet/2.2");   // 不伪装成桌面，免得触发风控
        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(web, true);
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView v, String url) {
                ticks = 0;
                ui.removeCallbacks(scan);
                ui.postDelayed(scan, 900);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView v, int p) {
                if (p > 90 && !got) { ui.removeCallbacks(scan); ui.postDelayed(scan, 400); }
            }
        });
        web.loadUrl(HOME);
        root.addView(web, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        setContentView(root);
    }

    private int dp(int v) {
        return (int) (v * getResources().getDisplayMetrics().density + 0.5f);
    }

    @Override protected void onResume() {
        super.onResume();
        try { if (web != null) { web.onResume(); CookieManager.getInstance().flush(); } } catch (Throwable ignored) { }
        if (!got) { ui.removeCallbacks(scan); ui.postDelayed(scan, 600); }
    }

    @Override protected void onPause() {
        super.onPause();
        ui.removeCallbacks(scan);
        try { if (web != null) web.onPause(); } catch (Throwable ignored) { }
        try { CookieManager.getInstance().flush(); } catch (Throwable ignored) { }
    }

    @Override protected void onDestroy() {
        ui.removeCallbacks(scan);
        try { if (web != null) { web.stopLoading(); web.destroy(); web = null; } } catch (Throwable ignored) { }
        super.onDestroy();
    }

    /** 让主界面能直接把用户丢过来 */
    public static void open(Activity from) {
        try { from.startActivity(new android.content.Intent(from, DsLoginActivity.class)); } catch (Throwable ignored) { }
    }
}
