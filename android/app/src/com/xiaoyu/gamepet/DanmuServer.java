package com.xiaoyu.gamepet;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;

/** 本机弹幕桥接端口：POST /danmu {"text":"..","user":".."} 或 GET /danmu?text=.. */
public class DanmuServer {
    interface Sink { void onDanmu(String text, String user); }

    private final int port;
    private final Sink sink;
    private ServerSocket server;
    private Thread thread;
    private volatile boolean running = false;

    public DanmuServer(int port, Sink sink) { this.port = port; this.sink = sink; }

    public void start() {
        running = true;
        thread = new Thread(() -> {
            try {
                server = new ServerSocket(port);
                while (running) {
                    Socket s = server.accept();
                    handle(s);
                }
            } catch (Throwable t) {
                // 端口占用等，静默失败
            }
        });
        thread.setDaemon(true);
        thread.start();
    }

    private void handle(Socket s) {
        try {
            s.setSoTimeout(4000);
            BufferedReader br = new BufferedReader(new InputStreamReader(s.getInputStream(), StandardCharsets.UTF_8));
            String line = br.readLine();
            if (line == null) { s.close(); return; }
            String[] parts = line.split(" ");
            String method = parts.length > 0 ? parts[0] : "GET";
            String path = parts.length > 1 ? parts[1] : "/";
            int len = 0;
            String l;
            while ((l = br.readLine()) != null && !l.isEmpty()) {
                if (l.toLowerCase().startsWith("content-length:")) {
                    try { len = Integer.parseInt(l.substring(15).trim()); } catch (Throwable t) {}
                }
            }
            String text = "", user = "观众";
            if ("POST".equalsIgnoreCase(method)) {
                char[] buf = new char[Math.max(len, 1)];
                int read = br.read(buf, 0, len);
                String body = read > 0 ? new String(buf, 0, read) : "";
                text = jsonStr(body, "text");
                if (text.isEmpty()) text = jsonStr(body, "content");
                String u = jsonStr(body, "user");
                if (!u.isEmpty()) user = u;
                if (text.isEmpty()) text = body.trim();
            } else {
                int q = path.indexOf('?');
                if (q > 0) {
                    for (String kv : path.substring(q + 1).split("&")) {
                        String[] p = kv.split("=", 2);
                        if (p.length == 2) {
                            String k = p[0], v = URLDecoder.decode(p[1], "UTF-8");
                            if (k.equals("text")) text = v;
                            else if (k.equals("user")) user = v;
                        }
                    }
                }
            }
            if (!text.isEmpty()) sink.onDanmu(text, user);
            String resp = "{\"ok\":true}";
            OutputStream os = s.getOutputStream();
            os.write(("HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nAccess-Control-Allow-Origin: *\r\nContent-Length: "
                    + resp.getBytes(StandardCharsets.UTF_8).length + "\r\n\r\n" + resp).getBytes(StandardCharsets.UTF_8));
            os.flush();
            s.close();
        } catch (Throwable t) {
            try { s.close(); } catch (Throwable t2) {}
        }
    }

    private String jsonStr(String body, String key) {
        try {
            int i = body.indexOf("\"" + key + "\"");
            if (i < 0) return "";
            int c = body.indexOf(':', i);
            int q1 = body.indexOf('"', c + 1);
            int q2 = body.indexOf('"', q1 + 1);
            if (q1 < 0 || q2 < 0) return "";
            return body.substring(q1 + 1, q2);
        } catch (Throwable t) { return ""; }
    }

    public void stop() {
        running = false;
        try { if (server != null) server.close(); } catch (Throwable t) {}
        server = null;
    }
}
