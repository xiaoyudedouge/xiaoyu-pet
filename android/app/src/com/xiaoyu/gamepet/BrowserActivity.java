package com.xiaoyu.gamepet;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

/**
 * 内置浏览器：谷歌搜索为主，打不开可一键换必应 / 百度。
 * 玻璃风工具栏（半透明 + 圆角），下面是原生 WebView（不是 iframe，谷歌允许）。
 */
public class BrowserActivity extends Activity {
    private WebView web;
    private EditText bar;
    private ProgressBar prog;
    private LinearLayout fallback;
    private TextView fbText;
    private String engine = "google";
    private String lastQuery = "";
    private String lastUrl = "https://www.google.com/";

    private static final String[][] ENG = {
        // key, 名称, 首页, 搜索前缀
        {"google", "谷歌", "https://www.google.com/", "https://www.google.com/search?q="},
        {"bing", "必应", "https://cn.bing.com/", "https://cn.bing.com/search?q="},
        {"baidu", "百度", "https://www.baidu.com/", "https://www.baidu.com/s?wd="}
    };

    private String[] eng(String key) {
        for (String[] e : ENG) if (e[0].equals(key)) return e;
        return ENG[0];
    }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        lastUrl = getIntent().getStringExtra("url");
        if (lastUrl == null || lastUrl.isEmpty()) lastUrl = eng(engine)[2];

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#0d1b3a"));

        // ---- 工具栏 ----
        LinearLayout tb = new LinearLayout(this);
        tb.setOrientation(LinearLayout.HORIZONTAL);
        tb.setGravity(Gravity.CENTER_VERTICAL);
        tb.setPadding(dp(8), dp(8), dp(8), dp(8));
        GradientDrawable tbg = new GradientDrawable(
            GradientDrawable.Orientation.LEFT_RIGHT,
            new int[]{Color.parseColor("#2b4c8c"), Color.parseColor("#3f7bd6")});
        tb.setBackground(tbg);

        tb.addView(navBtn("‹", v -> { if (web.canGoBack()) web.goBack(); }));
        tb.addView(navBtn("›", v -> { if (web.canGoForward()) web.goForward(); }));
        tb.addView(navBtn("⟳", v -> web.reload()));

        bar = new EditText(this);
        bar.setSingleLine(true);
        bar.setTextSize(13f);
        bar.setTextColor(Color.parseColor("#16233d"));
        bar.setHint("谷歌搜索，或输入网址");
        bar.setHintTextColor(Color.parseColor("#8fa0bd"));
        bar.setInputType(InputType.TYPE_TEXT_VARIATION_URI);
        bar.setBackground(round(Color.parseColor("#E8FFFFFF"), dp(18)));
        bar.setPadding(dp(12), dp(6), dp(12), dp(6));
        LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(0, dp(36), 1f);
        blp.setMargins(dp(6), 0, dp(6), 0);
        tb.addView(bar, blp);
        bar.setOnEditorActionListener((v, a, e) -> { go(); return true; });

        Button engineBtn = navBtn("引擎", v -> switchEngine());
        engineBtn.setTextSize(11f);
        tb.addView(engineBtn);
        Button goBtn = navBtn("搜索", v -> go());
        goBtn.setTextSize(11.5f);
        tb.addView(goBtn);
        tb.addView(navBtn("✕", v -> finish()));

        HorizontalScrollView none = null; // placeholder unused
        root.addView(tb, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        // ---- 进度条 ----
        prog = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        prog.setMax(100);
        prog.setProgress(0);
        root.addView(prog, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(2)));

