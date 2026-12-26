package com.xiaoyu.gamepet;

import android.content.Context;
import android.view.accessibility.AccessibilityManager;
import android.accessibilityservice.AccessibilityServiceInfo;

import java.util.List;

/** 判断无障碍服务是不是还活着（被系统或安全软件关掉后要能发现） */
public class AccessUtil {
    public static boolean has(Context ctx) {
        if (AgentService.isOn()) return true;
        try {
            AccessibilityManager am = (AccessibilityManager) ctx.getSystemService(Context.ACCESSIBILITY_SERVICE);
            if (am == null) return false;
            List<AccessibilityServiceInfo> list =
                    am.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK);
            for (AccessibilityServiceInfo i : list) {
                if (i.getResolveInfo() != null && i.getResolveInfo().serviceInfo != null
                        && ctx.getPackageName().equals(i.getResolveInfo().serviceInfo.packageName)) return true;
            }
        } catch (Throwable t) { }
        return false;
    }
}
