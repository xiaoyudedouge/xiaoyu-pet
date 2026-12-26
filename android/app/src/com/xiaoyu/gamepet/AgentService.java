package com.xiaoyu.gamepet;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.AccessibilityServiceInfo;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;

/**
 * Agent 的「手」：拿到无障碍权限后，才能替用户点别的 App 里的按钮 / 返回 / 回桌面。
 * 不做录屏、不抓文字内容上传，只在被调用时读一次当前界面节点树。
 */
public class AgentService extends AccessibilityService {
    private static volatile AgentService inst;

    public static boolean isOn() { return inst != null; }
    public static AgentService get() { return inst; }

    @Override protected void onServiceConnected() {
        super.onServiceConnected();
        inst = this;
        slimDown();
    }

    /**
     * 只保留「窗口切换」一种事件，而且不带任何重查询 flag。
     * 原因（实测整机卡）：无障碍服务一开，系统会替它维护所有窗口的节点树；
     * 一旦收 typeWindowContentChanged，WebView 里粒子/气泡每帧变化都会来一条事件，
     * 系统无障碍线程被占满，整机跟着掉帧。按需点按只需要「当前窗口根节点」，不需要事件流。
     */
    private void slimDown() {
        try {
            AccessibilityServiceInfo si = getServiceInfo();
            if (si == null) return;
            // 只订「窗口切换」这一种，而且回调里只比较包名，不读节点树。
            // 用它来知道现在前台是哪个 App：别的 App 在前台就把悬浮窗收起。
            si.eventTypes = AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED;
            si.feedbackType = AccessibilityServiceInfo.FEEDBACK_GENERIC;
            si.flags = AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS;
            si.notificationTimeout = 600;
            setServiceInfo(si);
        } catch (Throwable t) { }
    }

    @Override public void onDestroy() { inst = null; super.onDestroy(); }
    @Override public boolean onUnbind(android.content.Intent intent) { inst = null; return super.onUnbind(intent); }
    @Override public void onInterrupt() { }
    private String lastPkg;

    @Override public void onAccessibilityEvent(AccessibilityEvent event) {
        if (event == null || event.getEventType() != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return;
        CharSequence cs = event.getPackageName();
        if (cs == null) return;
        String pkg = cs.toString();
        if (pkg.equals(lastPkg)) return;
        lastPkg = pkg;
        try { PetService.onForegroundPkg(this, pkg); } catch (Throwable t) { }
    }

    /** 按文字找节点并点击：先精确匹配，再包含匹配，最后找可点的父节点 */
    public String tapByText(String text) {
        if (text == null || text.trim().isEmpty()) return "fail: 没给文字";
        String key = text.trim();
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) return "fail: 当前界面读不到，稍等一下再试";

        List<AccessibilityNodeInfo> all = new ArrayList<>();
        collect(root, all, 0);

        AccessibilityNodeInfo hit = null;
        for (AccessibilityNodeInfo n : all) if (key.equals(txt(n))) { hit = n; break; }
        if (hit == null) for (AccessibilityNodeInfo n : all) {
            String t = txt(n);
            if (t != null && t.contains(key)) { hit = n; break; }
        }
        if (hit == null) return "fail: 屏幕上没找到「" + key + "」";

        AccessibilityNodeInfo clickable = hit;
        for (int i = 0; i < 5 && clickable != null; i++) {
            if (clickable.isClickable()) break;
            clickable = clickable.getParent();
        }
        if (clickable == null) clickable = hit;
        boolean ok = clickable.performAction(AccessibilityNodeInfo.ACTION_CLICK);
        return ok ? ("已点击「" + key + "」") : ("fail: 找到「" + key + "」但点不动");
    }

    private static String txt(AccessibilityNodeInfo n) {
        CharSequence t = n.getText();
        if (t == null) t = n.getContentDescription();
        return t == null ? null : t.toString();
    }

    private static void collect(AccessibilityNodeInfo n, List<AccessibilityNodeInfo> out, int depth) {
        if (n == null || depth > 40 || out.size() > 1200) return;
        out.add(n);
        for (int i = 0; i < n.getChildCount(); i++) collect(n.getChild(i), out, depth + 1);
    }

    public boolean back() { return performGlobalAction(GLOBAL_ACTION_BACK); }
    public boolean home() { return performGlobalAction(GLOBAL_ACTION_HOME); }
    public boolean recents() { return performGlobalAction(GLOBAL_ACTION_RECENTS); }
}
