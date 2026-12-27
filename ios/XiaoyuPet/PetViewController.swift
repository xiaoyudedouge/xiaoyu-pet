import UIKit
import WebKit

/// 全屏承载网页桌宠。网页就是 App 的主体，原生只负责「iOS 上网页拿不到的那几件事」：
/// 发 HTTP（绕开 file:// 的跨域限制）、取屏幕信息、取本机局域网 IP、打开外部链接、系统通知。
final class PetViewController: UIViewController {

    private var webView: WKWebView!
    private let bridge = Bridge()

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 0.043, green: 0.078, blue: 0.188, alpha: 1) // #0b1430

        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.suppressesIncrementalRendering = false

        let ucc = cfg.userContentController
        ucc.add(bridge, name: Bridge.handlerName)
        // 注入原生桥（window.NativeBridge），网页端无需为 iOS 单独改代码
        ucc.addUserScript(WKUserScript(source: Bridge.shim,
                                       injectionTime: .atDocumentStart,
                                       forMainFrameOnly: false))
        // 关掉长按选中 / 长按菜单，避免拖动立绘时弹出「拷贝、查找」
        ucc.addUserScript(WKUserScript(source: """
        (function(){
          var s = document.createElement('style');
          s.textContent = 'body{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;}';
          document.addEventListener('DOMContentLoaded', function(){ document.head.appendChild(s); });
        })();
        """, injectionTime: .atDocumentStart, forMainFrameOnly: true))

        webView = WKWebView(frame: .zero, configuration: cfg)
        webView.translatesAutoresizingMaskIntoConstraints = false
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.backgroundColor = .clear
        webView.scrollView.isScrollEnabled = false      // 桌宠页面自己摆放，不要橡皮筋滚动
        webView.scrollView.bounces = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.allowsBackForwardNavigationGestures = false
        if #available(iOS 16.4, *) { webView.isInspectable = true }
        bridge.webView = webView

        view.addSubview(webView)
        NSLayoutConstraint.activate([
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            webView.topAnchor.constraint(equalTo: view.topAnchor),
            webView.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        ])

        loadPet()
    }

    private func loadPet() {
        guard let dir = Bundle.main.url(forResource: "www", withExtension: nil),
              let index = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "www")
        else {
            let label = UILabel()
            label.text = "缺少 www 资源：先运行 ios/sync-www.sh 再编译"
            label.numberOfLines = 0
            label.textColor = .white
            label.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(label)
            NSLayoutConstraint.activate([
                label.centerXAnchor.constraint(equalTo: view.centerXAnchor),
                label.centerYAnchor.constraint(equalTo: view.centerYAnchor),
                label.widthAnchor.constraint(lessThanOrEqualTo: view.widthAnchor, constant: -48)
            ])
            return
        }
        webView.loadFileURL(index, allowingReadAccessTo: dir)
    }

    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .portrait }
}
