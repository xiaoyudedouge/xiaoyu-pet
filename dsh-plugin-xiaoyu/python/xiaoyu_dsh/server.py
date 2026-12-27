#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
小鱼 DSH 插件 —— 只用 Python 标准库、零第三方依赖的小服务。

它做一件事：把「小鱼陪你打游戏」桌宠和你本机的 DSH / DSHA / DeepSeek / Ollama
接起来，并在固定端口上给桌宠一个**能被自动发现**的入口，省掉「填地址、填 Key、
猜端口」这些步骤。同时保持 OpenAI 兼容，别的客户端也能把它当普通模型用。

    python -m xiaoyu_dsh                 # 默认 127.0.0.1:8000
    python -m xiaoyu_dsh --port 8123
    python -m xiaoyu_dsh --print-config  # 看它到底读的是哪份配置

接口：
    GET  /                    浏览器里能看的运行状态页
    GET  /healthz             活着没（探活用）
    GET  /pet/info            桌宠自动发现用：名字 / 版本 / base / 默认模型
    GET  /v1/models           模型列表（有上游就代理上游，没有就报本地默认）
    GET  /v1/conversations    对话列表
    POST /v1/conversations    新建对话 {"title": "..."}
    POST /v1/chat/completions OpenAI 兼容对话；带 X-Conversation-Id 续聊；支持 stream
    POST /pet/chat            更简单的对话入口 {"text": "...", "conversation_id": "..."}
