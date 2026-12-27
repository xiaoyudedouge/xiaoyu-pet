import Foundation
import UIKit
import WebKit
import UserNotifications

/// 原生桥：网页里调用 window.NativeBridge.xxx(...)，落到这里处理，再把结果回抛给网页。
/// 网页侧的 Promise 包装由 shim 提供，所以前端代码（js/bridge.js）不用为 iOS 做分支。
final class Bridge: NSObject, WKScriptMessageHandler {

    static let handlerName = "xy"

    weak var webView: WKWebView?

    /// 注入到网页里的 JS：把 postMessage + 回调包装成 Promise 风格，形状对齐桌面端 NativeBridge
    static let shim = """
    (function () {
      if (window.NativeBridge && window.NativeBridge.os === 'ios') return;
      var pending = {}, seq = 0;
      window.__xyResolve = function (id, json) {
        var p = pending[id];
        if (!p) return;
        delete pending[id];
        try { p(typeof json === 'string' ? JSON.parse(json) : json); } catch (e) { p(null); }
      };
      function call(fn, args) {
        return new Promise(function (resolve) {
          var id = ++seq;
          pending[id] = resolve;
          try {
            window.webkit.messageHandlers.xy.postMessage({ id: id, fn: fn, args: args || [] });
          } catch (e) {
            delete pending[id];
            resolve({ ok: false, error: 'bridge unavailable' });
          }
        });
      }
      window.NativeBridge = {
        platform: 'ios',
        os: 'ios',
        http: function (o) { return call('http', [o]); },
        localIps: function () { return call('localIps', []); },
        screenInfo: function () { return call('screenInfo', []); },
        getScreenInfo: function () { return call('screenInfo', []); },
        getLocale: function () { return call('getLocale', []); },
        setLang: function (c) { return call('setLang', [c]); },
        lanScan: function (o) { return call('lanScan', [o]); },
        openUrl: function (u) { return call('openUrl', [u]); },
        openBrowser: function (u) { return call('openUrl', [u]); },
        notify: function (t, b) { return call('notify', [t, b]); },
        saveConfig: function (j) { return call('saveConfig', [j]); },
        launchApp: function (n) { return call('openUrl', [n]); },
        // iOS 上没有「窗口」，这些桌面能力一律降级为空操作
        moveWindow: function () { return Promise.resolve({ ok: true }); },
        setIgnoreMouse: function () { return Promise.resolve({ ok: true }); },
        hitRects: function () {},
        setAlwaysTop: function () { return Promise.resolve({ ok: true }); },
        setWindowSize: function () { return Promise.resolve({ ok: true }); },
        setPetSize: function () { return Promise.resolve({ ok: true }); },
        hideWindow: function () { return Promise.resolve({ ok: true }); },
        showWindow: function () { return Promise.resolve({ ok: true }); },
        quit: function () {},
        getBounds: function () {
          return { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };
        },
        clipboardRead: function () { return ''; },
        clipboardWatch: function () { return Promise.resolve({ ok: true }); },
        danmuBridge: function () { return Promise.resolve({ ok: false }); },
        on: function () {}
      };
    })();
    """

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any],
              let fn = body["fn"] as? String else { return }
        let id = body["id"] as? Int ?? 0
        let args = body["args"] as? [Any] ?? []

        handle(fn: fn, args: args) { [weak self] result in
            let json = Bridge.jsonString(result) ?? "null"
            DispatchQueue.main.async {
                self?.webView?.evaluateJavaScript("window.__xyResolve(\(id), \(json))",
                                                  completionHandler: nil)
            }
        }
    }

    // MARK: - 分发

    private func handle(fn: String, args: [Any], done: @escaping ([String: Any]) -> Void) {
        switch fn {
        case "http":            http(args, done: done)
        case "localIps":        done(["localIps": Bridge.localIPv4Addresses()])
        case "lanScan":         done(["hosts": [], "localIps": Bridge.localIPv4Addresses()])
        case "screenInfo":      done(Bridge.screenInfo())
        case "getLocale":       done(["code": Bridge.localeCode(), "locale": Bridge.localeCode()])
        case "setLang":         done(["ok": true])
        case "openUrl":         openUrl(args, done: done)
        case "notify":          notify(args, done: done)
        case "saveConfig":      saveConfig(args, done: done)
        default:                done(["ok": false, "error": "unsupported: \(fn)"])
        }
    }

    // MARK: - HTTP（iOS 上网页是 file://，直接 fetch 会被跨域拦住，统一走原生）

    private func http(_ args: [Any], done: @escaping ([String: Any]) -> Void) {
        guard let o = args.first as? [String: Any],
              let urlStr = o["url"] as? String,
              let url = URL(string: urlStr) else {
            done(["status": 0, "text": "", "error": "bad url"])
            return
        }
        var req = URLRequest(url: url)
        req.httpMethod = (o["method"] as? String) ?? "GET"
        let timeoutMs = (o["timeout"] as? Double) ?? 60000
        req.timeoutInterval = max(1, timeoutMs / 1000)
        if let headers = o["headers"] as? [String: String] {
            for (k, v) in headers { req.setValue(v, forHTTPHeaderField: k) }
        }
        if let body = o["body"] as? String { req.httpBody = body.data(using: .utf8) }
        else if let body = o["body"], JSONSerialization.isValidJSONObject(body),
                let data = try? JSONSerialization.data(withJSONObject: body) {
            req.httpBody = data
            if req.value(forHTTPHeaderField: "Content-Type") == nil {
                req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            }
        }

        URLSession.shared.dataTask(with: req) { data, resp, err in
            let httpResp = resp as? HTTPURLResponse
            let code = httpResp?.statusCode ?? 0
            if let err = err {
                done(["status": 0, "text": "", "error": err.localizedDescription])
                return
            }
            let ctype = (httpResp?.value(forHTTPHeaderField: "Content-Type") ?? "").lowercased()
            let payload = data ?? Data()
            if ctype.contains("octet-stream") || ctype.contains("audio") || ctype.contains("image") {
                done(["status": code,
                      "text": payload.base64EncodedString(),
                      "binary": true])
            } else {
                done(["status": code,
                      "text": String(data: payload, encoding: .utf8) ?? ""])
            }
        }.resume()
    }

    // MARK: - 系统能力

    private func openUrl(_ args: [Any], done: @escaping ([String: Any]) -> Void) {
        guard let s = args.first as? String,
              let url = URL(string: s) else {
            done(["ok": false])
            return
        }
        DispatchQueue.main.async {
            UIApplication.shared.open(url, options: [:]) { ok in done(["ok": ok]) }
        }
    }

    private func notify(_ args: [Any], done: @escaping ([String: Any]) -> Void) {
        let title = (args.first as? String) ?? "小鱼"
        let body = (args.count > 1 ? args[1] as? String : nil) ?? ""
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = body
        let req = UNNotificationRequest(identifier: UUID().uuidString,
                                        content: content,
                                        trigger: nil)
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { granted, _ in
            guard granted else { done(["ok": false]); return }
            UNUserNotificationCenter.current().add(req) { err in
                done(["ok": err == nil])
            }
        }
    }

    private func saveConfig(_ args: [Any], done: @escaping ([String: Any]) -> Void) {
        guard let json = args.first as? String else { done(["ok": false]); return }
        let dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        let url = dir.appendingPathComponent("config.json")
        do {
            try json.write(to: url, atomically: true, encoding: .utf8)
            done(["ok": true])
        } catch {
            done(["ok": false, "error": error.localizedDescription])
        }
    }

    // MARK: - 小工具

    static func localeCode() -> String {
        return Locale.preferredLanguages.first ?? "zh-Hans"
    }

    static func screenInfo() -> [String: Any] {
        let bounds = UIScreen.main.bounds
        let scale = UIScreen.main.scale
        return [
            "width": Double(bounds.width),
            "height": Double(bounds.height),
            "scale": Double(scale),
            "dpr": Double(scale),
            "platform": "ios",
            "isMobile": true
        ]
    }

    /// 取本机局域网 IPv4（en0 一般是 Wi-Fi）
    static func localIPv4Addresses() -> [String] {
        var result: [String] = []
        var ifaddr: UnsafeMutablePointer<ifaddrs>?
        guard getifaddrs(&ifaddr) == 0, let first = ifaddr else { return result }
        defer { freeifaddrs(ifaddr) }
        for ptr in sequence(first: first, next: { $0.pointee.ifa_next }) {
            let flags = Int32(ptr.pointee.ifa_flags)
            let isUp = (flags & (IFF_UP | IFF_RUNNING)) == (IFF_UP | IFF_RUNNING)
            guard isUp, ptr.pointee.ifa_addr.pointee.sa_family == UInt8(AF_INET) else { continue }
            var host = [CChar](repeating: 0, count: Int(NI_MAXHOST))
            let ok = getnameinfo(ptr.pointee.ifa_addr,
                                 socklen_t(ptr.pointee.ifa_addr.pointee.sa_len),
                                 &host, socklen_t(host.count),
                                 nil, 0, NI_NUMERICHOST)
            if ok == 0 {
                let ip = String(cString: host)
                if !ip.isEmpty && ip != "127.0.0.1" { result.append(ip) }
            }
        }
        return result
    }

    static func jsonString(_ obj: [String: Any]) -> String? {
        guard JSONSerialization.isValidJSONObject(obj),
              let data = try? JSONSerialization.data(withJSONObject: obj, options: []),
              let s = String(data: data, encoding: .utf8) else { return nil }
        return s
    }
}
