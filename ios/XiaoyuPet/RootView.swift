import SwiftUI

/// 把 UIKit 的桌宠容器塞进 SwiftUI 生命周期里
struct RootView: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> PetViewController {
        PetViewController()
    }

    func updateUIViewController(_ uiViewController: PetViewController, context: Context) {}
}
