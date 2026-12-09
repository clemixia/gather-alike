import AuthenticationServices
import SwiftUI
import UIKit
import WebKit

@main
struct OurTinyHomeApp: App {
    var body: some Scene {
        WindowGroup {
            HomeView()
                .ignoresSafeArea(edges: .bottom)
        }
    }
}

private struct HomeView: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> HomeController {
        HomeController()
    }

    func updateUIViewController(_ controller: HomeController, context: Context) {}

    static func dismantleUIViewController(_ controller: HomeController, coordinator: ()) {
        controller.stopCall()
    }
}

@MainActor
final class HomeController: UIViewController, WKNavigationDelegate, ASWebAuthenticationPresentationContextProviding {
    private var webView: WKWebView?
    private var call: NativeVoiceCall?
    private var signIn: ASWebAuthenticationSession?
    private var homeURL: URL?
    private var needsReload = false

    override func viewDidLoad() {
        super.viewDidLoad()
        let value = Bundle.main.object(forInfoDictionaryKey: "HomeURL") as? String
        guard let value, let url = URL(string: value), url.scheme == "https", url.host != nil else {
            let label = UILabel()
            label.text = "Set the app’s HTTPS home address in Xcode."
            label.textAlignment = .center
            label.numberOfLines = 0
            view = label
            return
        }
        homeURL = url
        view.backgroundColor = .systemBackground
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        configuration.userContentController.add(HomeMessageHandler(controller: self), name: "tinyHome")
        let browser = WKWebView(frame: .zero, configuration: configuration)
        browser.navigationDelegate = self
        browser.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(browser)
        NSLayoutConstraint.activate([
            browser.topAnchor.constraint(equalTo: view.topAnchor),
            browser.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            browser.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            browser.trailingAnchor.constraint(equalTo: view.trailingAnchor)
        ])
        webView = browser
        browser.load(URLRequest(url: url))
        NotificationCenter.default.addObserver(self, selector: #selector(resume), name: UIApplication.didBecomeActiveNotification,
                                               object: nil)
    }

    func receive(_ message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, let homeURL,
              message.frameInfo.securityOrigin.protocol == "https",
              message.frameInfo.securityOrigin.host.lowercased() == homeURL.host?.lowercased(),
              (message.frameInfo.securityOrigin.port == 0 ? 443 : message.frameInfo.securityOrigin.port) == (homeURL.port ?? 443),
              let body = message.body as? [String: Any], let action = body["action"] as? String else { return }

        if action == "login" {
            startGoogleSignIn(body["url"] as? String)
            return
        }
        guard let id = body["id"] as? String, UUID(uuidString: id) != nil else { return }
        if action == "start" {
            guard call?.id != id else { return }
            stopCall()
            guard let data = try? JSONSerialization.data(withJSONObject: body),
                  let start = try? JSONDecoder().decode(CallStart.self, from: data),
                  let newCall = NativeVoiceCall(start, publish: { [weak self] state in
                      self?.publishCall(state)
                  }) else {
                emit("tiny-home-native-call", ["id": id, "state": "closed"])
                return
            }
            call = newCall
            newCall.start()
            return
        }
        guard let call, call.id == id else { return }
        switch action {
        case "sync": call.sendState()
        case "mic": call.setMicrophone(body["enabled"] as? Bool == true)
        case "token":
            if let token = body["accessToken"] as? String { call.updateToken(token) }
        case "hangup":
            call.hangup(reason: body["endReason"] as? String)
            self.call = nil
        case "stop": stopCall()
        default: break
        }
    }

    func stopCall() {
        call?.close()
        call = nil
    }

    @objc private func resume() {
        if needsReload && call == nil {
            reloadHome()
        } else if needsReload, presentedViewController == nil {
            let alert = UIAlertController(title: "Call in progress",
                message: "The home view stopped while your call was open.", preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "End call and reopen home", style: .default) { [weak self] _ in
                self?.call?.hangup(reason: nil)
                self?.call = nil
                self?.reloadHome()
            })
            present(alert, animated: true)
        } else {
            call?.sendState()
        }
    }

    private func publishCall(_ fields: [String: Any]) {
        if needsReload && fields["state"] as? String == "closed" {
            stopCall()
            if UIApplication.shared.applicationState == .active { reloadHome() }
        } else {
            emit("tiny-home-native-call", fields)
        }
    }

    private func reloadHome() {
        needsReload = false
        if let homeURL { webView?.load(URLRequest(url: homeURL)) }
    }

    private func emit(_ event: String, _ fields: [String: Any]) {
        webView?.callAsyncJavaScript(
            "window.dispatchEvent(new CustomEvent(eventName, { detail: payload }));",
            arguments: ["eventName": event, "payload": fields], in: nil, contentWorld: .page,
            completionHandler: nil
        )
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else { decisionHandler(.cancel); return }
        if url.scheme == "https", url.host?.lowercased() == homeURL?.host?.lowercased(),
           (url.port ?? 443) == (homeURL?.port ?? 443) {
            if navigationAction.targetFrame == nil { webView.load(navigationAction.request) }
            decisionHandler(navigationAction.targetFrame == nil ? .cancel : .allow)
        } else {
            if navigationAction.navigationType == .linkActivated, ["https", "mailto"].contains(url.scheme ?? "") {
                UIApplication.shared.open(url)
            }
            decisionHandler(.cancel)
        }
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        // A new document cannot own the old page's call.
        if let call { call.hangup(reason: nil) }
        call = nil
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        needsReload = true
        if call == nil { reloadHome() }
        else if UIApplication.shared.applicationState == .active { resume() }
    }

    private func startGoogleSignIn(_ value: String?) {
        guard signIn == nil else { return }
        guard let value, let url = URL(string: value), url.scheme == "https", url.host != nil,
              url.path == "/auth/v1/authorize" else {
            emit("tiny-home-native-login", ["error": "Google sign-in is unavailable."])
            return
        }
        let session = ASWebAuthenticationSession(url: url, callbackURLScheme: "ourtinyhome") {
            [weak self] callback, _ in
            Task { @MainActor in
                guard let self else { return }
                self.signIn = nil
                if let callback, callback.host == "auth", callback.path == "/callback",
                   let code = URLComponents(url: callback, resolvingAgainstBaseURL: false)?
                       .queryItems?.first(where: { $0.name == "code" })?.value {
                    self.emit("tiny-home-native-login", ["code": code])
                } else {
                    self.emit("tiny-home-native-login", ["error": "Google sign-in did not finish."])
                }
            }
        }
        session.presentationContextProvider = self
        signIn = session
        if !session.start() {
            signIn = nil
            emit("tiny-home-native-login", ["error": "Couldn’t open Google sign-in."])
        }
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        view.window ?? ASPresentationAnchor()
    }
}

@MainActor
private final class HomeMessageHandler: NSObject, WKScriptMessageHandler {
    weak var controller: HomeController?

    init(controller: HomeController) {
        self.controller = controller
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        controller?.receive(message)
    }
}
