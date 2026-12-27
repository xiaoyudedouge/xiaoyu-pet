# -*- coding: utf-8 -*-
"""零依赖冒烟测试：随机端口起服务，把每个端点都打一遍。

跑法：python -m unittest discover -s tests -v
不联网、不需要 DSH，上游不通时验证的是兜底逻辑。
"""

import json
import os
import sys
import threading
import unittest
import urllib.error
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from xiaoyu_dsh import server as xy  # noqa: E402


class SmokeTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # 随机端口，避免和本机 8000 上的真服务撞车
        xy.CFG["upstream_base"] = "http://127.0.0.1:9/v1"  # 保留端口，必定连不上
        xy.CFG["auth_token"] = ""
        xy.CFG["timeout"] = 3
        xy.DATA_DIR = os.path.join("/tmp", "xiaoyu-dsh-test")
        xy.STORE_PATH = os.path.join(xy.DATA_DIR, "conversations.json")
        if os.path.exists(xy.STORE_PATH):
            os.remove(xy.STORE_PATH)

        cls.srv = xy.build_server("127.0.0.1", 0)
        cls.port = cls.srv.server_address[1]
        cls.t = threading.Thread(target=cls.srv.serve_forever, daemon=True)
        cls.t.start()

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()

    def url(self, p):
        return "http://127.0.0.1:%d%s" % (self.port, p)

    def get(self, p):
        with urllib.request.urlopen(self.url(p), timeout=5) as r:
            return r.status, r.read().decode("utf-8")

    def post(self, p, obj, headers=None):
        req = urllib.request.Request(
            self.url(p), data=json.dumps(obj).encode("utf-8"), method="POST")
        req.add_header("Content-Type", "application/json")
        for k, v in (headers or {}).items():
            req.add_header(k, v)
        try:
            with urllib.request.urlopen(req, timeout=8) as r:
                return r.status, r.read().decode("utf-8")
        except urllib.error.HTTPError as e:
            return e.code, e.read().decode("utf-8")

    # ---- 探活与自动发现
    def test_healthz(self):
        code, body = self.get("/healthz")
        self.assertEqual(code, 200)
        self.assertTrue(json.loads(body)["ok"])

    def test_pet_info_is_discoverable_without_token(self):
        xy.CFG["auth_token"] = "secret"
        try:
            code, body = self.get("/pet/info")   # 带 token 时也必须免鉴权
        finally:
            xy.CFG["auth_token"] = ""
        info = json.loads(body)
        self.assertEqual(code, 200)
        self.assertEqual(info["id"], "xiaoyu-dsh-plugin")
        self.assertTrue(info["base"].endswith("/v1"))
        self.assertEqual(info["version"], xy.__version__)

    def test_status_page(self):
        code, body = self.get("/")
        self.assertEqual(code, 200)
        self.assertIn("小鱼 DSH 插件", body)

    def test_404(self):
        with self.assertRaises(urllib.error.HTTPError) as cm:
            self.get("/nope")
        self.assertEqual(cm.exception.code, 404)

    # ---- 模型与会话
    def test_models_fallback(self):
        code, body = self.get("/v1/models")
        data = json.loads(body)
        self.assertEqual(code, 200)
        self.assertEqual(data["object"], "list")
        self.assertTrue(data["data"][0]["id"])

    def test_create_and_list_conversation(self):
        code, body = self.post("/v1/conversations", {"title": "测试"})
        self.assertEqual(code, 200)
        cid = json.loads(body)["id"]
        self.assertTrue(cid)
        _, lst = self.get("/v1/conversations")
        self.assertIn(cid, [c["id"] for c in json.loads(lst)["data"]])

    # ---- 对话
    def test_pet_chat_uses_fallback_when_upstream_down(self):
        code, body = self.post("/pet/chat", {"text": "你好"})
        d = json.loads(body)
        self.assertEqual(code, 200)
        self.assertTrue(d["reply"])
        self.assertTrue(d["conversation_id"])
        self.assertIn("upstream_error", d)   # 上游故意不通

    def test_pet_chat_empty_text(self):
        code, _ = self.post("/pet/chat", {"text": ""})
        self.assertEqual(code, 400)

    def test_chat_completions_shape(self):
        code, body = self.post("/v1/chat/completions",
                               {"messages": [{"role": "user", "content": "在吗"}]})
        d = json.loads(body)
        self.assertEqual(code, 200)
        self.assertEqual(d["object"], "chat.completion")
        self.assertEqual(d["choices"][0]["message"]["role"], "assistant")
        self.assertTrue(d["choices"][0]["message"]["content"])

    def test_multi_turn_keeps_history(self):
        # 续聊：显式带 conversation_id（桌宠就是这么用的）
        _, b2 = self.post("/pet/chat", {"text": "第一句"})
        cid = json.loads(b2)["conversation_id"]
        _, b3 = self.post("/pet/chat", {"text": "第二句", "conversation_id": cid},
                          headers={"X-Conversation-Id": cid})
        self.assertEqual(json.loads(b3)["conversation_id"], cid)
        st = xy.load_store()
        c = xy.conv_get(st, cid)
        self.assertEqual(len(c["messages"]), 4)   # 两问两答

    def test_stream_is_sse(self):
        req = urllib.request.Request(
            self.url("/v1/chat/completions"),
            data=json.dumps({"messages": [{"role": "user", "content": "在吗"}],
                             "stream": True}).encode("utf-8"),
            method="POST")
        req.add_header("Content-Type", "application/json")
        with urllib.request.urlopen(req, timeout=10) as r:
            raw = r.read().decode("utf-8")
        self.assertTrue(raw.startswith("data: "))
        self.assertIn("data: [DONE]", raw)
        # 流式块的 object 按 OpenAI 规范是 chat.completion.chunk
        self.assertIn('"object": "chat.completion.chunk"', raw)
        # 正文同时放在 delta 与 message，按增量读的客户端也能拿到
        self.assertIn('"delta":', raw)
        self.assertIn('"message":', raw)
        # 兜底回复必须排在 [DONE] 之前，否则客户端收完就不读了，气泡会空
        self.assertLess(raw.index('"content"'), raw.index("data: [DONE]"))

    # ---- 鉴权
    def test_auth_token_enforced(self):
        xy.CFG["auth_token"] = "secret"
        try:
            code, _ = self.post("/pet/chat", {"text": "hi"})
            self.assertEqual(code, 401)
            code, _ = self.post("/pet/chat", {"text": "hi"},
                                headers={"Authorization": "Bearer secret"})
            self.assertEqual(code, 200)
        finally:
            xy.CFG["auth_token"] = ""

    # ---- 纯函数
    def test_local_fallback_flavors(self):
        self.assertIn("本鱼", xy.local_fallback("你好"))
        self.assertIn("upstream_base", xy.local_fallback("讲个笑话"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