        // ---- 网页 ----
        FrameLayout stage = new FrameLayout(this);
        web = new WebView(this);
        web.setImportantForAccessibility(android.view.View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        s.setUserAgentString(s.getUserAgentString().replace("; wv", ""));
        if (android.os.Build.VERSION.SDK_INT >= 29) {
            try { s.setForceDark(WebSettings.FORCE_DARK_OFF); } catch (Throwable t) {}
        }
        web.setBackgroundColor(Color.WHITE);
        stage.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        fallback = new LinearLayout(this);
        fallback.setOrientation(LinearLayout.VERTICAL);
        fallback.setGravity(Gravity.CENTER);
        fallback.setPadding(dp(24), dp(24), dp(24), dp(24));
        fallback.setBackgroundColor(Color.parseColor("#12244d"));
        fallback.setVisibility(View.GONE);
        TextView fbTitle = new TextView(this);
        fbTitle.setText(L10n.t("这个页面打不开", "這個頁面開不到", "這個頁面打不開", "このページを開けません", "This page won't open"));
        fbTitle.setTextColor(Color.WHITE);
        fbTitle.setTextSize(17f);
        fbTitle.setTypeface(Typeface.DEFAULT_BOLD);
        fallback.addView(fbTitle);
        fbText = new TextView(this);
        fbText.setText(L10n.t("谷歌在中国大陆经常连不上。可以换必应 / 百度试试。", "Google 在中國大陸經常連不上。可以換 Bing / Baidu 試試。", "Google 在中國大陸經常連不上。可以換 Bing / Baidu 試試。", "中国大陸では Google がつながらないことがよくあります。Bing / Baidu をお試しください。", "Google often fails in mainland China. Try Bing / Baidu instead."));
        fbText.setTextColor(Color.parseColor("#A9C2EA"));
        fbText.setTextSize(13f);
        fbText.setGravity(Gravity.CENTER);
        fbText.setPadding(0, dp(10), 0, dp(16));
        fallback.addView(fbText);
        LinearLayout fbtns = new LinearLayout(this);
        fbtns.setOrientation(LinearLayout.HORIZONTAL);
        fbtns.addView(btn("用必应搜", v -> { engine = "bing"; hideFallback(); go(); }));
        fbtns.addView(btn("用百度搜", v -> { engine = "baidu"; hideFallback(); go(); }));
        fbtns.addView(btn("重试谷歌", v -> { engine = "google"; hideFallback(); load(lastUrl); }));
        fallback.addView(fbtns);
        stage.addView(fallback, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        root.addView(stage, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        setContentView(root);

        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView v, int p) { prog.setProgress(p); }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                String u = r.getUrl().toString();
                if (u.startsWith("http")) { v.loadUrl(u); return true; }
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(u))); } catch (Exception e) {}
                return true;
            }
            @Override public void onPageFinished(WebView v, String url) { bar.setText(url); }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) showFallback(e.getErrorCode() + " " + (e.getDescription() == null ? "" : e.getDescription()));
            }
        });

        if (lastUrl.contains("/search?q=") || lastUrl.contains("/s?wd=")) {
            int i = lastUrl.indexOf("q=") >= 0 ? lastUrl.indexOf("q=") : lastUrl.indexOf("wd=");
            try { lastQuery = Uri.decode(lastUrl.substring(i + (lastUrl.charAt(i) == 'q' ? 2 : 3))); } catch (Exception ex) {}
            for (String[] e : ENG) if (lastUrl.startsWith(e[2].substring(0, 8))) engine = e[0];
        }
        load(lastUrl);
    }

    private void load(String url) {
        lastUrl = url;
        bar.setText(url);
        web.loadUrl(url);
    }

    private void go() {
        String t = bar.getText().toString().trim();
        if (t.isEmpty()) return;
        String[] e = eng(engine);
        if (t.startsWith("http://") || t.startsWith("https://")) { load(t); return; }
        if (t.matches("^[\\w-]+(\\.[\\w-]+)+(/.*)?$")) { load("https://" + t); return; }
        lastQuery = t;
        load(e[3] + Uri.encode(t));
    }

    private void switchEngine() {
        String[] order = {"google", "bing", "baidu"};
        int i = 0;
        for (int k = 0; k < order.length; k++) if (order[k].equals(engine)) i = k;
        engine = order[(i + 1) % order.length];
        Toast.makeText(this, L10n.t("搜索引擎：", "搜尋引擎：", "搜尋引擎：", "検索エンジン：", "Search engine: ") + eng(engine)[1], Toast.LENGTH_SHORT).show();
        if (!lastQuery.isEmpty()) go();
        else load(eng(engine)[2]);
    }

    private void showFallback(String detail) {
        fbText.setText(L10n.t("错误：", "錯誤：", "錯誤：", "エラー：", "Error: ") + detail + "\n" + L10n.t("谷歌在中国大陆经常连不上，换必应 / 百度试试。", "Google 在中國大陸經常連不上，換 Bing / Baidu 試試。", "Google 在中國大陸經常連不上，換 Bing / Baidu 試試。", "中国大陸では Google がつながらないことがよくあります。Bing / Baidu をお試しください。", "Google often fails in mainland China — try Bing / Baidu."));
        fallback.setVisibility(View.VISIBLE);
    }
    private void hideFallback() { fallback.setVisibility(View.GONE); }

    private Button navBtn(String text, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(text);
        b.setTextSize(14f);
        b.setTextColor(Color.WHITE);
        b.setAllCaps(false);
        b.setPadding(dp(6), 0, dp(6), 0);
        b.setMinWidth(dp(34));
        b.setMinimumWidth(dp(34));
        b.setBackground(round(Color.parseColor("#40FFFFFF"), dp(9)));
        b.setOnClickListener(l);
        return b;
    }

    private Button btn(String text, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(text);
        b.setTextSize(13f);
        b.setTextColor(Color.WHITE);
        b.setAllCaps(false);
        b.setBackground(round(Color.parseColor("#3A5FA8"), dp(12)));
        b.setPadding(dp(14), dp(6), dp(14), dp(6));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.setMargins(dp(5), 0, dp(5), 0);
        b.setLayoutParams(lp);
        b.setOnClickListener(l);
        return b;
    }

    private GradientDrawable round(int color, int radius) {
        GradientDrawable d = new GradientDrawable();
        d.setColor(color);
        d.setCornerRadius(radius);
        return d;
    }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    @Override protected void onPause() {
        super.onPause();
        try { if (web != null) web.onPause(); } catch (Throwable t) { }
    }

    @Override protected void onResume() {
        super.onResume();
        try { if (web != null) { web.onResume(); web.postInvalidateOnAnimation(); } } catch (Throwable t) { }
    }

    @Override protected void onDestroy() {
        try { if (web != null) { web.stopLoading(); web.destroy(); } } catch (Throwable t) { }
        super.onDestroy();
    }

    @Override public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }
}
