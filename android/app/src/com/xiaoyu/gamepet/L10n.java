package com.xiaoyu.gamepet;

import java.util.Locale;

/**
 * 原生层文案（Toast / 通知 / 浏览器失败页）：跟随系统语言，
 * 界面里切了语言会通过 Bridge.setLang 覆盖，保证原生弹的东西也是同一种语言。
 */
public final class L10n {

    private static String ui = null;

    private L10n() {}

    public static void setLang(String code) {
        ui = (code == null || code.isEmpty()) ? null : code;
    }

    public static String code() {
        if (ui != null) return ui;
        String l = Locale.getDefault().toString().toLowerCase();
        if (l.startsWith("zh_hk") || l.startsWith("zh_mo")) return "hk";
        if (l.contains("hant") || l.startsWith("zh_tw") || l.startsWith("zh_rcn")) return "tw";
        if (l.startsWith("ja")) return "ja";
        if (l.startsWith("en")) return "en";
        return "zh";
    }

    /** 同一句话的五种写法：简体 / 繁（港）/ 繁（台）/ 日 / 英 */
    public static String t(String zh, String hk, String tw, String ja, String en) {
        switch (code()) {
            case "hk": return hk;
            case "tw": return tw;
            case "ja": return ja;
            case "en": return en;
            default: return zh;
        }
    }

    /** 朗读用语言：日文界面就用日语音色，英文界面用英语音色 */
    public static Locale loc() {
        switch (code()) {
            case "hk":
            case "tw": return Locale.TRADITIONAL_CHINESE;
            case "ja": return Locale.JAPAN;
            case "en": return Locale.US;
            default: return Locale.CHINA;
        }
    }
}
