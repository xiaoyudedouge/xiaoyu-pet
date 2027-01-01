package com.xiaoyu.gamepet;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.security.MessageDigest;

/**
 * 防篡改自检：
 *  1) APK 签名证书 SHA-256 写死在 native 里，启动时自检；
 *  2) 关键前端资源（index.html、js/gongyi.js）的 SHA-256 与构建时写入的 ResHash 常量比对。
 * 只做门检（非官方包不拉远端公益清单），不做「发现 root 就封死」那类检测——那是挡自己人。
 */
public final class SigCheck {
    private static final String PINNED_CERT = "4a40d7c5e7d084582b74fad3bdfac1e858326820b9a3a3e97850e7690689af73";
    public static volatile boolean official = true;

    private SigCheck() {}

    public static boolean check(Context ctx) {
        boolean sigOk = checkSignature(ctx);
        boolean resOk = checkAssets(ctx);
        official = sigOk && resOk;
        return official;
    }

    private static boolean checkSignature(Context ctx) {
        try {
            PackageManager pm = ctx.getPackageManager();
            byte[] cert;
            if (Build.VERSION.SDK_INT >= 28) {
                PackageInfo pi = pm.getPackageInfo(ctx.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
                if (pi.signingInfo == null) return false;
                Signature[] sigs = pi.signingInfo.getApkContentsSigners();
                if (sigs == null || sigs.length == 0) return false;
                cert = sigs[0].toByteArray();
            } else {
                PackageInfo pi = pm.getPackageInfo(ctx.getPackageName(), PackageManager.GET_SIGNATURES);
                if (pi.signatures == null || pi.signatures.length == 0) return false;
                cert = pi.signatures[0].toByteArray();
            }
            return PINNED_CERT.equals(hex(MessageDigest.getInstance("SHA-256").digest(cert)));
        } catch (Throwable t) {
            return false;
        }
    }

    private static boolean checkAssets(Context ctx) {
        try {
            String idx = hashAsset(ctx, "www/index.html");
            String gy = hashAsset(ctx, "www/js/gongyi.js");
            return ResHash.INDEX.equalsIgnoreCase(idx) && ResHash.GONGYI.equalsIgnoreCase(gy);
        } catch (Throwable t) {
            return false;
        }
    }

    private static String hashAsset(Context ctx, String path) throws Exception {
        InputStream in = ctx.getAssets().open(path);
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        try {
            while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
        } finally {
            try { in.close(); } catch (Throwable ignored) {}
        }
        return hex(MessageDigest.getInstance("SHA-256").digest(bos.toByteArray()));
    }

    private static String hex(byte[] d) {
        StringBuilder sb = new StringBuilder(d.length * 2);
        for (byte b : d) sb.append(String.format("%02x", b));
        return sb.toString();
    }
}
