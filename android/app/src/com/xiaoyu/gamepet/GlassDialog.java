package com.xiaoyu.gamepet;

import android.app.Activity;
import android.app.Dialog;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * 液体玻璃弹窗：半透明白玻璃 + 边缘高光 + 顶部反光 + 圆角。
 *
 * 重要：这里**不用**系统背景模糊（FLAG_BLUR_BEHIND / setBackgroundBlurRadius）。
 * 那是全屏实时高斯模糊，每帧都要整屏重算，中低端机直接掉到个位数帧率，
 * 而且模糊层会挂在整个合成链路上，卡的是整台手机，不只是本 App。
 * 玻璃感靠「高透明度白 + 冷蓝渐变 + 1dp 白描边 + 顶部反光」静态画出来，零每秒成本。
 */
public class GlassDialog {

    public static void show(Activity act, String title, String msg,
                            String posLabel, Runnable onPos,
                            String negLabel, Runnable onNeg) {
        if (act == null || act.isFinishing()) return;

        Dialog d = new Dialog(act, R.style.GlassDialogTheme);
        Window w = d.getWindow();
        int blur = 0;   // 恒为 0：不再走系统模糊分支
        if (w != null) {
            w.setBackgroundDrawableResource(android.R.color.transparent);
            w.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.dimAmount = 0.30f;
            lp.width = WindowManager.LayoutParams.MATCH_PARENT;
            w.setAttributes(lp);
            // 曾经的系统级背景模糊就删在这里：它让整机卡死，属于性能红线
            w.clearFlags(WindowManager.LayoutParams.FLAG_BLUR_BEHIND);
        }

        LinearLayout wrap = new LinearLayout(act);
        wrap.setOrientation(LinearLayout.VERTICAL);
        wrap.setGravity(Gravity.CENTER);
        int pad = dp(act, 26);
        wrap.setPadding(pad, pad, pad, pad);

        // 外层卡片：白 78% → 冷蓝 62%，边缘 1dp 白，圆角 28
        LinearLayout card = new LinearLayout(act);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(act, 22), dp(act, 20), dp(act, 22), dp(act, 16));

        GradientDrawable bg = new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                new int[]{withAlpha("#FFFFFF", blur > 0 ? 0.30f : 0.90f),
                          withAlpha("#DCE9FF", blur > 0 ? 0.22f : 0.82f)});
        bg.setCornerRadius(dp(act, 28));
        bg.setStroke(dp(act, 1), withAlpha("#FFFFFF", blur > 0 ? 0.55f : 0.95f));
        card.setBackground(bg);
        card.setElevation(dp(act, 2));
        if (Build.VERSION.SDK_INT >= 21) card.setTranslationZ(dp(act, 2));

        // 顶部一道反光（模拟玻璃厚边），用一条极淡的白色渐变
        TextView glare = new TextView(act);
        GradientDrawable gl = new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,
                new int[]{withAlpha("#FFFFFF", blur > 0 ? 0.42f : 0.55f), withAlpha("#FFFFFF", 0f)});
        gl.setCornerRadius(dp(act, 14));
        glare.setBackground(gl);
        LinearLayout.LayoutParams glp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(act, 2));
        glp.bottomMargin = dp(act, 14);
        card.addView(glare, glp);

        TextView t = new TextView(act);
        t.setText(title);
        t.setTextSize(17.5f);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setTextColor(Color.parseColor("#0F1D33"));
        t.setShadowLayer(1f, 0f, 1f, withAlpha("#FFFFFF", 0.6f));
        card.addView(t);

        TextView m = new TextView(act);
        m.setText(msg);
        m.setTextSize(13.5f);
        m.setTextColor(Color.parseColor("#3C4E6E"));
        m.setLineSpacing(dp(act, 5), 1f);
        LinearLayout.LayoutParams mlp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        mlp.topMargin = dp(act, 10);
        card.addView(m, mlp);

        LinearLayout row = new LinearLayout(act);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.END);
        LinearLayout.LayoutParams rlp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        rlp.topMargin = dp(act, 18);
        card.addView(row, rlp);

        if (negLabel != null) {
            Button neg = pill(act, negLabel, false);
            neg.setOnClickListener(v -> { d.dismiss(); if (onNeg != null) onNeg.run(); });
            row.addView(neg);
        }
        if (posLabel != null) {
            Button pos = pill(act, posLabel, true);
            pos.setOnClickListener(v -> { d.dismiss(); if (onPos != null) onPos.run(); });
            LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            plp.leftMargin = dp(act, 8);
            row.addView(pos, plp);
        }

        wrap.addView(card, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        d.setContentView(wrap, new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        d.setCanceledOnTouchOutside(true);
        try { d.show(); } catch (Throwable e) { return; }
        Window w2 = d.getWindow();
        if (w2 != null) {
            w2.setLayout(dp(act, 320), ViewGroup.LayoutParams.WRAP_CONTENT);
            w2.setGravity(Gravity.CENTER);
        }
    }

    private static Button pill(Activity act, String text, boolean primary) {
        Button b = new Button(act);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextSize(14f);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setTextColor(primary ? Color.WHITE : Color.parseColor("#2A5BD7"));
        b.setPadding(dp(act, 18), 0, dp(act, 18), 0);
        b.setMinHeight(dp(act, 42));
        b.setMinimumHeight(dp(act, 42));
        b.setStateListAnimator(null);
        GradientDrawable g = primary
                ? new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT,
                    new int[]{Color.parseColor("#3F7BF0"), Color.parseColor("#63B4FF")})
                : new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT,
                    new int[]{withAlpha("#FFFFFF", 0.86f), withAlpha("#EAF1FF", 0.86f)});
        g.setCornerRadius(dp(act, 21));
        g.setStroke(dp(act, 1), withAlpha(primary ? "#FFFFFF" : "#AFC8F5", 0.9f));
        b.setBackground(g);
        return b;
    }

    private static int withAlpha(String hex, float a) {
        int c = Color.parseColor(hex);
        return Color.argb(Math.round(a * 255), Color.red(c), Color.green(c), Color.blue(c));
    }

    private static int dp(Activity a, int v) {
        return Math.round(v * a.getResources().getDisplayMetrics().density);
    }
}