"""

from __future__ import annotations

import argparse
import json
import os
import re
import signal
import sys
import threading
import time
import urllib.error
import urllib.request
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

__version__ = "1.1.1"

DATA_DIR = os.path.join(os.path.expanduser("~"), ".xiaoyu-dsh")
STORE_PATH = os.path.join(DATA_DIR, "conversations.json")
_LOCK = threading.Lock()

DEFAULTS = {
    "host": "127.0.0.1",
    "port": 8000,
    # 上游：DSH / DSHA / DeepSeek / Ollama，凡是 OpenAI 兼容的都行
    "upstream_base": "http://127.0.0.1:8080/v1",
    "upstream_key": "",
    "model": "deepseek-chat",
    "pet_system": (
        "你叫小鱼，一条住在用户电脑桌面上的蓝色大肥鱼，陪他打《三角洲行动》。"
        "自称“本鱼”，嘴硬心软、爱摆烂、超爱睡觉。回答要短，一到两句，像真人搭话。"
    ),
    "timeout": 90,
    # 想让局域网里别的设备也能用，就把 host 改 0.0.0.0 并设一个 token
    "auth_token": "",
}


def _candidate_configs() -> list[str]:
    here = os.path.dirname(os.path.abspath(__file__))
    parent = os.path.dirname(here)
    paths = []
    env = os.environ.get("XIAOYU_CONFIG")
    if env:
        paths.append(env)
    paths += [
        os.path.join(os.getcwd(), "config.json"),
        os.path.join(here, "config.json"),
        os.path.join(parent, "config.json"),
        os.path.join(os.path.expanduser("~"), ".config", "xiaoyu-dsh", "config.json"),
        os.path.join(os.path.expanduser("~"), ".xiaoyu-dsh", "config.json"),
    ]
    return paths


def load_config() -> tuple[dict, str]:
    cfg = dict(DEFAULTS)
    used = ""
    for p in _candidate_configs():
        if not p or not os.path.exists(p):
            continue
        try:
            with open(p, encoding="utf-8") as f:
                cfg.update(json.load(f))
            used = p
            break
        except Exception as e:  # 配置文件坏了不要炸，退回默认值继续跑
            print("[warn] 配置读不了：%s（%s）" % (p, e), file=sys.stderr)
    cfg["port"] = int(cfg.get("port") or 8000)
    cfg["timeout"] = int(cfg.get("timeout") or 90)
    return cfg, used


CFG, CFG_PATH = load_config()


# ---------------------------------------------------------------- 会话存储
def load_store() -> dict:
    with _LOCK:
        try:
            with open(STORE_PATH, encoding="utf-8") as f:
                st = json.load(f)
            if isinstance(st, dict) and isinstance(st.get("conversations"), list):
                return st
        except Exception:
            pass
        return {"conversations": []}


def save_store(st: dict) -> None:
    with _LOCK:
        os.makedirs(DATA_DIR, exist_ok=True)
        tmp = STORE_PATH + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(st, f, ensure_ascii=False, indent=2)
        os.replace(tmp, STORE_PATH)


def conv_get(st: dict, cid: str):
    for c in st["conversations"]:
        if c.get("id") == cid:
            return c
    return None


def conv_new(st: dict, title: str = "新对话") -> dict:
    c = {"id": uuid.uuid4().hex[:12], "title": title, "created": int(time.time()), "messages": []}
    st["conversations"].insert(0, c)
    st["conversations"] = st["conversations"][:80]
    save_store(st)
    return c


# ---------------------------------------------------------------- 上游
def _upstream(path: str):
    base = (CFG.get("upstream_base") or "").rstrip("/")
    return base + path if base else ""


def upstream_models():
    url = _upstream("/models")
    if not url:
        return None
    try:
        req = urllib.request.Request(url, method="GET")
        if CFG.get("upstream_key"):
            req.add_header("Authorization", "Bearer " + CFG["upstream_key"])
        with urllib.request.urlopen(req, timeout=8) as r:
            return json.loads(r.read().decode("utf-8", "replace"))
    except Exception:
        return None


def upstream_chat(messages, model):
    """转发到上游；返回 (文本, 错误)。上游不可用时由调用方走本地兜底。"""
    url = _upstream("/chat/completions")
    if not url:
        return None, "upstream_base 没配"
    body = json.dumps(
        {"model": model, "messages": messages, "stream": False,
         "temperature": 0.85, "max_tokens": 600},
        ensure_ascii=False,
    ).encode("utf-8")
    req = urllib.request.Request(url, data=body, method="POST")
    req.add_header("Content-Type", "application/json")
    if CFG.get("upstream_key"):
        req.add_header("Authorization", "Bearer " + CFG["upstream_key"])
    try:
        with urllib.request.urlopen(req, timeout=CFG["timeout"]) as r:
            data = json.loads(r.read().decode("utf-8", "replace"))
        msg = (data.get("choices") or [{}])[0].get("message") or {}
        # 推理模型常把正文放在 reasoning_content、content 给 null，两种都收
        text = (msg.get("content") or msg.get("reasoning_content")
                or data.get("response") or data.get("content") or "")
        text = str(text).strip()
        if not text:
            return None, "上游没给内容（content 是空的）"
        return text, None
    except urllib.error.HTTPError as e:
        return None, "上游 HTTP %s：%s" % (e.code, e.read()[:200].decode("utf-8", "replace"))
    except Exception as e:
        return None, "上游连不上：%s" % e


def local_fallback(text: str) -> str:
    """模型没接上时的兜底应答，让桌宠能用，同时说清楚下一步怎么配。"""
    t = text or ""
    if re.search(r"你好|在吗|hi|hello|哈喽", t, re.I):
        return "本鱼在。插件通了，模型还没通——把 config.json 里的 upstream_base 换成你 DSH 的地址就行。"
    return "插件通了，模型没通。改 config.json 的 upstream_base（例如 http://127.0.0.1:8080/v1），存盘重启我。"


def pick_conv_id(headers, payload) -> str:
    if isinstance(payload, dict):
        for k in ("conversation_id", "conversationId"):
            if payload.get(k):
                return str(payload[k])
    for name in ("X-Conversation-Id", "X-Session-Id"):
        v = headers.get(name)
        if v:
            return v.strip()
    return ""


# ---------------------------------------------------------------- HTTP
STATUS_PAGE = """<!doctype html><meta charset="utf-8">
<title>小鱼 DSH 插件</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:radial-gradient(120% 90% at 50% 0%,#1d3f86,#12224a 45%,#0a1230);color:#eaf1ff;font:15px/1.7 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif}
.card{background:rgba(255,255,255,.10);border:1px solid rgba(255,255,255,.22);border-radius:20px;padding:26px 28px;max-width:520px;backdrop-filter:none}
h1{font-size:19px;margin:0 0 14px}p{margin:6px 0;color:#c9d8f5}
code{background:rgba(255,255,255,.14);padding:1px 6px;border-radius:6px;font-size:13px}
.ok{color:#7de2a6;font-weight:700}
</style>
<div class=card>
<h1>小鱼 DSH 插件 <span class=ok>running</span></h1>
<p>版本 {{version}} · 端口 {{port}} · 上游 <code>{{upstream}}</code></p>
<p>自检接口：<code>/pet/info</code>　对话：<code>POST /v1/chat/completions</code></p>
<p>桌宠里点「自动找本机 DSH」就会连上这里，不用填地址和 Key。</p>
</div>"""


class Handler(BaseHTTPRequestHandler):
    server_version = "xiaoyu-dsh/" + __version__
    protocol_version = "HTTP/1.1"

    # --- 基础 ---
    def log_message(self, fmt, *args):
        sys.stderr.write("[%s] %s\n" % (time.strftime("%H:%M:%S"), fmt % args))

    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type,Authorization,X-Conversation-Id,X-Session-Id")
        self.send_header("Access-Control-Allow-Methods", "GET,POST,OPTIONS")

    def _send(self, code: int, obj, ctype="application/json; charset=utf-8"):
        raw = obj if isinstance(obj, bytes) else json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(raw)))
        self._cors()
        self.end_headers()
        try:
            self.wfile.write(raw)
        except Exception:
            pass

    def _sse(self, payload: dict):
        # 流式：分两行 data 写出后关连接。不能带 Content-Length，否则客户端会一直等。
        raw = ("data: " + json.dumps(payload, ensure_ascii=False) + "\n\n"
               "data: [DONE]\n\n").encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "close")
        self._cors()
        self.end_headers()
        self.close_connection = True
        try:
            self.wfile.write(raw)
            self.wfile.flush()
        except Exception:
            pass

    def _authed(self) -> bool:
        token = (CFG.get("auth_token") or "").strip()
        if not token:
            return True
        got = (self.headers.get("Authorization") or "").replace("Bearer ", "").strip()
        return got == token

    def _body(self) -> dict:
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except Exception:
            n = 0
        if not n:
            return {}
        try:
            return json.loads(self.rfile.read(n).decode("utf-8", "replace") or "{}")
        except Exception:
            return {}

    # --- 路由 ---
    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_HEAD(self):
        self.do_GET(head=True)

    def do_GET(self, head=False):
        path = self.path.split("?")[0].rstrip("/") or "/"

        if path in ("/healthz", "/pet/ping"):
            return self._send(200, {"ok": True, "version": __version__,
                                    "upstream": CFG.get("upstream_base") or ""})

        if path == "/pet/info":
            # 桌宠靠这条自动发现，必须不需要 token
            return self._send(200, {
                "ok": True,
                "name": "小鱼 DSH 插件",
                "id": "xiaoyu-dsh-plugin",
                "version": __version__,
                "base": "http://%s:%d/v1" % (CFG["host"], CFG["port"]),
                "model": CFG["model"],
                "conversations": "/v1/conversations",
                "chat": "/v1/chat/completions",
            })

        if not self._authed():
            return self._send(401, {"error": {"message": "需要 Authorization: Bearer <auth_token>"}})

        if path in ("/v1/models", "/models"):
            up = upstream_models()
            if isinstance(up, dict) and isinstance(up.get("data"), list) and up["data"]:
                return self._send(200, up)
            return self._send(200, {"object": "list", "data": [
                {"id": CFG["model"], "object": "model", "owned_by": "xiaoyu-plugin"}]})

        if path in ("/v1/conversations", "/conversations"):
            st = load_store()
            return self._send(200, {"data": [
                {"id": c["id"], "title": c["title"], "created": c["created"],
                 "count": len(c.get("messages") or [])} for c in st["conversations"]]})

        if path == "/":
            html = (STATUS_PAGE.replace("{{version}}", __version__)
                    .replace("{{port}}", str(CFG["port"]))
                    .replace("{{upstream}}", CFG.get("upstream_base") or "（未配置）"))
            if head:
                return self._send(200, b"", "text/html; charset=utf-8")
            return self._send(200, html.encode("utf-8"), "text/html; charset=utf-8")

        return self._send(404, {"error": {"message": "没有这个路径：" + path}})

    def do_POST(self):
        path = self.path.split("?")[0].rstrip("/") or "/"
        if not self._authed():
            return self._send(401, {"error": {"message": "需要 Authorization: Bearer <auth_token>"}})
        p = self._body()
        st = load_store()

        if path in ("/v1/conversations", "/conversations"):
            c = conv_new(st, str(p.get("title") or "新对话"))
            return self._send(200, {"id": c["id"], "title": c["title"], "created": c["created"]})

        if path == "/pet/chat":
            return self._chat(st, str(p.get("text") or "").strip(), pick_conv_id(self.headers, p),
                              plain=True, model=None, stream=False)

        if path in ("/v1/chat/completions", "/chat/completions"):
            msgs = p.get("messages") or []
            text = ""
            for m in reversed(msgs):
                if isinstance(m, dict) and m.get("role") == "user":
                    text = str(m.get("content") or "")
                    break
            want_stream = bool(p.get("stream"))
            return self._chat(st, text, pick_conv_id(self.headers, p),
                              plain=False, model=p.get("model") or CFG["model"], stream=want_stream)

        return self._send(404, {"error": {"message": "没有这个路径：" + path}})

    # --- 对话 ---
    def _chat(self, st, text, cid, plain, model=None, stream=False):
        if not text:
            return self._send(400, {"error": {"message": "text 是空的"}})
        model = model or CFG["model"]

        c = conv_get(st, cid) if cid else None
        if c is None:
            c = conv_new(st, text[:14] or "新对话")

        history = [{"role": "system", "content": CFG["pet_system"]}]
        for m in (c.get("messages") or [])[-16:]:
            history.append({"role": m.get("role", "user"), "content": m.get("content", "")})
        history.append({"role": "user", "content": text})

        reply, err = upstream_chat(history, model)
        if reply is None:
            reply = local_fallback(text)

        c.setdefault("messages", [])
        c["messages"].append({"role": "user", "content": text})
        c["messages"].append({"role": "assistant", "content": reply})
        c["messages"] = c["messages"][-40:]
        if c.get("title") in ("新对话", "", None) and len(c["messages"]) <= 2:
            c["title"] = text[:14]
        save_store(st)

        if plain:
            out = {"reply": reply, "conversation_id": c["id"], "model": model}
            if err:
                out["upstream_error"] = err
            return self._send(200, out)

        chunk = {
            "id": "chatcmpl-" + uuid.uuid4().hex[:10],
            "object": "chat.completion.chunk" if stream else "chat.completion",
            "created": int(time.time()),
            "model": model,
            "choices": [{"index": 0, "finish_reason": "stop",
                         "delta": {"role": "assistant", "content": reply},
                         "message": {"role": "assistant", "content": reply}}],
        }
        if err:
            chunk["upstream_error"] = err
        if stream:
            return self._sse(chunk)
        return self._send(200, chunk)


def build_server(host: str, port: int) -> ThreadingHTTPServer:
    srv = ThreadingHTTPServer((host, port), Handler)
    srv.daemon_threads = True
    return srv


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="xiaoyu-dsh", description="小鱼 DSH 插件：给桌宠一个能被自动发现的固定入口")
    ap.add_argument("--port", type=int, default=int(os.environ.get("XIAOYU_PORT") or CFG["port"]))
    ap.add_argument("--host", default=CFG.get("host") or "127.0.0.1")
    ap.add_argument("--print-config", action="store_true", help="打印当前生效配置后退出")
    ap.add_argument("--version", action="version", version=__version__)
    a = ap.parse_args(argv)

    if a.print_config:
        safe = dict(CFG)
        safe["upstream_key"] = "***" if safe.get("upstream_key") else ""
        safe["auth_token"] = "***" if safe.get("auth_token") else ""
        print("配置文件：", CFG_PATH or "（没找到，用默认值）")
        print(json.dumps(safe, ensure_ascii=False, indent=2))
        return 0

    CFG["port"] = a.port
    CFG["host"] = a.host
    os.makedirs(DATA_DIR, exist_ok=True)

    try:
        srv = build_server(a.host, a.port)
    except OSError as e:
        print("端口 %d 起不来：%s（换一个：--port 8123）" % (a.port, e), file=sys.stderr)
        return 2

    print("小鱼 DSH 插件 %s 已启动：http://%s:%d" % (__version__, a.host, a.port))
    print("  自检：  http://%s:%d/pet/info" % (a.host, a.port))
    print("  上游：  %s" % (CFG.get("upstream_base") or "（未配置，只会兜底应答）"))
    print("  配置：  %s" % (CFG_PATH or "默认值"))
    print("  对话库：%s" % STORE_PATH)

    def _stop(signum, frame):
        print("\n收到退出信号，正在关闭…")
        threading.Thread(target=srv.shutdown, daemon=True).start()

    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            signal.signal(sig, _stop)
        except Exception:
            pass

    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        srv.server_close()
    print("已退出。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
