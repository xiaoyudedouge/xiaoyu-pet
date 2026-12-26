package com.xiaoyu.gamepet;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;

public class ServicePerm {
    public static boolean hasMic(Context ctx) {
        try {
            if (Build.VERSION.SDK_INT >= 23) {
                return ctx.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
            }
            return true;
        } catch (Throwable t) { return true; }
    }
}
